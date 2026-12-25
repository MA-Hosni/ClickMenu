"""Optional independent optical check of the synthetic Club QR evidence."""
from pathlib import Path
import sys

import pymupdf
from PIL import Image
import zxingcpp


root = Path(sys.argv[1])
destination = "https://olive.example/club"
long_url = "https://" + ("restaurant" * 5 + ".") * 4 + "example/club"


def verify(image, label, expected=destination):
    codes = zxingcpp.read_barcodes(image, formats=zxingcpp.BarcodeFormat.QRCode)
    if len(codes) != 1 or codes[0].text != expected:
        raise ValueError(f"Unexpected QR payload or count in {label}")
    print(f"PASS {label}")


for name in ("preview", "02-desktop", "03-mobile", "04-tablet", "05-french", "06-arabic", "07-dark"):
    with Image.open(root / f"{name}.png") as image:
        verify(image, name)

for name in ("membership-qr.svg", "12-invitation.pdf", "13-invitation.pdf",
             "14-invitation.pdf", "15-no-background.pdf", "long-brand.pdf"):
    with pymupdf.open(root / name) as document:
        if len(document) != 1:
            raise ValueError(f"Expected one page in {name}")
        page = document[0]
        if document.is_pdf and (abs(page.rect.width - 595) > 2 or abs(page.rect.height - 842) > 2):
            raise ValueError(f"Expected A4 in {name}")
        pixels = page.get_pixmap(dpi=150, colorspace=pymupdf.csGRAY)
        image = Image.frombytes("L", (pixels.width, pixels.height), pixels.samples)
        verify(image, name, long_url if name == "long-brand.pdf" else destination)
        if name == "15-no-background.pdf":
            image.save(root / "15-no-background.png")
