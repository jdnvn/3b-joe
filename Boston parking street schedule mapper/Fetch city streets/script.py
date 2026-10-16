"""Publish Boston's SAM street centrelines, the geometric base for every block on the map.

Each segment carries the address range on its left and right, which is how the pipeline
decides which kerb is the odd side without trusting anyone's "side" attribute.
"""

import gzip
import json
import os
import sys
import tempfile
import time
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

VOLUME = "/storage/sweep_data"
LAYER = "https://data.boston.gov/api/3/action/datastore_search"
RESOURCE_ID = "6fa7932b-7bc8-42bc-9250-168d5f5dc1ad"
FIELDS = "_id,SEGMENT_ID,L_F_ADD,L_T_ADD,R_F_ADD,R_T_ADD,PRE_DIR,ST_NAME,ST_TYPE,SUF_DIR,STREET_ID,shape_wkt"
PAGE_SIZE = 2000
MINIMUM_SEGMENTS = 15000
DEADLINE = time.monotonic() + 270
expected_total = None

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


def log(message):
    print(message, file=sys.stderr)


def normalise(name):
    """Collapse a street name to a comparable key, so 'St. James Ave' meets 'ST JAMES AVE'."""
    if not name:
        return ""
    lowered = name.lower().replace("'", "")
    cleaned = "".join(character if character.isalnum() else " " for character in lowered)
    return " ".join(SUFFIXES.get(part, part) for part in cleaned.split())


def get_json(url):
    request = urllib.request.Request(url, headers={"User-Agent": "opensweepmap-rebuild/1.0"})
    for attempt in range(3):
        remaining = DEADLINE - time.monotonic()
        if remaining <= 0:
            raise TimeoutError("Street download exceeded its 270-second budget")
        try:
            with urllib.request.urlopen(request, timeout=min(25, remaining)) as response:
                return json.loads(response.read())
        except (TimeoutError, urllib.error.URLError, ConnectionError) as error:
            if isinstance(error, urllib.error.HTTPError) and error.code not in (408, 429, 500, 502, 503, 504):
                raise
            if attempt == 2:
                raise
            delay = 2 ** attempt
            if time.monotonic() + delay >= DEADLINE:
                raise
            log(f"Temporary download failure ({error}); retrying in {delay}s")
            time.sleep(delay)


def query(offset):
    global expected_total
    parameters = urllib.parse.urlencode({
        "resource_id": RESOURCE_ID, "fields": FIELDS,
        "sort": "_id asc", "offset": offset, "limit": PAGE_SIZE,
    })
    payload = get_json(f"{LAYER}?{parameters}")
    if payload.get("success") is not True:
        raise RuntimeError(f"Boston datastore refused offset {offset}: {payload.get('error')}")
    result = payload["result"]
    total = result["total"]
    if result.get("total_was_estimated") or not isinstance(total, int):
        raise RuntimeError("Boston datastore did not supply an exact record count")
    if expected_total is None:
        expected_total = total
    if total != expected_total:
        raise RuntimeError("Street dataset changed during download; refusing an inconsistent snapshot")
    records = result["records"]
    if len(records) != min(PAGE_SIZE, max(0, total - offset)):
        raise RuntimeError(f"Incomplete street page at offset {offset}")
    features = []
    for record in records:
        wkt = record.get("shape_wkt")
        paths = []
        if wkt and not wkt.upper().endswith("EMPTY"):
            if not re.match(r"^(MULTILINESTRING|LINESTRING)\s*\(", wkt, re.I):
                raise ValueError(f"Unexpected geometry for segment {record['SEGMENT_ID']}")
            for part in re.findall(r"\(([^()]+)\)", wkt):
                path = [list(map(float, pair.split())) for pair in part.split(",")]
                if any(len(point) != 2 or not (-72 < point[0] < -70 and 41 < point[1] < 43) for point in path):
                    raise ValueError("Street geometry is not Boston longitude/latitude")
                paths.append(path)
        features.append({"attributes": record, "geometry": {"paths": paths}})
    return features


def write_atomically(path, payload):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    handle, temp_path = tempfile.mkstemp(dir=os.path.dirname(path))
    with os.fdopen(handle, "wb") as out:
        out.write(payload)
    os.replace(temp_path, path)


def address(value):
    digits = "".join(character for character in str(value or "") if character.isdigit())
    number = int(digits) if digits else 0
    return number or None


segments = []
seen_ids = set()
offset = 0
while True:
    features = query(offset)
    for feature in features:
        attributes = feature["attributes"]
        paths = (feature.get("geometry") or {}).get("paths") or []
        if not paths or len(paths[0]) < 2:
            continue
        segment_id = attributes["SEGMENT_ID"]
        if segment_id in seen_ids:
            continue
        seen_ids.add(segment_id)

        parts = [attributes.get(field) for field in ("PRE_DIR", "ST_NAME", "ST_TYPE", "SUF_DIR")]
        display = " ".join(str(part).strip() for part in parts if part and str(part).strip())
        if not display:
            continue

        segments.append(
            {
                "id": segment_id,
                "streetId": attributes.get("STREET_ID"),
                "name": display,
                "key": normalise(display),
                "left": [address(attributes.get("L_F_ADD")), address(attributes.get("L_T_ADD"))],
                "right": [address(attributes.get("R_F_ADD")), address(attributes.get("R_T_ADD"))],
                "coords": [[round(x, 6), round(y, 6)] for x, y in paths[0]],
            }
        )
    log(f"offset {offset}: {len(features)} features, {len(segments)} kept")
    if len(features) < PAGE_SIZE:
        break
    offset += PAGE_SIZE

if len(segments) < MINIMUM_SEGMENTS:
    raise SystemExit(f"only {len(segments)} segments returned; refusing to publish a truncated network")

document = {
    "fetchedAt": datetime.now(timezone.utc).isoformat(),
    "source": f"{LAYER}?resource_id={RESOURCE_ID}",
    "segments": segments,
}
write_atomically(
    f"{VOLUME}/city_streets.json.gz",
    gzip.compress(json.dumps(document, separators=(",", ":")).encode(), 6),
)

summary = {
    "segments": len(segments),
    "distinctStreetKeys": len({segment["key"] for segment in segments}),
    "withAddressRange": sum(1 for s in segments if any(s["left"]) or any(s["right"])),
    "fetchedAt": document["fetchedAt"],
}
log(json.dumps(summary, indent=2))
print(json.dumps(summary))
