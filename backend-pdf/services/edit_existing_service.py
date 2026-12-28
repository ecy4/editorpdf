"""
Servicio local de detección y edición directa de contenido existente en PDFs
(bloques/líneas de texto, celdas de tablas/Excel e imágenes/firmas embebidas)
mediante PyMuPDF.
"""

from __future__ import annotations

import base64
import json
from typing import Any

import fitz  # PyMuPDF


def _int_color_to_hex(color_int: int | None) -> str:
    """Convierte color entero RGB de PyMuPDF (0xRRGGBB) a '#rrggbb'."""
    if color_int is None:
        return "#111827"
    r = (color_int >> 16) & 255
    g = (color_int >> 8) & 255
    b = color_int & 255
    return f"#{r:02x}{g:02x}{b:02x}"


def _rgb_tuple_to_hex(rgb: tuple[float, ...] | list[float] | None) -> str | None:
    """Convierte tupla RGB (0..1) de PyMuPDF a '#rrggbb'."""
    if not rgb or len(rgb) < 3:
        return None
    r = max(0, min(255, int(round(rgb[0] * 255))))
    g = max(0, min(255, int(round(rgb[1] * 255))))
    b = max(0, min(255, int(round(rgb[2] * 255))))
    return f"#{r:02x}{g:02x}{b:02x}"


def _hex_to_rgb_tuple(hex_color: str | None) -> tuple[float, float, float]:
    """Convierte '#rrggbb' a tupla RGB (0..1) para PyMuPDF."""
    clean = (hex_color or "#111827").lstrip("#")
    if len(clean) == 3:
        clean = "".join(c * 2 for c in clean)
    if len(clean) != 6:
        return (0.07, 0.09, 0.15)
    try:
        r = int(clean[0:2], 16) / 255.0
        g = int(clean[2:4], 16) / 255.0
        b = int(clean[4:6], 16) / 255.0
        return (r, g, b)
    except ValueError:
        return (0.07, 0.09, 0.15)


def _guess_font_family(font_name: str) -> tuple[str, bool]:
    """Mapea nombre de fuente PDF a familia estándar aproximada y negrita."""
    lower = (font_name or "").lower()
    bold = any(k in lower for k in ("bold", "black", "heavy", "demi", "semibold", "-b"))
    if any(k in lower for k in ("times", "serif", "georgia", "garamond", "cambria")):
        return "TimesRoman", bold
    if any(k in lower for k in ("courier", "mono", "consolas", "code")):
        return "Courier", bold
    return "Helvetica", bold


def _map_base14_font(font_family: str = "Helvetica", bold: bool = False) -> str:
    """Devuelve el nombre de fuente Base14 de PyMuPDF."""
    if font_family == "TimesRoman":
        return "tibo" if bold else "tiro"
    if font_family == "Courier":
        return "cobo" if bold else "cour"
    return "hebo" if bold else "helv"


def _map_align(align: str | None) -> int:
    if align == "center":
        return fitz.TEXT_ALIGN_CENTER
    if align == "right":
        return fitz.TEXT_ALIGN_RIGHT
    return fitz.TEXT_ALIGN_LEFT


def _decode_data_url(data_url: str) -> bytes:
    """Decodifica un Data URL base64 o string base64 puro a bytes."""
    if "," in data_url:
        _, b64 = data_url.split(",", 1)
    else:
        b64 = data_url
    return base64.b64decode(b64)


def _extract_table_cells(page: fitz.Page) -> list[fitz.Rect]:
    """Detecta celdas de tablas (ej. PDFs exportados desde Excel) usando PyMuPDF."""
    cells: list[fitz.Rect] = []
    try:
        finder = page.find_tables()
        for tbl in getattr(finder, "tables", []) or []:
            for cell in getattr(tbl, "cells", []) or []:
                if cell and len(cell) == 4:
                    r = fitz.Rect(cell)
                    if r.width >= 6 and r.height >= 6:
                        cells.append(r)
    except Exception:
        pass
    return cells


