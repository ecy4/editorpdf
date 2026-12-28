"""Servicio local de OCR usando PyMuPDF + Tesseract OCR."""

from __future__ import annotations

import base64
import io
import shutil
from typing import Any

import fitz  # PyMuPDF
from PIL import Image

try:
    import pytesseract
except ImportError:  # pragma: no cover
    pytesseract = None


def check_tesseract_available() -> tuple[bool, str | None]:
    """Verifica si el binario de Tesseract OCR está disponible en el sistema."""
    if pytesseract is None:
        return False, None
    exe = shutil.which("tesseract")
    if not exe:
        return False, None
    try:
        version = str(pytesseract.get_tesseract_version())
        return True, version
    except Exception:
        return False, None


def _ensure_pdf_bytes(file_bytes: bytes, filename: str) -> bytes:
    """Convierte una imagen (PNG/JPG/TIFF/WEBP) a PDF de 1 página si no es PDF."""
    lower = (filename or "").lower()
    if lower.endswith(".pdf") or file_bytes[:4] == b"%PDF":
        return file_bytes

    img = Image.open(io.BytesIO(file_bytes))
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="PDF")
    return buf.getvalue()


def run_local_ocr(
    file_bytes: bytes,
    filename: str = "documento.pdf",
    lang: str = "spa+eng",
    dpi: int = 200,
) -> dict[str, Any]:
    """
    Ejecuta OCR local página por página y devuelve:
    - PDF resultante con capa de texto buscable (en base64)
    - Texto reconocido por página
    """
    available, _ = check_tesseract_available()
    if not available or pytesseract is None:
        raise RuntimeError(
            "Tesseract OCR no está instalado o no se encuentra en el PATH del sistema. "
            "Instala Tesseract OCR (ver backend-pdf/README_BACKEND.md) y reinicia el servicio."
        )

    pdf_bytes = _ensure_pdf_bytes(file_bytes, filename)
    src_doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    out_doc = fitz.open()
    pages_summary: list[dict[str, Any]] = []

    zoom = max(1.0, min(3.5, dpi / 72.0))
    matrix = fitz.Matrix(zoom, zoom)

    try:
        for idx in range(len(src_doc)):
            page = src_doc[idx]
            pix = page.get_pixmap(matrix=matrix, alpha=False)
            pil_img = Image.open(io.BytesIO(pix.tobytes("png")))

            # Extraer texto plano para vista previa
            extracted_text = pytesseract.image_to_string(pil_img, lang=lang).strip()
            pages_summary.append(
                {
                    "page": idx + 1,
                    "text": extracted_text,
                    "char_count": len(extracted_text),
                }
            )

            # Generar página PDF con capa de texto invisible buscable
            ocr_page_pdf_bytes = pytesseract.image_to_pdf_or_hocr(
                pil_img, lang=lang, extension="pdf"
            )
            ocr_page_doc = fitz.open(stream=ocr_page_pdf_bytes, filetype="pdf")
            try:
                out_doc.insert_pdf(ocr_page_doc)
            finally:
                ocr_page_doc.close()

        result_bytes = out_doc.tobytes(garbage=3, deflate=True)
    finally:
        src_doc.close()
        out_doc.close()

    base_name = filename.rsplit(".", 1)[0] if "." in filename else filename
    return {
        "filename": f"{base_name}-ocr.pdf",
        "page_count": len(pages_summary),
        "language": lang,
        "pages": pages_summary,
        "pdf_base64": base64.b64encode(result_bytes).decode("ascii"),
    }
