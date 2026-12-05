from pathlib import Path
import random
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"


def create_scene(width: int, height: int, seed: int = 42) -> Image.Image:
    rng = random.Random(seed)
    img = Image.new("RGB", (width, height))
    pixels = img.load()

    for y in range(height):
        for x in range(width):
            r = int((x / width) * 180 + (y / height) * 40 + rng.randint(-18, 18))
            g = int((y / height) * 170 + 40 + rng.randint(-18, 18))
            b = int(200 - (x / width) * 120 + rng.randint(-18, 18))
            pixels[x, y] = (
                max(0, min(255, r)),
                max(0, min(255, g)),
                max(0, min(255, b)),
            )

    draw = ImageDraw.Draw(img)
    for i in range(12):
        cx = int((i + 1) * width / 13)
        cy = int(height * (0.25 + 0.5 * ((i % 3) / 2)))
        radius = max(8, width // 18)
        draw.ellipse(
            (cx - radius, cy - radius, cx + radius, cy + radius),
            outline=(255, 255, 255),
            width=max(1, width // 300),
        )

    return img


def main() -> None:
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)

    high_img = create_scene(1080, 720, seed=42)
    high_path = PUBLIC_DIR / "img-high.jpg"
    high_img.save(high_path, format="JPEG", quality=86)

    low_img = high_img.resize((540, 360), Image.Resampling.BILINEAR)
    low_path = PUBLIC_DIR / "img-low.jpg"
    low_img.save(low_path, format="JPEG", quality=68)

    print(f"{high_path}: {high_path.stat().st_size} bytes")
    print(f"{low_path}: {low_path.stat().st_size} bytes")


if __name__ == "__main__":
    main()
