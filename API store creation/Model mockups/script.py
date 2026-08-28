import base64
import hashlib
import io
import json
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageFilter

from models import BACKDROPS, LIGHTING, SUBJECTS

PRINT_DIR = "/storage/printfiles"
OUT_DIR = "/storage/mockups"
RAW_DIR = "/storage/mockups/raw"
OUT_SIZE = (1200, 1500)
GEN_SIZE = "1024x1536"
WORKERS = 4

# Bella + Canvas 3001 DTG placement. The print file's 2600px usable area maps to 62% of the measured
# chest, so every design lands at one physical scale and a longer phrase reads as a longer line
# rather than smaller type. The vertical anchor is measured against chest width too, so the print
# scales with the body rather than with however much of the hips is in frame.
PRINT_AREA_WIDTH = 2600
PRINT_AREA_ON_CHEST = 0.62
GRAPHIC_TOP_RATIO = 0.42

# House framing, applied after the print is composited: the chest spans this share of the finished
# width and the collar sits this far down it, so the grid reads as one shoot at one type size.
FRAME_CHEST_SHARE = 0.48
FRAME_COLLAR_SHARE = 0.13


def prompt_for(entry, index):
    subject = SUBJECTS[index % len(SUBJECTS)]
    light = LIGHTING[index % len(LIGHTING)]
    backdrop = BACKDROPS[(index // 2) % len(BACKDROPS)]
    fabric = (
        "heather cotton with a subtle two-tone melange weave"
        if "Heather" in entry["garment_name"]
        else "solid combed ring-spun cotton"
    )
    return (
        f"Photorealistic apparel catalogue photograph of a plain unisex crew-neck t-shirt in "
        f"{entry['garment_name'].lower()} (exactly the colour {entry['garment_hex']}), {fabric}, "
        f"worn by {subject}. Relaxed everyday retail fit, natural fabric folds and a visible cotton "
        f"weave, short sleeves, ribbed collar. Framed from the collarbone down to the hips: the "
        f"head, chin, mouth and face are entirely outside the frame, cropped away above the "
        f"shoulders. Camera straight on at chest height, 50mm lens at f/4, sharp focus on the "
        f"fabric. {light}. {backdrop}. The chest is completely blank: absolutely no text, letters, "
        f"numbers, logos, prints, graphics, embroidery, pockets or patterns anywhere on the "
        f"garment. An ordinary person with a slim-to-average build, not a fitness model, no visible "
        f"muscle definition. The shirt hangs cleanly and drapes straight down from the chest so the "
        f"garment's true cut is visible."
    )


def generate(prompt):
    request = urllib.request.Request(
        f"{os.environ['OPENAI_BASE_URL'].rstrip('/')}/images/generations",
        data=json.dumps(
            {
                "model": "gpt-image-1",
                "prompt": prompt,
                "size": GEN_SIZE,
                "quality": "medium",
                "n": 1,
                "output_format": "png",
            }
        ).encode(),
        headers={"Content-Type": "application/json", "Authorization": "Bearer placeholder"},
    )
    with urllib.request.urlopen(request, timeout=280) as response:
        payload = json.load(response)
    data = base64.b64decode(payload["data"][0]["b64_json"])
    return Image.open(io.BytesIO(data)).convert("RGB")


def garment_masks(photo):
    """Candidate shirt masks, tightest first, plus the loose mask used to clip the ink.

    The catalogue hex is not used: the mask has to hold however faithfully the generator hit the
    colour. Placement is measured from the tightest mask that still describes a plausible torso — a
    loose one lets a close skin tone (mauve against tan, notably) join the neck to the shirt, while a
    tight one falls apart on heather melange. The loose mask only clips the ink, so a fold shaded
    past the strict threshold still takes print.
    """
    pixels = np.asarray(photo, dtype=np.float32)
    height, width, _ = pixels.shape
    sample = pixels[
        int(height * 0.30) : int(height * 0.55), int(width * 0.38) : int(width * 0.62)
    ]
    reference = np.median(sample.reshape(-1, 3), axis=0)
    distance = np.linalg.norm(pixels - reference, axis=2)

    def cleaned(threshold):
        mask = Image.fromarray(((distance < threshold) * 255).astype("uint8"))
        return np.asarray(mask.filter(ImageFilter.ModeFilter(9))) > 127

    return [cleaned(threshold) for threshold in (30, 38, 46, 54)], cleaned(62)


def centre_runs(mask):
    """For each row, the contiguous run of garment pixels spanning the middle of the frame.

    The backdrop or a close skin tone can join the mask, so the torso is followed as one run through
    the centre column instead of trusting the mask's outer bounding box.
    """
    height, width = mask.shape
    middle = width // 2
    runs = []
    for row in range(height):
        line = mask[row]
        if not line[middle]:
            runs.append(None)
            continue
        left = middle
        while left > 0 and line[left - 1]:
            left -= 1
        right = middle
        while right < width - 1 and line[right + 1]:
            right += 1
        runs.append((left, right))
    return runs


def chest_box(mask):
    """Where the torso starts and ends, and how wide the shirt is across the chest.

    The top is the first row that stays garment for the next 60 rows, so a stray wide row across the
    collar or a shoulder cannot pull the print up onto the neck. The width is a median over the upper
    half of the torso: a single row can be cut short by an arm or a deep fold, and a mis-measured
    chest would scale the print and the framing with it. The midline is deliberately not taken from
    here — see midline().
    """
    height, width = mask.shape
    runs = centre_runs(mask)
    body = [row for row, run in enumerate(runs) if run and run[1] - run[0] > width * 0.15]
    if len(body) < height * 0.1:
        raise RuntimeError("could not find the garment in the generated photo")

    solid = set(body)
    sustained = [row for row in body if all(row + step in solid for step in range(60))]
    if not sustained:
        raise RuntimeError("could not find a continuous torso in the generated photo")

    top, bottom = sustained[0], body[-1]
    band = [row for row in body if top <= row <= top + (bottom - top) * 0.5]
    chest_width = int(np.median([runs[row][1] - runs[row][0] for row in band]))
    if chest_width < width * 0.35:
        raise RuntimeError("garment measured implausibly narrow; the mask did not hold")

    return top, bottom, chest_width


def measure(candidates):
    """The chest measurement from the tightest candidate mask that describes a plausible torso."""
    failure = None
    for mask in candidates:
        try:
            return chest_box(mask)
        except RuntimeError as error:
            failure = error
    raise failure


def figure_mask(photo):
    """The person, as the silhouette against the backdrop.

    Person-against-backdrop is a far larger colour step than shirt-against-shadow, so this holds
    where the garment mask slips.
    """
    pixels = np.asarray(photo, dtype=np.float32)
    height, width, _ = pixels.shape
    corners = np.concatenate(
        [
            pixels[0 : int(height * 0.05), 0 : int(width * 0.05)].reshape(-1, 3),
            pixels[0 : int(height * 0.05), int(width * 0.95) :].reshape(-1, 3),
        ]
    )
    distance = np.linalg.norm(pixels - np.median(corners, axis=0), axis=2)
    figure = Image.fromarray(((distance > 35) * 255).astype("uint8"))
    return np.asarray(figure.filter(ImageFilter.ModeFilter(11))) > 127


def silhouette_centre(figure, narrow, wide):
    """The midline of the silhouette over rows whose width falls between the two shares given.

    Only rows with both flanks inside the frame count: a row where an arm runs off the edge is
    measured on one side only, so its midpoint would be the frame's, not the body's. Returns None
    when too few rows qualify to trust the median.
    """
    width = figure.shape[1]
    spans = figure.sum(axis=1)
    first = np.argmax(figure, axis=1)
    last = width - 1 - np.argmax(figure[:, ::-1], axis=1)
    usable = (spans > width * narrow) & (spans < width * wide) & (first > 1) & (last < width - 2)
    if np.count_nonzero(usable) < 40:
        return None
    return int(np.median((first[usable] + last[usable]) / 2))


def ink_bbox(print_image):
    alpha = np.asarray(print_image.split()[-1])
    rows = np.where(alpha.sum(axis=1) > 0)[0]
    columns = np.where(alpha.sum(axis=0) > 0)[0]
    if rows.size == 0 or columns.size == 0:
        raise RuntimeError("print file is empty")
    return int(columns[0]), int(rows[0]), int(columns[-1]) + 1, int(rows[-1]) + 1


def settle(paintable, centre, anchor, bottom, chest_width, size):
    """The print position: the anchor, or the nearest spot below it that is all fabric.

    Nudging down off a fold or a collar shadow is worth doing, but sliding indefinitely is not — an
    unlucky mask used to walk the print halfway down the shirt, which is why the search stops at a
    fixed fraction of the chest and then takes the most fabric-covered position it saw.
    """
    target_width, target_height = size
    x = max(centre - target_width // 2, 0)
    limit = min(anchor + int(chest_width * 0.15), bottom - target_height - 1)
    best = None
    for y in range(anchor, max(limit, anchor + 1), 4):
        band = paintable[y : y + target_height, x : x + target_width]
        if band.shape != (target_height, target_width):
            continue
        covered = band.mean()
        if covered > 0.985:
            return x, y
        if best is None or covered > best[0]:
            best = (covered, y)
    if best is None or best[0] < 0.9:
        raise RuntimeError("found no clear stretch of fabric for the print")
    return x, best[1]


def reframe(photo, centre, top, chest_width):
    """Crop to the house framing: same chest width and same collar height in every mockup.

    The generator frames each shot differently, so the shirt filled anything from 35% to 52% of the
    frame. The print is scaled to the chest, which is physically right but means the type then read
    at a different size in every card of the grid. Cropping each photo to a fixed chest width fixes
    the type size and the vertical placement together, and it happens after the print is composited,
    so it cannot move the print relative to the garment.
    """
    width, height = photo.size
    crop_width = min(round(chest_width / FRAME_CHEST_SHARE), width)
    crop_height = min(round(crop_width * OUT_SIZE[1] / OUT_SIZE[0]), height)
    crop_width = round(crop_height * OUT_SIZE[0] / OUT_SIZE[1])

    left = min(max(centre - crop_width // 2, 0), width - crop_width)
    upper = min(max(top - round(crop_height * FRAME_COLLAR_SHARE), 0), height - crop_height)
    cropped = photo.crop((left, upper, left + crop_width, upper + crop_height))
    return cropped.resize(OUT_SIZE, Image.LANCZOS)


def midline(photo, label):
    """The figure's midline: where the person actually is, not where the shirt's colour mask says.

    Reading the midline off the garment turned out to be the whole problem. That mask loses a flank
    to directional lighting or gains an arm to a close skin tone, and across sixty shots it ranged
    over a fifth of a chest width — every one of those errors moved both the print and the crop. The
    silhouette against the backdrop is measured on a far larger colour step and landed within three
    percent of the frame's centre on every shot where it read at all, so it is the reference now: the
    torso rows first, the narrower neck-and-shoulder rows when an arm leaves the frame on every torso
    row, and the frame's centre when the subject fills the frame edge to edge and neither reads.
    """
    figure = figure_mask(photo)
    torso = silhouette_centre(figure, 0.2, 1.01)
    stack = silhouette_centre(figure, 0.08, 0.6)
    centre = torso if torso is not None else stack
    source = "torso" if torso is not None else ("stack" if stack is not None else "frame")
    if centre is None:
        centre = photo.size[0] // 2
    print(f"{label} midline {centre} from {source}", file=sys.stderr)
    return centre


def apply_print(photo, print_image, candidates, paintable, label):
    top, bottom, chest_width = measure(candidates)
    centre = midline(photo, label)

    graphic = print_image.crop(ink_bbox(print_image))
    scale = chest_width * PRINT_AREA_ON_CHEST / PRINT_AREA_WIDTH
    target_width = max(round(graphic.width * scale), 8)
    target_height = max(round(graphic.height * scale), 2)
    graphic = graphic.resize((target_width, target_height), Image.LANCZOS).filter(
        ImageFilter.GaussianBlur(0.6)
    )

    anchor = top + int(chest_width * GRAPHIC_TOP_RATIO)
    x, y = settle(paintable, centre, anchor, bottom, chest_width, (target_width, target_height))

    patch = np.asarray(photo.crop((x, y, x + target_width, y + target_height)), dtype=np.float32)
    ink = np.asarray(graphic, dtype=np.float32)

    # Modulate the ink by the fabric's own shading and clip it to garment pixels, so folds read
    # through the print and nothing bleeds onto skin or backdrop.
    fabric_light = patch.mean(axis=2, keepdims=True)
    shading = np.clip(fabric_light / (float(np.median(fabric_light)) or 1.0), 0.55, 1.35)
    printed = np.clip(ink[:, :, :3] * shading, 0, 255)

    garment_here = paintable[y : y + target_height, x : x + target_width][:, :, None]
    alpha = (ink[:, :, 3:4] / 255.0) * 0.94 * garment_here

    blended = patch * (1 - alpha) + printed * alpha
    photo.paste(Image.fromarray(blended.astype("uint8")), (x, y))
    return photo, centre, top, chest_width


def photograph(entry, index, reshoot):
    """The bare-shirt photograph for this combination, generated once and then reused.

    The model shot is the expensive half and has nothing to do with the wording, so changing a
    design's text only recomposites. Pass the id in `reshoot` to buy a new photograph.
    """
    raw_path = os.path.join(RAW_DIR, f"{entry['id']}.png")
    if os.path.exists(raw_path) and not reshoot:
        return Image.open(raw_path).convert("RGB")

    photo = generate(prompt_for(entry, index))
    photo.save(raw_path, "PNG")
    print(f"photographed {entry['id']}", file=sys.stderr)
    return photo


def shoot(entry, index, reshoot):
    print_path = os.path.join(PRINT_DIR, f"{entry['id']}.png")
    photo = photograph(entry, index, reshoot)
    geometry, paintable = garment_masks(photo)
    photo, centre, top, chest_width = apply_print(
        photo, Image.open(print_path).convert("RGBA"), geometry, paintable, entry["id"]
    )
    photo = reframe(photo, centre, top, chest_width)

    out_path = os.path.join(OUT_DIR, f"{entry['id']}.jpg")
    photo.save(out_path, "JPEG", quality=88, optimize=True, progressive=True)
    print(f"composited {entry['id']}", file=sys.stderr)

    return {
        "id": entry["id"],
        "design": entry["design"],
        "garment": entry["garment"],
        "art_sha256": entry["sha256"],
        "sha256": hashlib.sha256(open(out_path, "rb").read()).hexdigest()[:16],
        "bytes": os.path.getsize(out_path),
        "subject": SUBJECTS[index % len(SUBJECTS)],
    }

def main():
    raw = sys.stdin.read().strip()
    request = json.loads(raw) if raw.startswith("{") else {}
    only = set(request.get("only") or [])
    reshoot = set(request.get("reshoot") or [])
    if request.get("reshoot_all"):
        reshoot = {"*"}
    # Placement changes affect every card, so there has to be a way to re-composite the whole set
    # onto the photographs already on disk without paying to shoot them again.
    recomposite = bool(request.get("recomposite_all"))

    with open(os.path.join(PRINT_DIR, "manifest.json")) as handle:
        artwork = json.load(handle)["files"]

    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(RAW_DIR, exist_ok=True)
    manifest_path = os.path.join(OUT_DIR, "manifest.json")
    previous = {}
    if os.path.exists(manifest_path):
        with open(manifest_path) as handle:
            previous = {image["id"]: image for image in json.load(handle).get("images", [])}

    keep = []
    todo = []
    for index, entry in enumerate(artwork):
        existing = previous.get(entry["id"])
        on_disk = os.path.exists(os.path.join(OUT_DIR, f"{entry['id']}.jpg"))
        current = bool(existing) and on_disk and existing.get("art_sha256") == entry["sha256"]
        wanted = not only or entry["id"] in only
        needs_photo = "*" in reshoot or entry["id"] in reshoot

        if wanted and (recomposite or needs_photo or not current or entry["id"] in only):
            todo.append((entry, index, needs_photo))
        elif existing and on_disk:
            keep.append(existing)

    shot = []
    if todo:
        with ThreadPoolExecutor(max_workers=WORKERS) as pool:
            shot = list(pool.map(lambda job: shoot(*job), todo))

    order = {entry["id"]: position for position, entry in enumerate(artwork)}
    images = sorted(keep + shot, key=lambda image: order.get(image["id"], 0))

    live = {image["id"] for image in images}
    for name in os.listdir(OUT_DIR):
        if name.endswith(".jpg") and name[:-4] not in live:
            os.remove(os.path.join(OUT_DIR, name))
            print(f"removed retired mockup {name}", file=sys.stderr)
    for name in os.listdir(RAW_DIR):
        if name.endswith(".png") and name[:-4] not in live:
            os.remove(os.path.join(RAW_DIR, name))

    with open(manifest_path, "w") as handle:
        json.dump({"images": images}, handle, indent=2)

    print(json.dumps({"mockups": len(images), "rebuilt": len(shot)}))


main()