def _extract_filled_rects(page: fitz.Page) -> list[tuple[fitz.Rect, str]]:
    """Extrae rectángulos vectoriales con relleno para inferir color de fondo de celdas."""
    filled: list[tuple[fitz.Rect, str]] = []
    try:
        for d in page.get_drawings():
            fill = d.get("fill")
            rect = d.get("rect")
            if fill and rect:
                r = fitz.Rect(rect)
                if r.width >= 6 and r.height >= 6:
                    hex_c = _rgb_tuple_to_hex(fill)
                    if hex_c:
                        filled.append((r, hex_c))
    except Exception:
        pass
    return filled


def _find_containing_cell(
    span_rect: fitz.Rect, table_cells: list[fitz.Rect]
) -> tuple[int, fitz.Rect] | tuple[None, None]:
    """Encuentra la celda de tabla más pequeña que contiene el centro del texto."""
    cx = (span_rect.x0 + span_rect.x1) / 2.0
    cy = (span_rect.y0 + span_rect.y1) / 2.0
    center = fitz.Point(cx, cy)

    best_idx = None
    best_rect = None
    best_area = float("inf")
    for idx, cell in enumerate(table_cells):
        if cell.contains(center):
            area = cell.width * cell.height
            if area < best_area:
                best_area = area
                best_idx = idx
                best_rect = cell
    return best_idx, best_rect


def _find_bg_color(target_rect: fitz.Rect, filled_rects: list[tuple[fitz.Rect, str]]) -> str:
    """Encuentra el color de relleno vectorial más específico detrás de un texto/celda."""
    cx = (target_rect.x0 + target_rect.x1) / 2.0
    cy = (target_rect.y0 + target_rect.y1) / 2.0
    center = fitz.Point(cx, cy)

    best_hex = "#ffffff"
    best_area = float("inf")
    for r, hex_c in filled_rects:
        if r.contains(center):
            area = r.width * r.height
            if area < best_area:
                best_area = area
                best_hex = hex_c
    return best_hex


def _infer_cell_alignment(text_rect: fitz.Rect, cell_rect: fitz.Rect) -> str:
    """Infiere alineación horizontal (left/center/right) del texto dentro de una celda Excel."""
    left_gap = max(0.0, text_rect.x0 - cell_rect.x0)
    right_gap = max(0.0, cell_rect.x1 - text_rect.x1)
    free_space = max(1.0, cell_rect.width - text_rect.width)
    if free_space < 8.0:
        return "left"
    if right_gap <= max(8.0, free_space * 0.22) and left_gap > right_gap * 1.6:
        return "right"
    if abs(left_gap - right_gap) <= max(6.0, free_space * 0.22) and left_gap > 6.0:
        return "center"
    return "left"


def _split_line_spans_into_groups(
    spans: list[dict[str, Any]], table_cells: list[fitz.Rect]
) -> list[tuple[list[dict[str, Any]], fitz.Rect | None]]:
    """
    Divide los spans de una línea en grupos independientes cuando:
    - Pertenecen a distintas celdas de una tabla/Excel, o
    - Existe un hueco horizontal amplio (típico en columnas tabulares sin bordes).
    """
    valid = [s for s in spans if s.get("text", "").strip()]
    if not valid:
        return []

    valid.sort(key=lambda s: float((s.get("bbox") or (0, 0, 0, 0))[0]))
    groups: list[tuple[list[dict[str, Any]], int | None, fitz.Rect | None]] = []

    for span in valid:
        sb = fitz.Rect(span.get("bbox", (0, 0, 0, 0)))
        cell_idx, cell_rect = _find_containing_cell(sb, table_cells)
        font_size = float(span.get("size", 11.0))

        if not groups:
            groups.append(([span], cell_idx, cell_rect))
            continue

        prev_spans, prev_cell_idx, prev_cell_rect = groups[-1]
        prev_bbox = fitz.Rect(prev_spans[-1].get("bbox", (0, 0, 0, 0)))
        horiz_gap = sb.x0 - prev_bbox.x1
        gap_threshold = max(font_size * 0.85, 8.0)

        same_cell = cell_idx is not None and cell_idx == prev_cell_idx
        diff_cell = cell_idx != prev_cell_idx

        if diff_cell or (not same_cell and horiz_gap > gap_threshold):
            groups.append(([span], cell_idx, cell_rect))
        else:
            prev_spans.append(span)

    return [(g_spans, g_cell) for g_spans, _, g_cell in groups]


