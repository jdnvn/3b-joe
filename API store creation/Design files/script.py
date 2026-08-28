import hashlib
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

from designs import DESIGNS, GARMENTS

WIDTH, HEIGHT = 3600, 4800
FONT_PATH = "fonts/JetBrainsMono-ExtraBold.ttf"
OUT_DIR = "/storage/printfiles"
MAX_WIDTH = 2600
TYPE_SIZE = 260


def fitted_font(draw, text):
    """One type size across the whole range, shrunk only when a phrase runs past the print area.

    Fitting each phrase to the full print width instead would set a three-word joke in huge letters
    and a long flag in tiny ones — the line has to get wider, not the type bigger.
    """
    size = TYPE_SIZE
    while size > 80:
        font = ImageFont.truetype(FONT_PATH, size)
        box = draw.textbbox((0, 0), text, font=font)
        if box[2] - box[0] <= MAX_WIDTH:
            return font
        size -= 4
    return ImageFont.truetype(FONT_PATH, size)


def render(text, ink):
    image = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    font = fitted_font(draw, text)
    box = draw.textbbox((0, 0), text, font=font)
    width = box[2] - box[0]
    height = box[3] - box[1]

    # One quiet line, placed on the upper chest. The print file contains no decoration, attribution,
    # fake terminal furniture, or secondary joke — the phrase is the entire graphic.
    x = (WIDTH - width) // 2 - box[0]
    y = 2200 - box[1]
    draw.text((x, y), text, font=font, fill=ink)

    return image, width, height


os.makedirs(OUT_DIR, exist_ok=True)
files = []

for design in DESIGNS:
    for garment in GARMENTS:
        file_id = f"{design['id']}-{garment['id']}"
        path = os.path.join(OUT_DIR, f"{file_id}.png")
        image, width, height = render(design["text"], garment["ink"])
        image.save(path, "PNG", optimize=True)
        files.append(
            {
                "id": file_id,
                "design": design["id"],
                "text": design["text"],
                "source": design["source"],
                "garment": garment["id"],
                "garment_name": garment["name"],
                "garment_hex": garment["hex"],
                "ink": garment["ink"],
                "print_width": width,
                "print_height": height,
                "bytes": os.path.getsize(path),
                "sha256": hashlib.sha256(open(path, "rb").read()).hexdigest()[:16],
            }
        )
    print(f"{design['id']}: {len(GARMENTS)} colourways", file=sys.stderr)

# A retired file would stay publicly fetchable on /store-print-file forever, so the volume is
# trimmed to exactly what this library defines.
current = {f"{entry['id']}.png" for entry in files} | {"manifest.json"}
for name in os.listdir(OUT_DIR):
    if name not in current:
        os.remove(os.path.join(OUT_DIR, name))
        print(f"removed retired artwork {name}", file=sys.stderr)

with open(os.path.join(OUT_DIR, "manifest.json"), "w") as handle:
    json.dump({"files": files}, handle, indent=2)

print(
    json.dumps(
        {
            "designs": len(DESIGNS),
            "garments": len(GARMENTS),
            "files": len(files),
            "inks": {garment["id"]: garment["ink"] for garment in GARMENTS},
        }
    )
)
