"""
Servicio de conversión universal 100% local para FolioPDF Studio.

Soporta:
- A PDF: Excel (.xlsx, .csv), Word (.docx), PowerPoint (.pptx), Imágenes
  (.png, .jpg, .jpeg, .webp, .bmp, .tiff), Texto/Markdown/HTML (.txt, .md, .html)
  y formatos heredados (.xls, .doc, .ppt) si LibreOffice está instalado localmente.
- Desde PDF: Word (.docx), Excel (.xlsx), Imágenes (.png / .jpg o .zip multipágina),
  Texto plano (.txt) y Markdown (.md).
"""

from __future__ import annotations

import base64
import csv
import html
import io
import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from typing import Any

import fitz  # PyMuPDF
from PIL import Image


def _find_libreoffice() -> str | None:
    """Detecta LibreOffice (soffice) si existe en el equipo para formatos heredados."""
    for cmd in ("soffice", "libreoffice"):
        found = shutil.which(cmd)
        if found:
            return found
    for candidate in (
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
    ):
        if os.path.isfile(candidate):
            return candidate
    return None


def get_converter_capabilities() -> dict[str, bool]:
    """Informa qué librerías de conversión local están disponibles."""
    def _has(mod: str) -> bool:
        try:
            __import__(mod)
            return True
        except Exception:
            return False

    return {
        "excel": _has("openpyxl"),
        "word": _has("docx"),
        "powerpoint": _has("pptx"),
        "images": True,
        "libreoffice": _find_libreoffice() is not None,
    }