def detect_page_elements(pdf_bytes: bytes, page_index: int = 0) -> dict[str, Any]:
    """
    Analiza una página del PDF y devuelve segmentos de texto (separando celdas
    de tablas/Excel individualmente) e imágenes/firmas embebidas con coordenadas
    normalizadas (0..1) respecto al rectángulo visual.
    """
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        if page_index < 0 or page_index >= len(doc):
            raise ValueError(f"Índice de página fuera de rango (0-{len(doc) - 1}).")

        page = doc[page_index]
        rect = page.rect
        v_w = max(1.0, float(rect.width))
        v_h = max(1.0, float(rect.height))

        table_cells = _extract_table_cells(page)
        filled_rects = _extract_filled_rects(page)

        text_elements: list[dict[str, Any]] = []
        text_dict = page.get_text("dict")
        txt_counter = 0
        table_text_count = 0

        for block in text_dict.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                groups = _split_line_spans_into_groups(line.get("spans", []), table_cells)
                for group_spans, cell_rect in groups:
                    # Unir respetando espacios razonables entre spans del mismo grupo
                    parts: list[str] = []
                    prev_x1 = None
                    for sp in group_spans:
                        txt = sp.get("text", "")
                        sb = sp.get("bbox", (0, 0, 0, 0))
                        if prev_x1 is not None and (sb[0] - prev_x1) > 1.5 and not txt.startswith(" "):
                            if parts and not parts[-1].endswith(" "):
                                parts.append(" ")
                        parts.append(txt)
                        prev_x1 = sb[2]

                    seg_text = "".join(parts).strip()
                    if not seg_text:
                        continue

                    x0 = min(float(s["bbox"][0]) for s in group_spans)
                    y0 = min(float(s["bbox"][1]) for s in group_spans)
                    x1 = max(float(s["bbox"][2]) for s in group_spans)
                    y1 = max(float(s["bbox"][3]) for s in group_spans)
                    if (x1 - x0) <= 1 or (y1 - y0) <= 1:
                        continue

                    seg_rect = fitz.Rect(x0, y0, x1, y1)
                    dominant = max(group_spans, key=lambda s: len(s.get("text", "")))
                    font_family, bold = _guess_font_family(dominant.get("font", ""))
                    font_size = round(float(dominant.get("size", 11.0)), 1)
                    color_hex = _int_color_to_hex(dominant.get("color"))
                    bg_hex = _find_bg_color(cell_rect or seg_rect, filled_rects)

                    is_table_cell = cell_rect is not None
                    cell_bbox_norm = None
                    align = "left"
                    if is_table_cell and cell_rect is not None:
                        table_text_count += 1
                        align = _infer_cell_alignment(seg_rect, cell_rect)
                        cell_bbox_norm = {
                            "x": max(0.0, min(1.0, cell_rect.x0 / v_w)),
                            "y": max(0.0, min(1.0, cell_rect.y0 / v_h)),
                            "width": max(0.008, min(1.0, cell_rect.width / v_w)),
                            "height": max(0.008, min(1.0, cell_rect.height / v_h)),
                        }

                    txt_counter += 1
                    text_elements.append(
                        {
                            "id": f"det-txt-{page_index}-{txt_counter}",
                            "kind": "text",
                            "page_index": page_index,
                            "text": seg_text,
                            "x": max(0.0, min(1.0, x0 / v_w)),
                            "y": max(0.0, min(1.0, y0 / v_h)),
                            "width": max(0.008, min(1.0, (x1 - x0) / v_w)),
                            "height": max(0.008, min(1.0, (y1 - y0) / v_h)),
                            "font_size": font_size,
                            "font_name": dominant.get("font", ""),
                            "font_family": font_family,
                            "bold": bold,
                            "color": color_hex,
                            "bg_color": bg_hex,
                            "is_table_cell": is_table_cell,
                            "cell_bbox": cell_bbox_norm,
                            "align": align,
                        }
                    )

        image_elements: list[dict[str, Any]] = []
        img_infos = page.get_image_info(xrefs=True)
        img_counter = 0

        for info in img_infos:
            bbox = info.get("bbox")
            if not bbox or len(bbox) != 4:
                continue
            x0, y0, x1, y1 = bbox
            nw = (x1 - x0) / v_w
            nh = (y1 - y0) / v_h
            if nw < 0.015 or nh < 0.01:
                continue

            img_counter += 1
            image_elements.append(
                {
                    "id": f"det-img-{page_index}-{img_counter}",
                    "kind": "image",
                    "page_index": page_index,
                    "xref": int(info.get("xref", 0)),
                    "x": max(0.0, min(1.0, x0 / v_w)),
                    "y": max(0.0, min(1.0, y0 / v_h)),
                    "width": max(0.015, min(1.0, nw)),
                    "height": max(0.01, min(1.0, nh)),
                    "pixel_width": int(info.get("width", 0)),
                    "pixel_height": int(info.get("height", 0)),
                }
            )

        return {
            "page_index": page_index,
            "page_width": round(v_w, 2),
            "page_height": round(v_h, 2),
            "table_cell_count": table_text_count,
            "text_elements": text_elements,
            "image_elements": image_elements,
        }
    finally:
        doc.close()


