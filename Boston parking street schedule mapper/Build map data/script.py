"""Encode the matched blocks into the compact file the map downloads, plus a review list.

Coordinates are quantised to 1e-5 degrees (about a metre, finer than the map ever renders)
and delta-encoded along each line, which is what keeps the whole city inside a payload the
browser can fetch once and colour locally.
"""

import gzip
import json
import os
import sys
import tempfile
from collections import Counter
from datetime import datetime, timezone

VOLUME = "/storage/sweep_data"
QUANT = 100000

ISSUES = {
    "whole street: the schedule gives no block stationing": "unstationed block",
    "stationed block, street length unconfirmed": "street length unconfirmed",
    "side unknown: no address parity on this street": "side unknown",
}


def log(message):
    print(message, file=sys.stderr)


def write_atomically(path, payload):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    handle, temp_path = tempfile.mkstemp(dir=os.path.dirname(path))
    with os.fdopen(handle, "wb") as out:
        out.write(payload)
    os.replace(temp_path, path)


log("loading matched blocks")
matched = json.loads(gzip.decompress(open(f"{VOLUME}/blocks.json.gz", "rb").read()))
schedules = matched["schedules"]
log(f"blocks: {len(matched['blocks'])}, schedules: {len(schedules)}")

segments = []
review = []
confidences = Counter()

for block in matched["blocks"]:
    points = []
    for x, y in block["coords"]:
        point = (round(x * QUANT), round(y * QUANT))
        if not points or point != points[-1]:
            points.append(point)
    if len(points) < 2:
        continue

    encoded = [block["s"], points[0][0], points[0][1]]
    for previous, current in zip(points, points[1:]):
        encoded.append(current[0] - previous[0])
        encoded.append(current[1] - previous[1])
    segments.append(encoded)
    confidences[block["c"]] += 1

    issue = ISSUES.get(block["r"])
    if issue:
        schedule = schedules[block["s"]]
        midpoint = block["coords"][len(block["coords"]) // 2]
        review.append(
            {
                "objectId": len(segments) - 1,
                "scheduleIndex": block["s"],
                "street": schedule[0],
                "suburb": schedule[1],
                "side": schedule[2],
                "block": f"{schedule[3]} → {schedule[4]}" if schedule[3] else "",
                "confidence": block["c"],
                "reason": block["r"],
                "issue": issue,
                "midpoint": [round(midpoint[0], 6), round(midpoint[1], 6)],
            }
        )

if len(segments) < 3000:
    raise SystemExit(f"only {len(segments)} segments built; refusing to publish a truncated dataset")

generated_at = datetime.now(timezone.utc).isoformat()
document = {
    "generatedAt": generated_at,
    "source": "Boston SAM street segments matched to the city's street sweeping schedule",
    "quant": QUANT,
    "schedules": schedules,
    "segments": segments,
}
payload = gzip.compress(json.dumps(document, separators=(",", ":")).encode(), 9)
write_atomically(f"{VOLUME}/segments.json.gz", payload)

meta = {
    "generatedAt": generated_at,
    "schedules": len(schedules),
    "segments": len(segments),
    "points": sum((len(segment) - 1) // 2 for segment in segments),
    "compressedBytes": len(payload),
    "confidence": dict(sorted(confidences.items())),
    "needsReview": len(review),
}
write_atomically(f"{VOLUME}/meta.json", json.dumps(meta, indent=2).encode())
write_atomically(
    f"{VOLUME}/review.json.gz",
    gzip.compress(json.dumps({"generatedAt": generated_at, "items": review}, separators=(",", ":")).encode(), 6),
)

log(json.dumps(meta, indent=2))
print(json.dumps(meta))