def _render_html_to_pdf_bytes(
    html_body: str,
    *,
    css: str = "",
    landscape: bool = False,
    margin: float = 32.0,
) -> bytes:
    """Renderiza HTML + CSS limpio a PDF vectorial multipágina usando PyMuPDF Story."""
    page_w, page_h = (842.0, 595.0) if landscape else (595.0, 842.0)  # A4
    mediabox = fitz.Rect(0, 0, page_w, page_h)
    content_rect = fitz.Rect(margin, margin, page_w - margin, page_h - margin)

    full_html = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body {{
    font-family: Helvetica, Arial, sans-serif;
    font-size: 9.5pt;
    color: #111827;
    line-height: 1.4;
    margin: 0;
  }}
  h1 {{ font-size: 16pt; margin: 0 0 8pt 0; color: #0f172a; }}
  h2 {{ font-size: 13pt; margin: 12pt 0 6pt 0; color: #1e293b; }}
  h3 {{ font-size: 11pt; margin: 10pt 0 4pt 0; color: #334155; }}
  p {{ margin: 0 0 6pt 0; }}
  table {{
    border-collapse: collapse;
    width: 100%;
    margin-bottom: 12pt;
    font-size: 8.5pt;
  }}
  th, td {{
    border: 0.6pt solid #cbd5e1;
    padding: 4pt 5pt;
    vertical-align: top;
    word-wrap: break-word;
  }}
  th {{
    background-color: #f1f5f9;
    font-weight: bold;
    color: #0f172a;
  }}
  .sheet-title {{
    font-size: 12pt;
    font-weight: bold;
    color: #1e3a8a;
    margin: 4pt 0 6pt 0;
    padding-bottom: 3pt;
    border-bottom: 1pt solid #cbd5e1;
  }}
  .page-break {{ page-break-before: always; }}
  pre {{
    font-family: Courier, monospace;
    font-size: 8.5pt;
    white-space: pre-wrap;
    background: #f8fafc;
    border: 0.5pt solid #e2e8f0;
    padding: 8pt;
  }}
  {css}
</style>
</head>
<body>
{html_body}
</body>
</html>"""

    buf = io.BytesIO()
    story = fitz.Story(html=full_html)
    writer = fitz.DocumentWriter(buf)
    more = True
    page_guard = 0
    while more and page_guard < 120:
        dev = writer.begin_page(mediabox)
        more, _ = story.place(content_rect)
        story.draw(dev)
        writer.end_page()
        page_guard += 1
    writer.close()
    return buf.getvalue()


def _convert_with_libreoffice(file_bytes: bytes, filename: str) -> bytes:
    """Convierte archivos Office heredados (.xls/.doc/.ppt) si LibreOffice está disponible."""
    soffice = _find_libreoffice()
    if not soffice:
        ext = Path(filename).suffix.lower()
        raise RuntimeError(
            f"El formato heredado '{ext}' requiere LibreOffice instalado localmente o guardarlo como "
            f".xlsx / .docx / .pptx para conversión directa sin dependencias externas."
        )

    with tempfile.TemporaryDirectory() as tmpdir:
        in_path = Path(tmpdir) / Path(filename).name
        in_path.write_bytes(file_bytes)
        cmd = [
            soffice,
            "--headless",
            "--convert-to",
            "pdf",
            "--outdir",
            tmpdir,
            str(in_path),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
        if proc.returncode != 0:
            raise RuntimeError(f"LibreOffice no pudo convertir el archivo: {proc.stderr or proc.stdout}")
        pdf_path = in_path.with_suffix(".pdf")
        if not pdf_path.exists():
            raise RuntimeError("LibreOffice finalizó pero no generó el archivo PDF.")
        return pdf_path.read_bytes()


def _openpyxl_color_to_hex(color_obj: Any) -> str | None:
    """Extrae un color RGB hex válido de un objeto Color de openpyxl."""
    if not color_obj:
        return None
    rgb = getattr(color_obj, "rgb", None)
    if isinstance(rgb, str) and len(rgb) >= 6:
        clean = rgb[-6:]
        if all(c in "0123456789abcdefABCDEF" for c in clean):
            return f"#{clean.lower()}"
    return None


def _extract_xlsx_merged_ranges(file_bytes: bytes) -> list[list[tuple[int, int, int, int]]]:
    """
    Lee rápidamente los rangos <mergeCell ref="..."/> por hoja directamente del ZIP
    del archivo .xlsx sin cargar el árbol DOM completo de openpyxl en memoria.
    """
    from openpyxl.utils.cell import range_boundaries

    sheets_merges: list[list[tuple[int, int, int, int]]] = []
    try:
        with zipfile.ZipFile(io.BytesIO(file_bytes), "r") as zf:
            sheet_files = sorted(
                (n for n in zf.namelist() if re.match(r"^xl/worksheets/sheet\d+\.xml$", n)),
                key=lambda n: int(re.search(r"sheet(\d+)\.xml$", n).group(1)),
            )
            for sfile in sheet_files:
                merges: list[tuple[int, int, int, int]] = []
                # Buscar solo los tags <mergeCell ref="A1:C3"/> en el XML crudo
                raw_xml = zf.read(sfile)
                for m in re.findall(rb'mergeCell[^>]+ref="([A-Z]+\d+:[A-Z]+\d+)"', raw_xml):
                    try:
                        min_c, min_r, max_c, max_r = range_boundaries(m.decode("ascii"))
                        merges.append((min_r, min_c, max_r, max_c))
                    except Exception:
                        pass
                sheets_merges.append(merges)
    except Exception:
        pass
    return sheets_merges


def _xlsx_to_pdf(file_bytes: bytes, orientation: str = "auto") -> bytes:
    """
    Convierte un libro Excel (.xlsx) a PDF vectorial usando modo streaming (read_only=True)
    para evitar bloqueos y alto uso de RAM en plantillas con miles de filas vacías formateadas.
    """
    import openpyxl

    merges_by_sheet = _extract_xlsx_merged_ranges(file_bytes)
    wb = openpyxl.load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    sections: list[str] = []
    max_cols_seen = 0

    try:
        for idx, sheet_name in enumerate(wb.sheetnames):
            ws = wb[sheet_name]
            # Leer en streaming con tope seguro de filas/columnas para respuesta instantánea
            raw_rows: list[list[Any]] = []
            max_r = 0
            max_c = 0
            for r_idx, row in enumerate(
                ws.iter_rows(min_row=1, max_row=400, max_col=35, values_only=False),
                start=1,
            ):
                row_list = list(row)
                raw_rows.append(row_list)
                for c_idx, cell in enumerate(row_list, start=1):
                    val = getattr(cell, "value", None)
                    if val is not None and str(val).strip() != "":
                        if r_idx > max_r:
                            max_r = r_idx
                        if c_idx > max_c:
                            max_c = c_idx

            if max_r == 0 or max_c == 0:
                continue

            max_cols_seen = max(max_cols_seen, max_c)

            # Mapear celdas combinadas (merged cells) dentro del rango útil
            merge_map: dict[tuple[int, int], tuple[int, int]] = {}
            skip_cells: set[tuple[int, int]] = set()
            sheet_merges = merges_by_sheet[idx] if idx < len(merges_by_sheet) else []
            for min_r, min_c, m_max_r, m_max_c in sheet_merges:
                if min_r > max_r or min_c > max_c:
                    continue
                end_r = min(m_max_r, max_r)
                end_c = min(m_max_c, max_c)
                merge_map[(min_r, min_c)] = (end_r - min_r + 1, end_c - min_c + 1)
                for mr in range(min_r, end_r + 1):
                    for mc in range(min_c, end_c + 1):
                        if (mr, mc) != (min_r, min_c):
                            skip_cells.add((mr, mc))

            rows_html: list[str] = []
            for r in range(1, max_r + 1):
                row_cells = raw_rows[r - 1] if (r - 1) < len(raw_rows) else []
                tds: list[str] = []
                for c in range(1, max_c + 1):
                    if (r, c) in skip_cells:
                        continue
                    cell = row_cells[c - 1] if (c - 1) < len(row_cells) else None
                    raw = getattr(cell, "value", None) if cell is not None else None
                    text = "" if raw is None else str(raw)
                    if isinstance(raw, float) and raw.is_integer():
                        text = str(int(raw))

                    styles: list[str] = []
                    if cell is not None:
                        c_font = getattr(cell, "font", None)
                        if c_font:
                            if getattr(c_font, "bold", False):
                                styles.append("font-weight:bold")
                            if getattr(c_font, "italic", False):
                                styles.append("font-style:italic")
                            f_hex = _openpyxl_color_to_hex(getattr(c_font, "color", None))
                            if f_hex and f_hex != "#000000":
                                styles.append(f"color:{f_hex}")
                        c_fill = getattr(cell, "fill", None)
                        if c_fill and getattr(c_fill, "fill_type", None) == "solid":
                            bg_hex = _openpyxl_color_to_hex(getattr(c_fill, "start_color", None))
                            if bg_hex and bg_hex not in ("#000000", "#ffffff"):
                                styles.append(f"background-color:{bg_hex}")
                        c_align = getattr(cell, "alignment", None)
                        align_h = getattr(c_align, "horizontal", None) if c_align else None
                        if align_h in ("center", "right", "left"):
                            styles.append(f"text-align:{align_h}")
                        elif isinstance(raw, (int, float)):
                            styles.append("text-align:right")

                    attrs: list[str] = []
                    if (r, c) in merge_map:
                        rs, cs = merge_map[(r, c)]
                        if rs > 1:
                            attrs.append(f'rowspan="{rs}"')
                        if cs > 1:
                            attrs.append(f'colspan="{cs}"')
                    if styles:
                        attrs.append(f'style="{";".join(styles)}"')

                    tag = "th" if r == 1 and not styles else "td"
                    attr_str = (" " + " ".join(attrs)) if attrs else ""
                    tds.append(f"<{tag}{attr_str}>{html.escape(text)}</{tag}>")

                rows_html.append(f"<tr>{''.join(tds)}</tr>")

            break_cls = ' class="page-break"' if idx > 0 and sections else ""
            sections.append(
                f'<div{break_cls}><div class="sheet-title">{html.escape(sheet_name)}</div>'
                f'<table>{"".join(rows_html)}</table></div>'
            )
    finally:
        wb.close()

    if not sections:
        sections.append("<p>El archivo Excel no contiene celdas con datos.</p>")

    use_landscape = (
        orientation == "landscape"
        or (orientation == "auto" and max_cols_seen >= 6)
    )
    font_css = "table { font-size: 7.5pt; }" if max_cols_seen >= 9 else ""
    return _render_html_to_pdf_bytes(
        "\n".join(sections),
        css=font_css,
        landscape=use_landscape,
        margin=24.0,
    )


def _csv_to_pdf(file_bytes: bytes, orientation: str = "auto") -> bytes:
    """Convierte un archivo CSV a PDF vectorial con tabla estilizada."""
    text = file_bytes.decode("utf-8-sig", errors="replace")
    sample = text[:2048]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except Exception:
        dialect = csv.excel

    reader = csv.reader(io.StringIO(text), dialect)
    rows = [row for row in reader if any(cell.strip() for cell in row)]
    if not rows:
        return _render_html_to_pdf_bytes("<p>Archivo CSV vacío.</p>")

    max_cols = max(len(r) for r in rows)
    rows_html: list[str] = []
    for idx, row in enumerate(rows):
        padded = row + [""] * (max_cols - len(row))
        tag = "th" if idx == 0 else "td"
        bg = ' style="background-color:#f8fafc"' if idx > 0 and idx % 2 == 0 else ""
        cells = "".join(f"<{tag}{bg}>{html.escape(cell)}</{tag}>" for cell in padded)
        rows_html.append(f"<tr>{cells}</tr>")

    use_landscape = orientation == "landscape" or (orientation == "auto" and max_cols >= 6)
    return _render_html_to_pdf_bytes(
        f"<table>{''.join(rows_html)}</table>",
        landscape=use_landscape,
        margin=24.0,
    )


def _docx_to_pdf(file_bytes: bytes, orientation: str = "auto") -> bytes:
    """Convierte un documento Word (.docx) a PDF vectorial preservando párrafos, títulos y tablas."""
    import docx

    document = docx.Document(io.BytesIO(file_bytes))
    parts: list[str] = []

    # Recorrer en orden real del cuerpo XML (párrafos y tablas intercalados)
    from docx.oxml.table import CT_Tbl
    from docx.oxml.text.paragraph import CT_P
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    for child in document.element.body.iterchildren():
        if isinstance(child, CT_P):
            p = Paragraph(child, document)
            style_name = (p.style.name if p.style else "").lower()

            runs_html: list[str] = []
            for run in p.runs:
                txt = run.text
                if not txt:
                    continue
                escaped = html.escape(txt).replace("\n", "<br/>")
                r_styles: list[str] = []
                if run.bold:
                    r_styles.append("font-weight:bold")
                if run.italic:
                    r_styles.append("font-style:italic")
                if run.underline:
                    r_styles.append("text-decoration:underline")
                if run.font and run.font.color and run.font.color.rgb:
                    r_styles.append(f"color:#{str(run.font.color.rgb)}")
                if r_styles:
                    runs_html.append(f'<span style="{";".join(r_styles)}">{escaped}</span>')
                else:
                    runs_html.append(escaped)

            inner = "".join(runs_html).strip()
            if not inner:
                parts.append('<p style="height:6pt;"></p>')
                continue

            align_css = ""
            if p.alignment is not None:
                a_name = str(p.alignment).lower()
                if "center" in a_name:
                    align_css = ' style="text-align:center"'
                elif "right" in a_name:
                    align_css = ' style="text-align:right"'
                elif "justify" in a_name:
                    align_css = ' style="text-align:justify"'

            if "heading 1" in style_name or "título 1" in style_name or "title" in style_name:
                parts.append(f"<h1{align_css}>{inner}</h1>")
            elif "heading 2" in style_name or "título 2" in style_name:
                parts.append(f"<h2{align_css}>{inner}</h2>")
            elif "heading 3" in style_name or "título 3" in style_name:
                parts.append(f"<h3{align_css}>{inner}</h3>")
            elif "list" in style_name or "lista" in style_name:
                parts.append(f'<p style="margin-left:14pt;">• {inner}</p>')
            else:
                parts.append(f"<p{align_css}>{inner}</p>")

        elif isinstance(child, CT_Tbl):
            tbl = Table(child, document)
            rows_html: list[str] = []
            for r_idx, row in enumerate(tbl.rows):
                tag = "th" if r_idx == 0 else "td"
                cells = "".join(
                    f"<{tag}>{html.escape(cell.text.strip()).replace(chr(10), '<br/>')}</{tag}>"
                    for cell in row.cells
                )
                rows_html.append(f"<tr>{cells}</tr>")
            parts.append(f"<table>{''.join(rows_html)}</table>")

    if not parts:
        parts.append("<p>Documento Word vacío.</p>")

    return _render_html_to_pdf_bytes(
        "\n".join(parts),
        landscape=(orientation == "landscape"),
        margin=40.0,
    )


def _pptx_to_pdf(file_bytes: bytes) -> bytes:
    """Convierte una presentación PowerPoint (.pptx) a PDF (una página por diapositiva)."""
    from pptx import Presentation

    prs = Presentation(io.BytesIO(file_bytes))
    slide_w_pt = float(prs.slide_width.pt) if prs.slide_width else 720.0
    slide_h_pt = float(prs.slide_height.pt) if prs.slide_height else 405.0

    doc = fitz.open()
    try:
        for slide in prs.slides:
            page = doc.new_page(width=slide_w_pt, height=slide_h_pt)
            for shape in slide.shapes:
                left = float(shape.left.pt) if shape.left is not None else 20.0
                top = float(shape.top.pt) if shape.top is not None else 20.0
                width = float(shape.width.pt) if shape.width is not None else 200.0
                height = float(shape.height.pt) if shape.height is not None else 40.0
                rect = fitz.Rect(left, top, left + max(10.0, width), top + max(10.0, height))

                # Imagen embebida
                if shape.shape_type == 13 and hasattr(shape, "image"):
                    try:
                        page.insert_image(rect, stream=shape.image.blob, keep_proportion=True)
                    except Exception:
                        pass
                    continue

                # Tabla
                if shape.has_table:
                    tbl = shape.table
                    r_count = max(1, len(tbl.rows))
                    c_count = max(1, len(tbl.columns))
                    cell_h = rect.height / r_count
                    cell_w = rect.width / c_count
                    for r_i, row in enumerate(tbl.rows):
                        for c_i, cell in enumerate(row.cells):
                            cr = fitz.Rect(
                                rect.x0 + c_i * cell_w,
                                rect.y0 + r_i * cell_h,
                                rect.x0 + (c_i + 1) * cell_w,
                                rect.y0 + (r_i + 1) * cell_h,
                            )
                            page.draw_rect(cr, color=(0.75, 0.78, 0.82), width=0.6)
                            if cell.text.strip():
                                page.insert_textbox(
                                    fitz.Rect(cr.x0 + 3, cr.y0 + 2, cr.x1 - 3, cr.y1 - 2),
                                    cell.text.strip(),
                                    fontsize=9,
                                    fontname="hebo" if r_i == 0 else "helv",
                                    color=(0.07, 0.09, 0.15),
                                )
                    continue

                # Texto
                if shape.has_text_frame:
                    text = shape.text_frame.text.strip()
                    if not text:
                        continue
                    is_title = shape == slide.shapes.title
                    fs = 20.0 if is_title else 12.0
                    fontname = "hebo" if is_title else "helv"
                    while fs >= 7.0:
                        rc = page.insert_textbox(
                            rect,
                            text,
                            fontsize=fs,
                            fontname=fontname,
                            color=(0.07, 0.09, 0.15),
                        )
                        if rc >= 0:
                            break
                        fs -= 1.0

        if len(doc) == 0:
            doc.new_page(width=slide_w_pt, height=slide_h_pt)
        return doc.tobytes(garbage=3, deflate=True)
    finally:
        doc.close()


def _image_to_pdf(file_bytes: bytes) -> bytes:
    """Convierte una imagen (PNG/JPG/WEBP/BMP/TIFF) a un PDF sin pérdida de proporción."""
    img = Image.open(io.BytesIO(file_bytes))
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")
    png_bytes = img_buf.getvalue()

    w_px, h_px = img.size
    # Escalar cómodamente a 72 DPI equivalentes manteniendo límite A4 razonable
    scale = min(595.0 / max(1, w_px), 842.0 / max(1, h_px), 1.0)
    page_w = max(72.0, w_px * scale)
    page_h = max(72.0, h_px * scale)

    doc = fitz.open()
    try:
        page = doc.new_page(width=page_w, height=page_h)
        page.insert_image(fitz.Rect(0, 0, page_w, page_h), stream=png_bytes)
        return doc.tobytes(garbage=3, deflate=True)
    finally:
        doc.close()


def _text_or_html_to_pdf(file_bytes: bytes, ext: str, orientation: str = "auto") -> bytes:
    """Convierte .txt, .md o .html/.htm a PDF limpio."""
    raw = file_bytes.decode("utf-8-sig", errors="replace")
    if ext in (".html", ".htm"):
        return _render_html_to_pdf_bytes(raw, landscape=(orientation == "landscape"))
    if ext == ".md":
        lines = raw.splitlines()
        html_lines: list[str] = []
        for ln in lines:
            stripped = ln.strip()
            if stripped.startswith("### "):
                html_lines.append(f"<h3>{html.escape(stripped[4:])}</h3>")
            elif stripped.startswith("## "):
                html_lines.append(f"<h2>{html.escape(stripped[3:])}</h2>")
            elif stripped.startswith("# "):
                html_lines.append(f"<h1>{html.escape(stripped[2:])}</h1>")
            elif stripped.startswith("- ") or stripped.startswith("* "):
                html_lines.append(f'<p style="margin-left:14pt;">• {html.escape(stripped[2:])}</p>')
            elif stripped == "":
                html_lines.append('<p style="height:6pt;"></p>')
            else:
                html_lines.append(f"<p>{html.escape(ln)}</p>")
        return _render_html_to_pdf_bytes(
            "\n".join(html_lines),
            landscape=(orientation == "landscape"),
        )
    return _render_html_to_pdf_bytes(
        f"<pre>{html.escape(raw)}</pre>",
        landscape=(orientation == "landscape"),
    )


def convert_file_to_pdf(
    file_bytes: bytes,
    filename: str,
    orientation: str = "auto",
) -> dict[str, Any]:
    """Convierte Excel, Word, PowerPoint, CSV, Imágenes o Texto/HTML a PDF local."""
    ext = Path(filename).suffix.lower()
    engine = "python-local"

    if ext == ".pdf":
        pdf_bytes = file_bytes
    elif ext == ".xlsx":
        pdf_bytes = _xlsx_to_pdf(file_bytes, orientation=orientation)
    elif ext == ".csv":
        pdf_bytes = _csv_to_pdf(file_bytes, orientation=orientation)
    elif ext == ".docx":
        pdf_bytes = _docx_to_pdf(file_bytes, orientation=orientation)
    elif ext == ".pptx":
        pdf_bytes = _pptx_to_pdf(file_bytes)
    elif ext in (".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"):
        pdf_bytes = _image_to_pdf(file_bytes)
    elif ext in (".txt", ".md", ".html", ".htm"):
        pdf_bytes = _text_or_html_to_pdf(file_bytes, ext=ext, orientation=orientation)
    elif ext in (".xls", ".doc", ".ppt", ".ods", ".odt", ".odp"):
        pdf_bytes = _convert_with_libreoffice(file_bytes, filename)
        engine = "libreoffice-local"
    else:
        raise ValueError(
            f"Formato '{ext or 'desconocido'}' no soportado. Usa Excel (.xlsx, .csv), "
            f"Word (.docx), PowerPoint (.pptx), imágenes (PNG/JPG/WEBP) o TXT/MD/HTML."
        )

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        page_count = len(doc)
    finally:
        doc.close()

    base_name = Path(filename).stem or "documento"
    return {
        "filename": f"{base_name}.pdf",
        "source_format": ext.lstrip(".") or "archivo",
        "page_count": page_count,
        "engine": engine,
        "pdf_base64": base64.b64encode(pdf_bytes).decode("ascii"),
    }


def _pdf_to_xlsx(pdf_bytes: bytes) -> tuple[bytes, int, str]:
    """Extrae tablas (y filas tabulares de respaldo) de un PDF hacia Excel (.xlsx)."""
    import openpyxl
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

    wb = openpyxl.Workbook()
    # Eliminar hoja vacía inicial solo si creamos hojas reales
    default_ws = wb.active
    created_sheets = 0

    header_fill = PatternFill(start_color="E2E8F0", end_color="E2E8F0", fill_type="solid")
    header_font = Font(bold=True, color="0F172A")
    thin_side = Side(border_style="thin", color="CBD5E1")
    thin_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        page_count = len(doc)
        for p_idx, page in enumerate(doc):
            extracted_tables: list[list[list[str]]] = []
            try:
                finder = page.find_tables()
                for tbl in getattr(finder, "tables", []) or []:
                    rows = tbl.extract() or []
                    cleaned = [
                        [(cell or "").strip() for cell in row]
                        for row in rows
                        if any((cell or "").strip() for cell in row)
                    ]
                    if cleaned:
                        extracted_tables.append(cleaned)
            except Exception:
                pass

            # Respaldo por filas/columnas si la página no tiene bordes vectoriales explícitos
            if not extracted_tables:
                lines_by_y: list[tuple[float, list[tuple[float, str]]]] = []
                text_dict = page.get_text("dict")
                for block in text_dict.get("blocks", []):
                    if block.get("type") != 0:
                        continue
                    for line in block.get("lines", []):
                        spans = [s for s in line.get("spans", []) if s.get("text", "").strip()]
                        if not spans:
                            continue
                        y_mid = (line["bbox"][1] + line["bbox"][3]) / 2.0
                        placed = False
                        for row_y, items in lines_by_y:
                            if abs(row_y - y_mid) <= 4.5:
                                for s in spans:
                                    items.append((float(s["bbox"][0]), s["text"].strip()))
                                placed = True
                                break
                        if not placed:
                            lines_by_y.append(
                                (y_mid, [(float(s["bbox"][0]), s["text"].strip()) for s in spans])
                            )

                lines_by_y.sort(key=lambda r: r[0])
                fallback_rows: list[list[str]] = []
                for _, items in lines_by_y:
                    items.sort(key=lambda it: it[0])
                    fallback_rows.append([txt for _, txt in items])
                if fallback_rows:
                    extracted_tables.append(fallback_rows)

            for t_idx, rows in enumerate(extracted_tables):
                title = (
                    f"Pag_{p_idx + 1}"
                    if len(extracted_tables) == 1
                    else f"Pag_{p_idx + 1}_T{t_idx + 1}"
                )[:31]
                ws = default_ws if created_sheets == 0 else wb.create_sheet(title=title)
                ws.title = title
                created_sheets += 1

                col_widths: dict[int, int] = {}
                for r_i, row in enumerate(rows, start=1):
                    for c_i, val in enumerate(row, start=1):
                        # Intentar convertir números limpios para que Excel los reconozca como numéricos
                        cell_val: Any = val
                        clean_num = val.replace(",", "")
                        if val and not val.startswith("0") or val == "0":
                            try:
                                if "." in clean_num:
                                    cell_val = float(clean_num)
                                else:
                                    cell_val = int(clean_num)
                            except ValueError:
                                cell_val = val

                        cell = ws.cell(row=r_i, column=c_i, value=cell_val)
                        cell.border = thin_border
                        cell.alignment = Alignment(vertical="center", wrap_text=True)
                        if r_i == 1:
                            cell.fill = header_fill
                            cell.font = header_font
                        col_widths[c_i] = max(col_widths.get(c_i, 8), min(45, len(str(val)) + 3))

                for c_i, width in col_widths.items():
                    col_letter = openpyxl.utils.get_column_letter(c_i)
                    ws.column_dimensions[col_letter].width = width

        if created_sheets == 0:
            default_ws.title = "Sin_Datos"
            default_ws["A1"] = "No se encontró texto ni tablas extraíbles en el PDF."
    finally:
        doc.close()

    out = io.BytesIO()
    wb.save(out)
    summary = f"Exportadas {max(1, created_sheets)} hoja(s) desde {page_count} página(s)."
    return out.getvalue(), page_count, summary


def _pdf_to_docx(pdf_bytes: bytes) -> tuple[bytes, int, str]:
    """Convierte un PDF a Word editable (.docx) extrayendo texto, tablas e imágenes."""
    import docx
    from docx.shared import Inches, Pt, RGBColor

    document = docx.Document()
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        page_count = len(doc)
        for p_idx, page in enumerate(doc):
            if p_idx > 0:
                document.add_page_break()

            # Detectar tablas primero para evitar duplicar su texto en párrafos
            table_rects: list[fitz.Rect] = []
            try:
                finder = page.find_tables()
                for tbl in getattr(finder, "tables", []) or []:
                    rows = tbl.extract() or []
                    cleaned = [
                        [(cell or "").strip() for cell in row]
                        for row in rows
                        if any((cell or "").strip() for cell in row)
                    ]
                    if cleaned:
                        table_rects.append(fitz.Rect(tbl.bbox))
                        max_c = max(len(r) for r in cleaned)
                        word_tbl = document.add_table(rows=len(cleaned), cols=max_c)
                        word_tbl.style = "Table Grid"
                        for r_i, row in enumerate(cleaned):
                            for c_i, val in enumerate(row):
                                cell_p = word_tbl.cell(r_i, c_i).paragraphs[0]
                                run = cell_p.add_run(val)
                                if r_i == 0:
                                    run.bold = True
            except Exception:
                pass

            text_dict = page.get_text("dict")
            for block in text_dict.get("blocks", []):
                if block.get("type") != 0:
                    continue
                b_rect = fitz.Rect(block.get("bbox", (0, 0, 0, 0)))
                if any(tr.intersects(b_rect) and tr.contains(fitz.Point((b_rect.x0 + b_rect.x1) / 2, (b_rect.y0 + b_rect.y1) / 2)) for tr in table_rects):
                    continue

                lines_text: list[str] = []
                max_size = 10.5
                is_bold = False
                dominant_color = None
                for line in block.get("lines", []):
                    spans = [s for s in line.get("spans", []) if s.get("text", "").strip()]
                    if not spans:
                        continue
                    lines_text.append("".join(s.get("text", "") for s in spans).strip())
                    for s in spans:
                        sz = float(s.get("size", 10.5))
                        if sz > max_size:
                            max_size = sz
                        if "bold" in (s.get("font") or "").lower():
                            is_bold = True
                        if dominant_color is None and s.get("color") is not None:
                            dominant_color = s.get("color")

                full_text = " ".join(lines_text).strip()
                if not full_text:
                    continue

                if max_size >= 16.0:
                    p = document.add_heading(full_text, level=1)
                elif max_size >= 13.5:
                    p = document.add_heading(full_text, level=2)
                else:
                    p = document.add_paragraph()
                    run = p.add_run(full_text)
                    run.font.size = Pt(max(8.5, min(14.0, max_size)))
                    run.bold = is_bold
                    if dominant_color is not None:
                        r = (dominant_color >> 16) & 255
                        g = (dominant_color >> 8) & 255
                        b = dominant_color & 255
                        run.font.color.rgb = RGBColor(r, g, b)

            # Imágenes relevantes de la página
            for img_info in page.get_images(full=True):
                xref = img_info[0]
                try:
                    base_img = doc.extract_image(xref)
                    if base_img and base_img.get("width", 0) >= 60 and base_img.get("height", 0) >= 60:
                        document.add_picture(io.BytesIO(base_img["image"]), width=Inches(4.5))
                except Exception:
                    pass
    finally:
        doc.close()

    out = io.BytesIO()
    document.save(out)
    return out.getvalue(), page_count, f"Documento Word generado con {page_count} página(s)."


def _pdf_to_images(
    pdf_bytes: bytes, fmt: str = "png", dpi: int = 200, base_name: str = "documento"
) -> tuple[bytes, str, str, int, str]:
    """Exporta páginas del PDF a PNG/JPG (imagen directa si 1 pág., ZIP si varias)."""
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        page_count = len(doc)
        ext = "jpg" if fmt == "jpg" else "png"
        mime = "image/jpeg" if ext == "jpg" else "image/png"
        zoom = max(72, min(300, dpi)) / 72.0
        mat = fitz.Matrix(zoom, zoom)

        if page_count == 1:
            pix = doc[0].get_pixmap(matrix=mat, alpha=False)
            data = pix.tobytes("jpeg" if ext == "jpg" else "png")
            return data, f"{base_name}.{ext}", mime, 1, f"Imagen {ext.upper()} generada a {dpi} DPI."

        zip_buf = io.BytesIO()
        with zipfile.ZipFile(zip_buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for idx, page in enumerate(doc, start=1):
                pix = page.get_pixmap(matrix=mat, alpha=False)
                img_bytes = pix.tobytes("jpeg" if ext == "jpg" else "png")
                zf.writestr(f"{base_name}-pag-{idx:02d}.{ext}", img_bytes)

        return (
            zip_buf.getvalue(),
            f"{base_name}-imagenes-{ext}.zip",
            "application/zip",
            page_count,
            f"ZIP con {page_count} imágenes {ext.upper()} a {dpi} DPI.",
        )
    finally:
        doc.close()


def convert_pdf_to_format(
    pdf_bytes: bytes,
    filename: str,
    target_format: str = "docx",
    dpi: int = 200,
) -> dict[str, Any]:
    """Convierte un PDF a Word (.docx), Excel (.xlsx), Imágenes (PNG/JPG), TXT o Markdown."""
    fmt = (target_format or "docx").strip().lower()
    base_name = Path(filename).stem or "documento"

    if fmt == "xlsx":
        out_bytes, page_count, summary = _pdf_to_xlsx(pdf_bytes)
        out_name = f"{base_name}.xlsx"
        mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    elif fmt == "docx":
        out_bytes, page_count, summary = _pdf_to_docx(pdf_bytes)
        out_name = f"{base_name}.docx"
        mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    elif fmt in ("png", "jpg"):
        out_bytes, out_name, mime, page_count, summary = _pdf_to_images(
            pdf_bytes, fmt=fmt, dpi=dpi, base_name=base_name
        )
    elif fmt == "txt":
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        try:
            page_count = len(doc)
            text = "\n\n".join(
                f"--- Página {i + 1} ---\n{p.get_text('text').strip()}"
                for i, p in enumerate(doc)
            )
        finally:
            doc.close()
        out_bytes = text.encode("utf-8")
        out_name = f"{base_name}.txt"
        mime = "text/plain; charset=utf-8"
        summary = f"Texto plano extraído de {page_count} página(s)."
    elif fmt == "md":
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        try:
            page_count = len(doc)
            try:
                import pymupdf4llm

                md_text = pymupdf4llm.to_markdown(doc)
            except Exception:
                md_text = "\n\n".join(
                    f"## Página {i + 1}\n\n{p.get_text('text').strip()}"
                    for i, p in enumerate(doc)
                )
        finally:
            doc.close()
        out_bytes = md_text.encode("utf-8")
        out_name = f"{base_name}.md"
        mime = "text/markdown; charset=utf-8"
        summary = f"Markdown generado desde {page_count} página(s)."
    else:
        raise ValueError(
            f"Formato de salida '{fmt}' no soportado. Usa: docx, xlsx, png, jpg, txt o md."
        )

    return {
        "filename": out_name,
        "mime_type": mime,
        "target_format": fmt,
        "page_count": page_count,
        "summary": summary,
        "file_base64": base64.b64encode(out_bytes).decode("ascii"),
    }
