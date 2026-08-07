"""Place every sweeping schedule onto the right kerb of the right block.

The city's schedule locates a block by distance in feet along its street (`losta`/`hista`)
and names the side as odd or even. So the join is arithmetic rather than guesswork: chain the
street's centreline segments, station them, cut the block out of the chain, and offset the cut
to the kerb whose house numbers have the schedule's parity.
"""

import csv
import gzip
import io
import json
import os
import sys
import tempfile
import urllib.error
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone

from chains import (
    FEET_PER_METRE,
    build_chains,
    chain_points,
    chain_sort_key,
    clip,
    crossing_marks,
    left_parity,
    node_key,
    offset,
    orient,
    spans,
    stations,
)

VOLUME = "/storage/sweep_data"
CKAN_PACKAGE = "https://data.boston.gov/api/3/action/package_show?id=street-sweeping-schedules"
SCHEDULE_RESOURCE = "9fdbdcad-67c8-4b23-b6ec-861e77d56227"

# Half a road width: enough to separate the two kerbs at street zoom without leaving the road.
KERB_OFFSET_METRES = 5.0

# Pull a kerb back out of the junction it ends at, and never shrink a block below this.
INTERSECTION_TRIM_METRES = 6.0
MINIMUM_BLOCK_METRES = 8.0

# The city's stationing and our measured centrelines agree to a fraction of a percent on a
# healthy street. Beyond this the street's geometry and its schedule aren't the same street.
SCALE_TOLERANCE = 0.25

DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
WEEKS = ["week_1", "week_2", "week_3", "week_4", "week_5"]

FLAG_EVERY_DAY = 1
FLAG_YEAR_ROUND = 2
FLAG_ONE_WAY = 4
FLAG_NORTH_END_PILOT = 8

SUFFIXES = {
    "street": "st", "st": "st", "avenue": "ave", "ave": "ave", "av": "ave",
    "road": "rd", "rd": "rd", "place": "pl", "pl": "pl", "square": "sq", "sq": "sq",
    "terrace": "ter", "ter": "ter", "court": "ct", "ct": "ct", "drive": "dr", "dr": "dr",
    "lane": "ln", "ln": "ln", "boulevard": "blvd", "blvd": "blvd", "parkway": "pkwy",
    "pkwy": "pkwy", "highway": "hwy", "hwy": "hwy", "circle": "cir", "cir": "cir",
    "alley": "aly", "al": "aly", "aly": "aly", "wharf": "wharf", "whrf": "wharf",
    "extension": "ext", "ext": "ext", "north": "n", "south": "s", "east": "e", "west": "w",
    "saint": "st", "mount": "mt",
}

# Names the sweeping sheet spells differently from the city's own street layer.
ALIASES = {
    "thonrdike st": "thorndike st",
    "merill st": "merrill st",
    "schulyer st": "schuyler st",
    "st mark s rd": "st marks rd",
    "mt vernon": "mt vernon st",
    "commonwealth ave underpass": "commonwealth ave",
}


def log(message):
    print(message, file=sys.stderr)


def normalise(name):
    if not name:
        return ""
    lowered = name.lower().replace("'", "")
    cleaned = "".join(character if character.isalnum() else " " for character in lowered)
    key = " ".join(SUFFIXES.get(part, part) for part in cleaned.split())
    return ALIASES.get(key, key)


class NoRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None


_opener = urllib.request.build_opener(NoRedirects)
REDIRECT_CODES = {301, 302, 303, 307, 308}


def get(url, timeout=120):
    """Fetch a URL, following redirects ourselves.

    CKAN hands the CSV off to a pre-signed S3 URL that spells the host as `s3.amazonaws.com:443`.
    The signature covers that exact host, but urllib's own redirect handling sends a Host header
    without the port, which S3 rejects with a 403. Dropping the default port keeps them in step.
    """
    for _ in range(6):
        request = urllib.request.Request(url, headers={"User-Agent": "opensweepmap-rebuild/1.0"})
        try:
            with _opener.open(request, timeout=timeout) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code not in REDIRECT_CODES:
                raise
            location = error.headers["Location"]
            url = location.replace(":443/", "/", 1) if location.startswith("https://") else location
    raise SystemExit("too many redirects fetching the schedule CSV")


