import sys
import io
from PIL import Image, ImageDraw, ImageFont

# Create a 400x300 image with a gradient background
width, height = 400, 300
img = Image.new("RGB", (width, height))
draw = ImageDraw.Draw(img)

# Draw a gradient background
for y in range(height):
    r = int(80 + (175 * y / height))
    g = int(40 + (100 * y / height))
    b = int(200 - (80 * y / height))
    draw.line([(0, y), (width, y)], fill=(r, g, b))

# Draw some shapes
draw.ellipse([50, 50, 180, 180], fill=(255, 200, 80), outline=(255, 255, 255), width=3)
draw.rectangle([220, 80, 350, 220], fill=(80, 220, 180), outline=(255, 255, 255), width=3)
draw.polygon([(300, 30), (370, 130), (230, 130)], fill=(255, 100, 100), outline=(255, 255, 255), width=2)

# Add text
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 28)
except OSError:
    font = ImageFont.load_default()

draw.text((80, 240), "Hello from Python!", fill=(255, 255, 255), font=font)

# Write PNG bytes as an HTTP response to stdout
buf = io.BytesIO()
img.save(buf, format="PNG")
png_bytes = buf.getvalue()

sys.stdout.buffer.write(f"HTTP/1.1 200 OK\r\nContent-Type: image/png\r\nContent-Length: {len(png_bytes)}\r\n\r\n".encode())
sys.stdout.buffer.write(png_bytes)
