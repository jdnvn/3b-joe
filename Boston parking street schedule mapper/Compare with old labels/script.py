"""Regression check: does the rebuilt map still say what the old app said?

The old app is the only other labelling of these streets we have, so it's worth knowing where
the rebuild disagrees with it — not because the old labels were right, but because a large,
lopsided disagreement is a sign of a systematic mistake rather than a set of fixes.

Nothing here feeds the map. It reads the published block file and prints a comparison.
"""

import gzip
import json
import math
import struct
import sys
import urllib.request
from collections import Counter, defaultdict

REPO = "jdnvn/opensweepmap"
DUMP_PATH = "backups/sweepmaps_backup_20240918_203022.sql"
SIDEWALK_PATH = "geojsons/boston_street_cleaning_2.geojson"
VOLUME = "/storage/sweep_data"

# The old geometry traced sidewalks, the new traces kerbs offset from the centre line, so
# corresponding lines sit a few metres apart rather than on top of each other.
MATCH_RADIUS_METRES = 20.0
CELL_DEGREES = 0.0004  # roughly 30–40 m, so a candidate is always within one cell of its match

DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
METRES_PER_DEG_LAT = 111132.0

SUFFIXES = {
    "street": "st", "avenue": "ave", "av": "ave", "road": "rd", "place": "pl", "square": "sq",
    "terrace": "ter", "court": "ct", "drive": "dr", "lane": "ln", "boulevard": "blvd",
    "parkway": "pkwy", "highway": "hwy", "circle": "cir", "alley": "aly", "al": "aly",
    "extension": "ext", "north": "n", "south": "s", "east": "e", "west": "w",
    "saint": "st", "mount": "mt",
}


def normalise(name):
    if not name:
        return ""
    lowered = name.lower().replace("'", "")
    cleaned = "".join(character if character.isalnum() else " " for character in lowered)
    return " ".join(SUFFIXES.get(part, part) for part in cleaned.split())


def log(message):
    print(message, file=sys.stderr)


def github_raw(path):
    request = urllib.request.Request(
        f"https://api.github.com/repos/{REPO}/contents/{path}",
        headers={"Accept": "application/vnd.github.raw"},
    )
    with urllib.request.urlopen(request, timeout=180) as response:
        return response.read()


def copy_rows(dump, table):
    marker = f"COPY public.{table} ("
    start = dump.index(marker)
    columns = dump[start + len(marker) : dump.index(")", start)].split(", ")
    body_start = dump.index("\n", start) + 1
    body_end = dump.index("\n\\.\n", body_start)
    for line in dump[body_start:body_end].split("\n"):
        yield dict(zip(columns, line.split("\t")))


def first_point(hex_geometry):
    buffer = bytes.fromhex(hex_geometry)
    geom_type = struct.unpack_from("<I", buffer, 1)[0]
    offset = 5 + (4 if geom_type & 0x20000000 else 0) + 4
    x, y = struct.unpack_from("<2d", buffer, offset)
    return (round(x, 6), round(y, 6))


def truthy(value):
    return value == "t"


def cell(longitude, latitude):
    return (int(longitude / CELL_DEGREES), int(latitude / CELL_DEGREES))


log("loading the rebuilt map")
built = json.loads(gzip.decompress(open(f"{VOLUME}/segments.json.gz", "rb").read()))
quant = built["quant"]
new_schedules = built["schedules"]

index = defaultdict(list)
for row in built["segments"]:
    schedule_index = row[0]
    x, y = row[1], row[2]
    points = [(x / quant, y / quant)]
    for position in range(3, len(row), 2):
        x += row[position]
        y += row[position + 1]
        points.append((x / quant, y / quant))
    for longitude, latitude in points:
        index[cell(longitude, latitude)].append((longitude, latitude, schedule_index))
log(f"rebuilt lines: {len(built['segments'])} across {len(index)} index cells")