def schedule_csv_url():
    """Resolve the download URL: the filename changes every time the city republishes."""
    package = json.loads(get(CKAN_PACKAGE))
    for resource in package["result"]["resources"]:
        if resource["id"] == SCHEDULE_RESOURCE:
            return resource["url"]
    raise SystemExit(f"resource {SCHEDULE_RESOURCE} is no longer in the street-sweeping package")


def write_atomically(path, payload):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    handle, temp_path = tempfile.mkstemp(dir=os.path.dirname(path))
    with os.fdopen(handle, "wb") as out:
        out.write(payload)
    os.replace(temp_path, path)


def truthy(value):
    return (value or "").strip().lower() == "t"


def feet(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def side_of(raw):
    lowered = (raw or "").lower()
    if "odd" in lowered:
        return "odd"
    if "even" in lowered:
        return "even"
    return "none"


log("loading city centrelines")
network = json.loads(gzip.decompress(open(f"{VOLUME}/city_streets.json.gz", "rb").read()))
segments_by_street = defaultdict(list)
for segment in network["segments"]:
    segments_by_street[segment["key"]].append(segment)
log(f"centrelines: {len(network['segments'])} segments across {len(segments_by_street)} streets")

# Nodes where two differently named streets meet: the corners kerbs must stop short of.
streets_at_node = defaultdict(set)
for segment in network["segments"]:
    for point in (segment["coords"][0], segment["coords"][-1]):
        streets_at_node[node_key(point)].add(segment["key"])
crossings = {node for node, keys in streets_at_node.items() if len(keys) > 1}
log(f"street crossings: {len(crossings)}")

log("loading sweeping schedules")
rows = list(csv.DictReader(io.StringIO(get(schedule_csv_url()).decode("utf-8-sig", "replace"))))
log(f"schedule rows: {len(rows)}")

schedules = []
rows_by_street = defaultdict(list)
seen_rows = set()
stats = defaultdict(int)

for row in rows:
    key = normalise(row["st_name"])
    if not key:
        stats["rows_without_street"] += 1
        continue

    identity = (
        key,
        row["side"],
        row["losta"],
        row["hista"],
        row["start_time"],
        row["end_time"],
        tuple(row[day] for day in DAYS),
        tuple(row[week] for week in WEEKS),
    )
    if identity in seen_rows:
        stats["duplicate_rows"] += 1
        continue
    seen_rows.add(identity)

    flags = 0
    if truthy(row["every_day"]):
        flags |= FLAG_EVERY_DAY
    if truthy(row["year_round"]):
        flags |= FLAG_YEAR_ROUND
    if truthy(row["one_way"]):
        flags |= FLAG_ONE_WAY
    if truthy(row["north_end_pilot"]):
        flags |= FLAG_NORTH_END_PILOT

    index = len(schedules)
    schedules.append(
        [
            row["st_name"],
            row["dist_name"],
            side_of(row["side"]),
            row["from"],
            row["to"],
            row["start_time"],
            row["end_time"],
            sum(1 << position for position, day in enumerate(DAYS) if truthy(row[day])),
            sum(1 << position for position, week in enumerate(WEEKS) if truthy(row[week])),
            flags,
        ]
    )
    rows_by_street[key].append(
        {
            "index": index,
            "side": side_of(row["side"]),
            "low": feet(row["losta"]),
            "high": feet(row["hista"]),
            "main_id": row["main_id"],
        }
    )

log(f"schedules kept: {len(schedules)} across {len(rows_by_street)} streets")

blocks = []
street_reports = []

for key, street_rows in rows_by_street.items():
    street_segments = segments_by_street.get(key)
    if not street_segments:
        stats["schedules_without_geometry"] += len(street_rows)
        street_reports.append({"street": key, "issue": "no matching street in the city layer", "schedules": len(street_rows)})
        continue

    chains = [orient(chain) for chain in build_chains(street_segments)]
    chains.sort(key=chain_sort_key)

    # One station axis for the whole street, so a block's feet mean the same thing everywhere.
    axis = []
    base = 0.0
    for chain in chains:
        points = chain_points(chain)
        marks = stations(points)
        shifted = [base + mark for mark in marks]
        axis.append(
            {
                "points": points,
                "marks": shifted,
                "crossings": crossing_marks(points, shifted, crossings),
                "parity": left_parity(chain),
            }
        )
        base += marks[-1]
    measured = base

    declared = max((row["high"] or 0.0) for row in street_rows)
    scale = measured / declared if declared > 0 else 0.0
    scale_ok = bool(scale) and abs(scale - 1.0) <= SCALE_TOLERANCE

    # A chain reads its own parity off its address ranges; one that has none borrows the
    # street's majority rather than dropping off the map.
    votes = defaultdict(int)
    for part in axis:
        if part["parity"]:
            votes[part["parity"]] += 1
    majority = max(votes, key=votes.get) if votes else None
    if not majority:
        stats["streets_without_parity"] += 1

    placed_here = 0
    for row in street_rows:
        low = row["low"]
        high = row["high"]
        if low is None or high is None or high <= low:
            low, high = 0.0, measured
            confidence = "medium"
            reason = "whole street: the schedule gives no block stationing"
        elif scale_ok:
            # Stationing and geometry agree on the street's length, so stretch the block onto
            # the measured line and absorb the fraction of a percent they differ by.
            low, high = low * scale, high * scale
            confidence = "high"
            reason = "stationed block"
        else:
            # Usually only part of this street is swept, so its longest block is shorter than
            # the street. The block's own feet still locate it; we just can't cross-check them.
            low, high = min(low, measured), min(high, measured)
            confidence = "medium"
            reason = "stationed block, street length unconfirmed"

        if row["side"] != "none" and not majority:
            confidence = "low"
            reason = "side unknown: no address parity on this street"

        pieces = 0
        for part in axis:
            parity = part["parity"] or majority
            if row["side"] == "none" or not parity:
                sideways = 0.0
            else:
                sideways = KERB_OFFSET_METRES if row["side"] == parity else -KERB_OFFSET_METRES
            covered = max(low, part["marks"][0]), min(high, part["marks"][-1])
            for start, end in spans(
                covered[0],
                covered[1],
                part["crossings"],
                INTERSECTION_TRIM_METRES * FEET_PER_METRE,
                MINIMUM_BLOCK_METRES * FEET_PER_METRE,
            ):
                cut = clip(part["points"], part["marks"], start, end)
                if len(cut) < 2:
                    continue
                blocks.append({"s": row["index"], "c": confidence, "r": reason, "coords": offset(cut, sideways)})
                pieces += 1

        if pieces:
            placed_here += 1
            stats[f"placed_{confidence}"] += 1
        else:
            stats["schedules_unplaced"] += 1

    if placed_here < len(street_rows) or not scale_ok or not majority:
        street_reports.append(
            {
                "street": key,
                "schedules": len(street_rows),
                "placed": placed_here,
                "chains": len(axis),
                "measuredFeet": round(measured),
                "declaredFeet": round(declared),
                "scale": round(scale, 3) if scale else None,
                "parity": majority,
                "issue": "; ".join(
                    filter(
                        None,
                        [
                            None if placed_here == len(street_rows) else "some blocks unplaced",
                            None if scale_ok else "stationing disagrees with measured length",
                            None if majority else "no address parity",
                        ],
                    )
                ),
            }
        )

if len(blocks) < 3000:
    raise SystemExit(f"only {len(blocks)} blocks placed; refusing to publish a truncated dataset")

generated_at = datetime.now(timezone.utc).isoformat()
report = {
    "generatedAt": generated_at,
    "streetsFetchedAt": network["fetchedAt"],
    "totals": {
        "scheduleRows": len(rows),
        "schedules": len(schedules),
        "blocks": len(blocks),
        **{name: stats[name] for name in sorted(stats)},
    },
    "streets": sorted(
        [entry for entry in street_reports if entry.get("issue")],
        key=lambda entry: entry.get("schedules", 0),
        reverse=True,
    )[:200],
}

write_atomically(
    f"{VOLUME}/blocks.json.gz",
    gzip.compress(
        json.dumps(
            {"generatedAt": generated_at, "schedules": schedules, "blocks": blocks},
            separators=(",", ":"),
        ).encode(),
        6,
    ),
)
write_atomically(f"{VOLUME}/match_report.json", json.dumps(report, indent=2).encode())

log(json.dumps(report["totals"], indent=2))
log(f"streets with something to look at: {len(report['streets'])}")
print(json.dumps(report["totals"]))