def apply_pdf_edits(
    pdf_bytes: bytes,
    edits_json: str,
    filename: str = "documento.pdf",
) -> dict[str, Any]:
    """
    Aplica ediciones sobre texto (incluyendo celdas de PDFs exportados desde Excel)
    e imágenes/firmas existentes preservando bordes y rellenos vectoriales de tablas.
    """
    try:
        edits = json.loads(edits_json)
    except json.JSONDecodeError as exc:
        raise ValueError("El formato JSON de edits_json no es válido.") from exc

    if not isinstance(edits, list) or len(edits) == 0:
        raise ValueError("No se recibieron modificaciones para aplicar.")

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    applied_count = 0

    try:
        edits_by_page: dict[int, list[dict[str, Any]]] = {}
        for item in edits:
            p_idx = int(item.get("page_index", 0))
            if 0 <= p_idx < len(doc):
                edits_by_page.setdefault(p_idx, []).append(item)

        for p_idx, page_edits in edits_by_page.items():
            page = doc[p_idx]
            rect = page.rect
            v_w = float(rect.width)
            v_h = float(rect.height)

            # Fase 1: Redacción limpia sin borrar líneas/bordes de tablas Excel
            for ed in page_edits:
                bbox = ed.get("bbox") or {}
                x0 = float(bbox.get("x", 0)) * v_w
                y0 = float(bbox.get("y", 0)) * v_h
                x1 = x0 + float(bbox.get("width", 0.1)) * v_w
                y1 = y0 + float(bbox.get("height", 0.02)) * v_h

                is_cell = bool(ed.get("is_table_cell") or ed.get("cell_bbox"))
                pad = 0.4 if is_cell else (1.0 if ed.get("kind") == "text" else 0.5)
                redact_rect = fitz.Rect(
                    max(0.0, x0 - pad),
                    max(0.0, y0 - pad),
                    min(v_w, x1 + pad),
                    min(v_h, y1 + pad),
                )

                # Para texto (especialmente en celdas Excel), preserve_bg=True evita tapar
                # el relleno vectorial original de la celda con un recuadro blanco.
                preserve_bg = ed.get("preserve_bg", True) if ed.get("kind") == "text" else False
                if preserve_bg:
                    page.add_redact_annot(redact_rect, fill=False)
                else:
                    bg_rgb = _hex_to_rgb_tuple(ed.get("bg_color", "#ffffff"))
                    page.add_redact_annot(redact_rect, fill=bg_rgb)

            # Preservar trazos/bordes/rellenos vectoriales (crucial para PDFs de Excel)
            graphics_mode = getattr(fitz, "PDF_REDACT_LINE_ART_NONE", 0)
            page.apply_redactions(
                images=fitz.PDF_REDACT_IMAGE_PIXELS,
                graphics=graphics_mode,
            )

            # Fase 2: Reinsertar texto nuevo (ajustado a celda si aplica) o nueva imagen/firma
            for ed in page_edits:
                kind = ed.get("kind")
                action = ed.get("action")
                bbox = ed.get("bbox") or {}
                x0 = float(bbox.get("x", 0)) * v_w
                y0 = float(bbox.get("y", 0)) * v_h
                x1 = x0 + float(bbox.get("width", 0.1)) * v_w
                y1 = y0 + float(bbox.get("height", 0.02)) * v_h

                if kind == "text" and action == "edit":
                    new_text = (ed.get("new_text") or "").strip()
                    if new_text:
                        font_size = max(5.5, min(72.0, float(ed.get("font_size", 11.0))))
                        fontname = _map_base14_font(
                            ed.get("font_family", "Helvetica"),
                            bool(ed.get("bold", False)),
                        )
                        color_rgb = _hex_to_rgb_tuple(ed.get("color", "#111827"))
                        align_code = _map_align(ed.get("align", "left"))
                        cell_bbox = ed.get("cell_bbox")

                        if cell_bbox:
                            cx0 = float(cell_bbox.get("x", 0)) * v_w + 1.5
                            cy0 = float(cell_bbox.get("y", 0)) * v_h + 0.5
                            cx1 = (
                                float(cell_bbox.get("x", 0)) + float(cell_bbox.get("width", 0.1))
                            ) * v_w - 1.5
                            cy1 = (
                                float(cell_bbox.get("y", 0)) + float(cell_bbox.get("height", 0.02))
                            ) * v_h - 0.5
                            # Mantener el texto estrictamente dentro de la celda Excel
                            insert_rect = fitz.Rect(
                                max(0.0, cx0),
                                max(0.0, min(y0 - 0.5, cy0)),
                                max(cx0 + 10.0, min(v_w - 2.0, cx1)),
                                max(cy0 + font_size * 1.15, min(v_h - 2.0, cy1 + 1.5)),
                            )

                            # Autoajuste suave de tamaño si el texto nuevo es más ancho que la celda
                            current_fs = font_size
                            min_fs = max(5.5, font_size * 0.65)
                            inserted = False
                            while current_fs >= min_fs:
                                rc = page.insert_textbox(
                                    insert_rect,
                                    new_text,
                                    fontsize=current_fs,
                                    fontname=fontname,
                                    color=color_rgb,
                                    align=align_code,
                                )
                                if rc >= 0:
                                    inserted = True
                                    break
                                current_fs -= 0.5

                            if not inserted:
                                page.insert_text(
                                    fitz.Point(max(cx0, x0), y0 + min_fs * 0.88),
                                    new_text,
                                    fontsize=min_fs,
                                    fontname=fontname,
                                    color=color_rgb,
                                )
                        else:
                            insert_rect = fitz.Rect(
                                x0,
                                max(0.0, y0 - 1.0),
                                min(v_w - 12.0, max(x1 + 36.0, x0 + 60.0)),
                                min(v_h - 8.0, max(y1 + font_size * 1.4, y0 + font_size * 1.6)),
                            )
                            rc = page.insert_textbox(
                                insert_rect,
                                new_text,
                                fontsize=font_size,
                                fontname=fontname,
                                color=color_rgb,
                                align=align_code,
                            )
                            if rc < 0:
                                page.insert_text(
                                    fitz.Point(x0, y0 + font_size * 0.9),
                                    new_text,
                                    fontsize=font_size,
                                    fontname=fontname,
                                    color=color_rgb,
                                )
                    applied_count += 1

                elif kind == "text" and action == "delete":
                    applied_count += 1

                elif kind == "image" and action == "replace":
                    img_b64 = ed.get("image_base64") or ""
                    if img_b64:
                        img_bytes = _decode_data_url(img_b64)
                        target_rect = fitz.Rect(x0, y0, x1, y1)
                        page.insert_image(target_rect, stream=img_bytes, keep_proportion=True)
                    applied_count += 1

                elif kind == "image" and action == "delete":
                    applied_count += 1

        result_bytes = doc.tobytes(garbage=3, deflate=True)
    finally:
        doc.close()

    base_name = filename.rsplit(".", 1)[0] if "." in filename else filename
    return {
        "filename": f"{base_name}.pdf",
        "applied_count": applied_count,
        "pdf_base64": base64.b64encode(result_bytes).decode("ascii"),
    }
