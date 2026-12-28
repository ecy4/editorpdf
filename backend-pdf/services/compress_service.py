"""Servicio local de compresión y optimización de PDFs con PyMuPDF."""

from __future__ import annotations

import base64
import io
from typing import Any

import fitz  # PyMuPDF
from PIL import Image

QUALITY_PRESETS = {
    "low": {"jpeg_quality": 45, "max_dimension": 1200, "label": "Máxima compresión"},
    "medium": {"jpeg_quality": 70, "max_dimension": 1800, "label": "Equilibrada"},
    "high": {"jpeg_quality": 88, "max_dimension": 2600, "label": "Alta calidad"},
}


def compress_pdf_local(
    pdf_bytes: bytes,
    filename: str = "documento.pdf",
    quality: str = "medium",
) -> dict[str, Any]:
    """
    Optimiza y comprime un PDF localmente recomprimiendo imágenes embebidas
    y aplicando limpieza/deflación de flujos PDF con PyMuPDF.
    """
    preset_key = quality if quality in QUALITY_PRESETS else "medium"
    preset = QUALITY_PRESETS[preset_key]
    jpeg_quality = preset["jpeg_quality"]
    max_dim = preset["max_dimension"]

    original_size = len(pdf_bytes)
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    processed_xrefs: set[int] = set()

    try:
        for page in doc:
            for img_info in page.get_images(full=True):
                xref = img_info[0]
                if xref in processed_xrefs:
                    continue
                processed_xrefs.add(xref)

                try:
                    base_img = doc.extract_image(xref)
                    raw_img_bytes = base_img.get("image")
                    if not raw_img_bytes:
                        continue

                    pil_img = Image.open(io.BytesIO(raw_img_bytes))
                    if pil_img.mode in ("RGBA", "LA", "P"):
                        # Mantener transparencia si tiene canal alfa útil; de lo contrario RGB
                        if pil_img.mode == "P":
                            pil_img = pil_img.convert("RGB")
                        else:
                            bg = Image.new("RGB", pil_img.size, (255, 255, 255))
                            bg.paste(pil_img, mask=pil_img.split()[-1])
                            pil_img = bg
                    elif pil_img.mode != "RGB":
                        pil_img = pil_img.convert("RGB")

                    if max(pil_img.size) > max_dim:
                        pil_img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

                    out_buf = io.BytesIO()
                    pil_img.save(out_buf, format="JPEG", quality=jpeg_quality, optimize=True)
                    new_bytes = out_buf.getvalue()

                    if len(new_bytes) < len(raw_img_bytes):
                        doc.update_stream(xref, new_bytes)
                        doc.xref_set_key(xref, "Filter", "/DCTDecode")
                        doc.xref_set_key(xref, "ColorSpace", "/DeviceRGB")
                        doc.xref_set_key(xref, "BitsPerComponent", "8")
                        doc.xref_set_key(xref, "Width", str(pil_img.width))
                        doc.xref_set_key(xref, "Height", str(pil_img.height))
                except Exception:
                    # Si una imagen especial no se puede recomprimir, se conserva intacta
                    continue

        compressed_bytes = doc.tobytes(garbage=4, deflate=True, clean=True)
    finally:
        doc.close()

    # Si el resultado comprimido creciera por estructura mínima, conservar el original
    if len(compressed_bytes) > original_size:
        compressed_bytes = pdf_bytes

    compressed_size = len(compressed_bytes)
    reduction_percent = (
        round((1 - (compressed_size / original_size)) * 100, 1) if original_size > 0 else 0.0
    )

    base_name = filename.rsplit(".", 1)[0] if "." in filename else filename
    return {
        "filename": f"{base_name}-comprimido.pdf",
        "quality": preset_key,
        "original_size": original_size,
        "compressed_size": compressed_size,
        "reduction_percent": reduction_percent,
        "pdf_base64": base64.b64encode(compressed_bytes).decode("ascii"),
    }
