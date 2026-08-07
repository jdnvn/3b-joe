"""Publish Boston's SAM street centrelines, the geometric base for every block on the map.

Each segment carries the address range on its left and right, which is how the pipeline
decides which kerb is the odd side without trusting anyone's "side" attribute.
"""

import gzip
import json
import os
import sys
import tempfile
import urllib.parse
import urllib.request
from datetime import datetime, timezone

VOLUME = "/storage/sweep_data"
LAYER = "https://gisportal.boston.gov/arcgis/rest/services/Infrastructure/OpenData/MapServer/8"
FIELDS = "SEGMENT_ID,L_F_ADD,L_T_ADD,R_F_ADD,R_T_ADD,PRE_DIR,ST_NAME,ST_TYPE,SUF_DIR,STREET_ID,ONEWAY"
PAGE_SIZE = 2000
MINIMUM_SEGMENTS = 15000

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
    with urllib.request.urlopen(request, timeout=120) as response:
        return json.loads(response.read())


def query(offset):
    parameters = urllib.parse.urlencode(
        {
            "where": "1=1",
            "outFields": FIELDS,
            "returnGeometry": "true",
            "outSR": "4326",
            "f": "json",
            "orderByFields": "OBJECTID",
            "resultOffset": offset,
            "resultRecordCount": PAGE_SIZE,
        }
    )
    payload = get_json(f"{LAYER}/query?{parameters}")
    if "error" in payload:
        raise SystemExit(f"ArcGIS refused the query at offset {offset}: {payload['error']}")
    return payload.get("features", [])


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
    "source": LAYER,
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