log("loading the old dump")
dump = github_raw(DUMP_PATH).decode("utf-8", "replace")
old_schedules = {}
for row in copy_rows(dump, "schedules"):
    old_schedules[int(row["id"])] = {
        "days": sum(1 << position for position, day in enumerate(DAYS) if truthy(row[day])),
        "start": row["start_time"],
        "side": row["side"],
        "street": row["street_name"],
    }

old_by_point = {}
for row in copy_rows(dump, "sidewalks"):
    key = first_point(row["geometry"])
    if key in old_by_point or row["status"] != "ok" or row["schedule_id"] == "\\N":
        continue
    old_by_point[key] = int(row["schedule_id"])
del dump
log(f"old labelled rows: {len(old_by_point)}")

log("loading the old sidewalk geometry")
geojson = json.loads(github_raw(SIDEWALK_PATH).decode("utf-8", "replace").replace("NaN", "null"))

tally = Counter()
changes = []

for feature in geojson["features"]:
    geometry = feature.get("geometry")
    if not geometry or geometry.get("type") != "LineString" or len(geometry["coordinates"]) < 2:
        continue
    coordinates = geometry["coordinates"]
    old_schedule_id = old_by_point.get(tuple(round(value, 6) for value in coordinates[0]))
    if old_schedule_id is None:
        continue
    old = old_schedules.get(old_schedule_id)
    if not old:
        continue

    longitude, latitude = coordinates[len(coordinates) // 2]
    scale = 111320.0 * math.cos(math.radians(latitude))
    home = cell(longitude, latitude)
    old_street = normalise(feature["properties"].get("street_name"))
    old_side = old["side"]

    # Compare like with like. The old sidewalk line runs between the two new kerb lines, so the
    # nearest line is often the opposite side — which would read as a disagreement when the two
    # datasets actually agree. Only the same street and the same side are comparable.
    best = None
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for candidate_lon, candidate_lat, schedule_index in index.get((home[0] + dx, home[1] + dy), ()):
                schedule = new_schedules[schedule_index]
                if normalise(schedule[0]) != old_street:
                    continue
                if old_side in ("odd", "even") and schedule[2] != old_side:
                    continue
                distance = math.hypot((candidate_lon - longitude) * scale, (candidate_lat - latitude) * METRES_PER_DEG_LAT)
                if best is None or distance < best[0]:
                    best = (distance, schedule_index)

    if best is None or best[0] > MATCH_RADIUS_METRES:
        tally["no_matching_street_and_side_nearby"] += 1
        continue

    new = new_schedules[best[1]]
    same_days = new[7] == old["days"]
    same_start = new[5] == old["start"]
    if same_days and same_start:
        tally["agree"] += 1
    else:
        tally["differ"] += 1
        if len(changes) < 400:
            changes.append(
                {
                    "street": feature["properties"].get("street_name"),
                    "oldSide": old["side"],
                    "newSide": new[2],
                    "oldDays": old["days"],
                    "newDays": new[7],
                    "oldStart": old["start"],
                    "newStart": new[5],
                    "distanceMetres": round(best[0], 1),
                    "midpoint": [round(longitude, 6), round(latitude, 6)],
                }
            )

compared = tally["agree"] + tally["differ"]
side_flips = sum(1 for change in changes if change["oldSide"] != change["newSide"])

summary = {
    "generatedAt": built["generatedAt"],
    "tally": dict(sorted(tally.items())),
    "compared": compared,
    "agreement": round(tally["agree"] / compared, 4) if compared else None,
    "sideFlipsInSample": side_flips,
    "sampleSize": len(changes),
}

log(json.dumps(summary, indent=2))
log("\nsample differences:")
for change in changes[:15]:
    log(
        f"  {change['street']}: {change['oldSide']} {change['oldStart']} (days {change['oldDays']})"
        f" -> {change['newSide']} {change['newStart']} (days {change['newDays']})"
        f" at {change['distanceMetres']}m"
    )

print(json.dumps({**summary, "differences": changes}))
