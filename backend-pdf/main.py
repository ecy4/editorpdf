"""
FolioPDF Studio — Motor Local en Python (FastAPI + PyMuPDF + Tesseract OCR).
Se ejecuta estrictamente en 127.0.0.1 para mantener privacidad 100% local.
"""

from __future__ import annotations

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware

from services.compress_service import compress_pdf_local
from services.convert_service import (
    convert_file_to_pdf,
    convert_pdf_to_format,
    get_converter_capabilities,
)
from services.edit_existing_service import apply_pdf_edits, detect_page_elements
from services.inspect_service import inspect_pdf_local
from services.ocr_service import check_tesseract_available, run_local_ocr
from services.unlock_service import (
    CorruptedPdfError,
    InvalidPasswordError,
    unlock_pdf_local,
)

app = FastAPI(
    title="FolioPDF Local Python Engine",
    version="1.0.0",
    description="Servicio local de OCR, compresión e inspección estructural de PDFs.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check() -> dict:
    """Comprueba estado del motor local, Tesseract OCR y conversores Office/Imágenes."""
    tess_ok, tess_version = check_tesseract_available()
    return {
        "status": "ok",
        "engine": "FolioPDF Python Engine",
        "pymupdf": True,
        "tesseract": tess_ok,
        "tesseract_version": tess_version,
        "converters": get_converter_capabilities(),
    }


@app.post("/ocr")
async def ocr_endpoint(
    file: UploadFile = File(...),
    lang: str = Form("spa+eng"),
    dpi: int = Form(200),
) -> dict:
    """Ejecuta OCR local sobre un PDF o imagen y devuelve texto + PDF buscable."""
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="El archivo recibido está vacío.")
    try:
        return await run_in_threadpool(
            run_local_ocr,
            file_bytes=content,
            filename=file.filename or "documento.pdf",
            lang=lang,
            dpi=dpi,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error al ejecutar OCR: {exc}") from exc


@app.post("/compress")
async def compress_endpoint(
    file: UploadFile = File(...),
    quality: str = Form("medium"),
) -> dict:
    """Comprime y optimiza un PDF localmente con calidad baja/media/alta."""
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="El archivo recibido está vacío.")
    try:
        return await run_in_threadpool(
            compress_pdf_local,
            pdf_bytes=content,
            filename=file.filename or "documento.pdf",
            quality=quality,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error al comprimir PDF: {exc}") from exc


@app.post("/inspect")
async def inspect_endpoint(file: UploadFile = File(...)) -> dict:
    """Inspecciona páginas, texto, fuentes, imágenes y elementos vectoriales del PDF."""
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="El archivo recibido está vacío.")
    try:
        return await run_in_threadpool(
            inspect_pdf_local,
            pdf_bytes=content,
            filename=file.filename or "documento.pdf",
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error al inspeccionar PDF: {exc}") from exc


@app.post("/unlock")
async def unlock_endpoint(
    file: UploadFile = File(...),
    password: str = Form(""),
) -> dict:
    """
    Quita contraseña o restricciones de permisos de un PDF propio o autorizado,
    generando una copia desbloqueada sin alterar el archivo original.
    """
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="El archivo recibido está vacío.")
    try:
        return await run_in_threadpool(
            unlock_pdf_local,
            pdf_bytes=content,
            filename=file.filename or "documento.pdf",
            password=password,
        )
    except InvalidPasswordError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except CorruptedPdfError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error al desbloquear PDF: {exc}") from exc


@app.post("/detect-elements")
async def detect_elements_endpoint(
    file: UploadFile = File(...),
    page_index: int = Form(0),
) -> dict:
    """Detecta bloques/líneas de texto e imágenes/firmas embebidas en una página."""
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="El archivo recibido está vacío.")
    try:
        return await run_in_threadpool(
            detect_page_elements,
            pdf_bytes=content,
            page_index=page_index,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error al detectar elementos: {exc}") from exc


@app.post("/apply-edits")
async def apply_edits_endpoint(
    file: UploadFile = File(...),
    edits_json: str = Form(...),
) -> dict:
    """Aplica ediciones/eliminaciones sobre texto e imágenes existentes del PDF."""
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="El archivo recibido está vacío.")
    try:
        return await run_in_threadpool(
            apply_pdf_edits,
            pdf_bytes=content,
            edits_json=edits_json,
            filename=file.filename or "documento.pdf",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error al aplicar ediciones: {exc}") from exc


@app.post("/convert-to-pdf")
async def convert_to_pdf_endpoint(
    file: UploadFile = File(...),
    orientation: str = Form("auto"),
) -> dict:
    """Convierte Excel (.xlsx/.csv), Word (.docx), PowerPoint (.pptx), imágenes o TXT/MD/HTML a PDF."""
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="El archivo recibido está vacío.")
    try:
        return await run_in_threadpool(
            convert_file_to_pdf,
            file_bytes=content,
            filename=file.filename or "documento",
            orientation=orientation,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error al convertir a PDF: {exc}") from exc


@app.post("/convert-from-pdf")
async def convert_from_pdf_endpoint(
    file: UploadFile = File(...),
    target_format: str = Form("docx"),
    dpi: int = Form(200),
) -> dict:
    """Convierte un PDF actual a Word (.docx), Excel (.xlsx), Imágenes (PNG/JPG), TXT o Markdown."""
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="El archivo recibido está vacío.")
    try:
        return await run_in_threadpool(
            convert_pdf_to_format,
            pdf_bytes=content,
            filename=file.filename or "documento.pdf",
            target_format=target_format,
            dpi=dpi,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error al convertir PDF: {exc}") from exc
