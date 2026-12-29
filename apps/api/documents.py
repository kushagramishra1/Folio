from io import BytesIO
import os, zipfile, re
from pathlib import Path
from PIL import Image
from scoring import ats
from background import timeline


def validate(filename, data):
    if not data or len(data) > int(os.getenv("MAX_UPLOAD_SIZE_MB", "8")) * 1048576:
        raise ValueError("Empty or oversized document")
    ext = Path(filename).suffix.lower()
    if ext == ".txt":
        if b"\0" not in data:
            data.decode("utf-8-sig")
            return ext
    if ext == ".pdf" and data.startswith(b"%PDF-"):
        return ext
    if ext == ".docx" and data.startswith(b"PK"):
        with zipfile.ZipFile(BytesIO(data)) as z:
            if (
                len(z.filelist) < 700
                and sum(i.file_size for i in z.filelist) < 35000000
                and "word/document.xml" in z.namelist()
            ):
                return ext
    if ext in (".png", ".jpg", ".jpeg"):
        with Image.open(BytesIO(data)) as im:
            if (
                im.format == ("PNG" if ext == ".png" else "JPEG")
                and im.width * im.height <= 16000000
            ):
                im.verify()
                return ext
    raise ValueError("Unsupported or mismatched document type")


def parse(filename, data):
    ext = validate(filename, data)
    flags = []
    pages = []

    def ocr(img):
        if os.getenv("OCR_ENABLED", "false").lower() != "true":
            flags.append("OCR disabled")
            return ""
        import pytesseract

        pytesseract.pytesseract.tesseract_cmd = os.getenv("TESSERACT_PATH") or "tesseract"
        try:
            return pytesseract.image_to_string(img, timeout=20)
        except (RuntimeError, OSError):
            flags.append("OCR unavailable")
            return ""

    if ext == ".pdf":
        import pdfplumber

        with pdfplumber.open(BytesIO(data)) as pdf:
            if len(pdf.pages) > 30:
                raise ValueError("Page limit exceeded")
            for p in pdf.pages:
                txt = p.extract_text() or ""
                if len(txt.strip()) < 30:
                    flags.append("Sparse PDF page")
                    if p.width * p.height < 3000000:
                        txt = ocr(p.to_image(resolution=150).original) or txt
                pages.append(txt)
    elif ext == ".docx":
        from docx import Document

        doc = Document(BytesIO(data))
        pages = [
            "\n".join(
                [p.text for p in doc.paragraphs]
                + [" | ".join(c.text for c in r.cells) for t in doc.tables for r in t.rows]
            )
        ]
        if doc.tables:
            flags.append("Table order needs review")
    elif ext == ".txt":
        pages = [data.decode("utf-8-sig")]
    else:
        flags.append("Image original")
        pages = [ocr(Image.open(BytesIO(data)))]
    text = "\n\f\n".join(pages)
    if (
        len(text) > 100000
        or len(text.splitlines()) > 5000
        or any(len(line) > 4000 for line in text.splitlines())
    ):
        raise ValueError("Text limit exceeded")
    return dict(
        text=text,
        ats=ats(text, True, flags),
        pages=len(pages),
        parser=1,
        name_hint=next(
            (line.strip()[:120] for line in text.splitlines() if line.strip() and "@" not in line),
            "",
        ),
        phones=re.findall(r"(?<!\w)\+?\d[\d ()-]{8,}\d(?!\w)", text)[:5],
        background=timeline(text),
        emails=re.findall(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}", text.lower()),
    )
