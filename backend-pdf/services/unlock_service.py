"""
Servicio local para desbloquear / quitar contraseña de PDFs propios o autorizados
usando PyMuPDF sin perder calidad ni alterar el formato original.
"""

from __future__ import annotations

import base64
from typing import Any

import fitz  # PyMuPDF


class InvalidPasswordError(Exception):
    """Se lanza cuando falta la contraseña o no coincide con el PDF."""


class CorruptedPdfError(Exception):
    """Se lanza cuando el archivo no puede abrirse como PDF válido."""


def unlock_pdf_local(
    pdf_bytes: bytes,
    filename: str = "documento.pdf",
    password: str = "",
) -> dict[str, Any]:
    """
    Genera una copia local sin cifrado ni restricciones de permisos de un PDF
    protegido, utilizando la contraseña autorizada proporcionada por el usuario.
    """
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise CorruptedPdfError(
            "El archivo seleccionado no es un PDF válido o está dañado."
        ) from exc

    try:
        was_encrypted = bool(doc.is_encrypted)
        needed_password = bool(doc.needs_pass)

        if needed_password:
            if not password:
                raise InvalidPasswordError(
                    "Este PDF requiere contraseña para abrirse. Ingresa la contraseña actual."
                )
            auth_level = doc.authenticate(password)
            if auth_level == 0:
                raise InvalidPasswordError(
                    "La contraseña no coincide. Verifica mayúsculas, números y símbolos."
                )
        elif was_encrypted and password:
            # Si solo tenía restricciones de propietario y el usuario pasó clave, intentar autenticar
            doc.authenticate(password)

        unlocked_bytes = doc.tobytes(
            encryption=fitz.PDF_ENCRYPT_NONE,
            garbage=3,
            deflate=True,
        )
        page_count = len(doc)
    finally:
        doc.close()

    base_name = filename.rsplit(".", 1)[0] if "." in filename else filename
    return {
        "filename": f"{base_name}-desbloqueado.pdf",
        "page_count": page_count,
        "was_encrypted": was_encrypted,
        "needed_password": needed_password,
        "original_size": len(pdf_bytes),
        "unlocked_size": len(unlocked_bytes),
        "pdf_base64": base64.b64encode(unlocked_bytes).decode("ascii"),
    }
