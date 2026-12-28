"""Servicio local de inspección estructural de PDFs con PyMuPDF."""

from __future__ import annotations

from typing import Any

import fitz  # PyMuPDF


def inspect_pdf_local(pdf_bytes: bytes, filename: str = "documento.pdf") -> dict[str, Any]:
    """
    Analiza cada página del PDF y devuelve un resumen detallado de texto,
    fuentes tipográficas, imágenes embebidas y trazos/elementos gráficos vectoriales.
    """
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    unique_fonts: set[str] = set()
    total_words = 0
    total_images = 0
    total_drawings = 0
    pages_report: list[dict[str, Any]] = []

    try:
        meta = doc.metadata or {}
        for idx, page in enumerate(doc):
            text = page.get_text("text").strip()
            words = text.split()
            word_count = len(words)
            total_words += word_count

            fonts_raw = page.get_fonts(full=True)
            page_fonts = sorted({f[3] for f in fonts_raw if len(f) > 3 and f[3]})
            unique_fonts.update(page_fonts)

            images = page.get_images(full=True)
            img_count = len(images)
            total_images += img_count

            drawings = page.get_drawings()
            drawing_count = len(drawings)
            total_drawings += drawing_count

            rect = page.rect
            snippet = text[:160].replace("\n", " ") + ("..." if len(text) > 160 else "")

            pages_report.append(
                {
                    "page": idx + 1,
                    "width_pt": round(rect.width, 1),
                    "height_pt": round(rect.height, 1),
                    "rotation": page.rotation,
                    "word_count": word_count,
                    "char_count": len(text),
                    "font_count": len(page_fonts),
                    "fonts": page_fonts,
                    "image_count": img_count,
                    "drawing_count": drawing_count,
                    "text_snippet": snippet,
                }
            )

        return {
            "filename": filename,
            "file_size": len(pdf_bytes),
            "page_count": len(pages_report),
            "metadata": {
                "title": meta.get("title") or "",
                "author": meta.get("author") or "",
                "subject": meta.get("subject") or "",
                "creator": meta.get("creator") or "",
                "producer": meta.get("producer") or "",
            },
            "total_words": total_words,
            "total_images": total_images,
            "total_drawings": total_drawings,
            "unique_fonts": sorted(unique_fonts),
            "pages": pages_report,
        }
    finally:
        doc.close()
