"""Extract the illustrations used by the measured-plan instruction.

Usage: python tools/extract_pdf_images.py path/to/instruction.pdf
Requires pypdf and Pillow.
"""

from pathlib import Path
import sys

from pypdf import PdfReader


IMAGE_NAMES = [
    ["dimensions", "structures-plan", "networks-plan"],
    ["apartment-sketch", "measurement-direction", "measurement-sequence"],
    ["rectangular-room", "complex-room", "partition-thickness"],
    ["networks-plan", "electrical-plan", "electrical-elevations"],
    ["equipment-elevation"],
    ["water-outlets", "heating-elevation"],
    [],
]


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    reader = PdfReader(sys.argv[1])
    if len(reader.pages) != len(IMAGE_NAMES):
        raise SystemExit("Unexpected PDF page count; review the image mapping.")
    output = Path(__file__).resolve().parents[1] / "assets" / "images"
    output.mkdir(parents=True, exist_ok=True)
    for page, names in zip(reader.pages, IMAGE_NAMES):
        images = list(page.images)
        if len(images) != len(names):
            raise SystemExit("Unexpected image count; review the image mapping.")
        for image, name in zip(images, names):
            suffix = Path(image.name).suffix.lower()
            (output / f"{name}{suffix}").write_bytes(image.data)


if __name__ == "__main__":
    main()
