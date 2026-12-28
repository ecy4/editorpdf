# Motor Local en Python — FolioPDF Studio (`backend-pdf/`)

Servicio local opcional en `127.0.0.1:8765` que amplía FolioPDF Studio con procesamiento profundo de PDFs (OCR, compresión e inspección estructural) sin salir de tu equipo.

## 1. Instalación de dependencias Python

```bash
cd backend-pdf
python -m venv .venv

# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1

# macOS / Linux
# source .venv/bin/activate

pip install -r requirements.txt
```

## 2. Dependencia de sistema para OCR (Tesseract OCR)

Los endpoints `/compress` y `/inspect` funcionan de inmediato solo con `PyMuPDF`. Para habilitar `POST /ocr`, instala **Tesseract OCR**:

- **Windows**: Descarga el instalador oficial de UB Mannheim (`winget install UB-Mannheim.TesseractOCR`) e incluye el idioma español (`spa`) durante la instalación. Verifica que `tesseract --version` funcione en tu terminal.
- **macOS**: `brew install tesseract tesseract-lang`
- **Ubuntu / Debian**: `sudo apt install tesseract-ocr tesseract-ocr-spa`

## 3. Ejecución local

```bash
uvicorn main:app --host 127.0.0.1 --port 8765 --reload
```

## 4. Endpoints disponibles

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/health` | Estado del motor local y disponibilidad de Tesseract OCR |
| `POST` | `/ocr` | Recibe PDF/imagen (`file`, `lang`, `dpi`) y devuelve texto por página + PDF buscable (`pdf_base64`) |
| `POST` | `/compress` | Comprime PDF (`file`, `quality`: `low` \| `medium` \| `high`) devolviendo tamaños y `pdf_base64` |
| `POST` | `/inspect` | Analiza páginas, conteo de palabras, fuentes tipográficas, imágenes y trazos vectoriales |
| `POST` | `/unlock` | Quita contraseña o restricciones de un PDF propio/autorizado (`file`, `password`) devolviendo copia desbloqueada en `pdf_base64` |
| `POST` | `/detect-elements` | Detecta líneas de texto (`bbox`, fuente, tamaño, color) e imágenes/firmas embebidas (`xref`, `bbox`) de una página |
| `POST` | `/apply-edits` | Aplica redacción limpia (`add_redact_annot` + `apply_redactions`) y reinserción de texto/imágenes modificadas devolviendo `pdf_base64` |
