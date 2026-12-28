# FolioPDF — Editor y Gestor Avanzado de PDF 100% Local

Aplicación web/escritorio local de edición, organización y gestión avanzada de documentos PDF, desarrollada con código 100% propio y librerías open-source. Utiliza una **arquitectura híbrida 100% local**: toda la edición visual, organización y exportación básica corre en el navegador (`pdfjs-dist` + `pdf-lib`), y se complementa opcionalmente con un **motor local en Python** (`backend-pdf/` en `127.0.0.1:8765`) para OCR, compresión avanzada e inspección estructural profunda. **Ningún archivo sale jamás de tu equipo.**

---

## Stack Tecnológico

| Capa | Tecnología | Rol |
| :--- | :--- | :--- |
| **Frontend** | React 18 + Vite + Tailwind CSS | Interfaz profesional de escritorio (modo claro/oscuro) |
| **Iconografía** | `lucide-react` | Iconos vectoriales open-source |
| **Visor PDF (Cliente)** | `pdfjs-dist` (worker local offline) | Renderizado HiDPI de páginas y miniaturas en Canvas |
| **Motor de Edición (Cliente)** | `pdf-lib` | Fusión, división, rotación, vectores, texto, sellos, firmas, numeración, metadatos y marcas de agua |
| **Motor Profundo (Local Python)** | FastAPI + Uvicorn + PyMuPDF + Tesseract OCR | `POST /ocr` (PDF buscable + texto), `POST /compress` (baja/media/alta), `POST /inspect` y `POST /unlock` (quitar contraseña de PDFs propios/autorizados) |

---

## Estructura del Proyecto

```text
modificador de pdf/
├── README.md                       # Documentación principal del proyecto
├── ia_memoria.md                   # Memoria técnica y bitácora de arquitectura
├── iniciar-folio.bat               # Lanzador unificado 1-clic para Windows (Python + Vite)
├── iniciar-folio.sh                # Lanzador unificado para macOS / Linux / Git Bash
├── scripts/
│   └── dev-all.mjs                 # Orquestador Node sin dependencias extra (cierre limpio de procesos)
├── index.html                      # Punto de entrada HTML
├── package.json                    # Dependencias y scripts de Vite
├── postcss.config.js               # Configuración de PostCSS
├── tailwind.config.js              # Configuración de Tailwind CSS (modo oscuro por clase)
├── vite.config.js                  # Configuración de Vite
├── backend-pdf/                    # Servicio local opcional en Python (127.0.0.1:8765)
│   ├── main.py                     # API FastAPI (/health, /ocr, /compress, /inspect)
│   ├── requirements.txt            # Dependencias Python (FastAPI, Uvicorn, PyMuPDF, pytesseract, Pillow)
│   ├── README_BACKEND.md           # Guía de instalación de Python y Tesseract OCR
│   └── services/
│       ├── __init__.py
│       ├── ocr_service.py          # OCR local página a página (PyMuPDF + Tesseract)
│       ├── compress_service.py     # Compresión y optimización local de imágenes y flujos PDF
│       ├── inspect_service.py      # Inspección estructural (texto, fuentes, imágenes, vectores)
│       ├── unlock_service.py       # Desbloqueo y eliminación de contraseña en PDFs propios/autorizados
│       ├── edit_existing_service.py # Detección (/detect-elements) y edición directa (/apply-edits) con soporte de celdas Excel/tablas
│       └── convert_service.py      # Conversor universal local: Excel/Word/PPTX/Imágenes/CSV/TXT <-> PDF
└── src/
    ├── main.jsx                    # Arranque de React
    ├── App.jsx                     # Estado global, historial Undo/Redo, capas, alineación y estado Python
    ├── index.css                   # Estilos base, tema y scrollbars personalizadas
    ├── engine/
    │   ├── pdfRenderer.js          # Integración con pdfjs-dist (worker local offline)
    │   └── pdfProcessor.js         # Integración con pdf-lib (exportación con soporte de rotaciones)
    ├── utils/
    │   ├── pageRangeParser.js      # Intérprete de rangos de páginas (ej. "1-3, 5, 8-10")
    │   ├── download.js             # Descarga segura sin alterar el archivo original
    │   └── pythonEngineClient.js   # Cliente HTTP local hacia 127.0.0.1:8765
    └── components/
        ├── DropzoneEmptyState.jsx  # Pantalla de bienvenida con drag-and-drop y PDF de ejemplo
        ├── ViewerToolbar.jsx       # Barra limpia del modo Visor (Ir a edición, Compartir, Descargar, Imprimir)
        ├── TopToolbar.jsx          # Barra superior en dos niveles (Documento/Vista + Herramientas agrupadas)
        ├── ThumbnailSidebar.jsx    # Panel lateral de miniaturas colapsable con acciones rápidas al hover
        ├── PdfCanvasViewer.jsx     # Lienzo HD centrado con ajuste al ancho, selección múltiple y vectores
        ├── PageOrganizerModal.jsx  # Vista en cuadrícula para organizar, rotar, eliminar y combinar
        ├── SplitExtractModal.jsx   # Modal para dividir/extraer rangos de páginas
        ├── SignatureModal.jsx      # Creador de firmas (Modo Lienzo bloqueado a pantalla completa, Bézier HiDPI o PNG/JPG)
        ├── StampModal.jsx          # Selector de sellos rápidos con fecha opcional
        ├── HeaderFooterModal.jsx   # Numeración automática ({n}, {total}), encabezado y pie de página
        ├── MetadataModal.jsx       # Editor de metadatos del PDF
        ├── PythonEngineModal.jsx   # Panel OCR local, Compresión e Inspección con estado en vivo
        ├── UnlockPdfModal.jsx      # Flujo "Quitar contraseña / Desbloquear PDF" (archivos propios/autorizados)
        ├── PropertiesPanel.jsx     # Panel derecho colapsable: propiedades de objeto o accesos rápidos del documento/Python
        └── ToastNotification.jsx   # Avisos visuales flotantes
```

---

## Instalación y Uso

### Arranque rápido unificado (Frontend + Motor Python juntos)

Una vez instaladas las dependencias (`npm install` y opcionalmente `pip install -r backend-pdf/requirements.txt`), puedes iniciar **ambos servicios locales con un solo comando o doble clic**:

- **Windows (doble clic o consola):**
  ```cmd
  iniciar-folio.bat
  ```
- **macOS / Linux / Git Bash:**
  ```bash
  chmod +x iniciar-folio.sh
  ./iniciar-folio.sh
  ```
- **Desde npm (multiplataforma):**
  ```bash
  npm run dev:all
  # o simplemente:
  npm start
  ```

El lanzador detecta automáticamente `backend-pdf/.venv` (o `python`/`python3` del sistema), muestra las URLs locales (`http://localhost:5173` y `http://127.0.0.1:8765`), informa con claridad si falta alguna dependencia y detiene ambos procesos limpiamente al pulsar `Ctrl+C` (sin dejar procesos colgados). Si necesitas otros puertos, puedes definir `FOLIOPDF_WEB_PORT`, `FOLIOPDF_PY_HOST` o `FOLIOPDF_PY_PORT`.

### 1. Instalación del Frontend (obligatorio)
Requisitos: **Node.js** v18+ y **npm** v9+.

```bash
npm install
npm run dev
```

Abre `http://localhost:5173`. Todas las funciones de edición, organización, dibujo vectorial, firmas, sellos, numeración, metadatos y exportación funcionan 100% sin necesidad de iniciar Python.

### 2. Motor Local Python (opcional para OCR, Compresión e Inspección)
Requisitos: **Python** 3.10+ y **Tesseract OCR** (solo necesario para `/ocr`).

```bash
cd backend-pdf
python -m venv .venv
.\.venv\Scripts\Activate.ps1   # En macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8765
```

- **Instalar Tesseract OCR en Windows**: `winget install UB-Mannheim.TesseractOCR` (marcar idioma Español `spa`).
- **macOS**: `brew install tesseract tesseract-lang`
- **Ubuntu/Debian**: `sudo apt install tesseract-ocr tesseract-ocr-spa`

En la barra superior verás automáticamente el indicador **Python OK** (verde) cuando el servicio local esté activo, o **Python Off** con instrucciones directas si no está iniciado.

---

## Endpoints del Motor Local Python (`127.0.0.1:8765`)

| Método | Endpoint | Parámetros | Respuesta |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | — | Estado del servicio, disponibilidad y versión de Tesseract OCR |
| `POST` | `/ocr` | `file` (PDF/imagen), `lang` (`spa+eng`), `dpi` (`200`) | Texto extraído por página + PDF buscable (`pdf_base64`) |
| `POST` | `/compress` | `file` (PDF), `quality` (`low` \| `medium` \| `high`) | Tamaño original, comprimido, `%` de ahorro y `pdf_base64` |
| `POST` | `/inspect` | `file` (PDF) | Resumen de palabras, fuentes únicas, imágenes, vectores y detalle por página |
| `POST` | `/unlock` | `file` (PDF), `password` (opcional si solo hay restricciones de permisos) | Copia local desbloqueada (`pdf_base64`) sin alterar el archivo original |
| `POST` | `/detect-elements` | `file` (PDF), `page_index` (0-based) | Segmentos/celdas de tabla (`bbox`, `cell_bbox`, `align`, `bg_color`, fuente, tamaño) e imágenes/firmas (`xref`, `bbox`) |
| `POST` | `/apply-edits` | `file` (PDF), `edits_json` (arreglo de ediciones/eliminaciones) | PDF modificado preservando bordes/rellenos vectoriales de tablas Excel (`pdf_base64`) |
| `POST` | `/convert-to-pdf` | `file` (`.xlsx`, `.csv`, `.docx`, `.pptx`, imágenes, `.txt`/`.md`/`.html`), `orientation` | Conversión 100% local a PDF vectorial (`pdf_base64` + `page_count`) |
| `POST` | `/convert-from-pdf` | `file` (PDF), `target_format` (`xlsx` \| `docx` \| `png` \| `jpg` \| `txt` \| `md`), `dpi` | Exportación 100% local a Excel, Word, imágenes (PNG/JPG o ZIP), TXT o Markdown (`file_base64`) |

> **Uso legítimo de `/unlock`:** La función **Quitar contraseña / Desbloquear PDF** está pensada exclusivamente para **documentos propios o autorizados** cuya clave conoces, permitiéndote generar una copia desbloqueada local para editar o archivar sin convertir a Word ni perder el formato original. No realiza fuerza bruta ni evasión de contraseñas desconocidas.

---

## ¿Cómo abrir archivos `.pdf` con doble clic en Windows? (Ruta hacia App de Escritorio)

### ¿Por qué `iniciar-folio.bat` no sirve como "Abrir con..." para archivos `.pdf`?
`iniciar-folio.bat` es un **lanzador de servidores locales** (inicia Vite en `localhost:5173` y FastAPI en `127.0.0.1:8765`). Cuando haces doble clic en un `.pdf` en el Explorador de Windows usando *Abrir con*, Windows pasa la ruta física del archivo (`C:\ruta\archivo.pdf`) como argumento al programa. Un navegador web, por seguridad (sandbox), **no permite que una página web lea rutas arbitrarias del disco duro sin que el usuario seleccione o arrastre el archivo**.

En la versión web actual ya se incluye:
- **Protección global de drag-and-drop** en toda la ventana para que arrastrar y soltar un `.pdf` en cualquier parte abra el documento directamente en el **Visor** sin redirecciones del navegador.
- **Preparación de `window.launchQueue`** (File Handling API) para apertura directa cuando se instale como PWA o se integre en un contenedor de escritorio.

### Camino recomendado: Empaquetado nativo con Tauri v2 (sin romper `iniciar-folio`)
Para convertir FolioPDF Studio en un **ejecutable nativo de Windows (`.exe` / `.msi`)** que aparezca en *"Abrir con"* y abra cualquier `.pdf` con doble clic directamente en el modo **Visor**:

1. **Envolver el frontend actual con Tauri v2** (carpeta independiente `src-tauri/`, usando el mismo `npm run build` y sin tocar `iniciar-folio.bat` ni `iniciar-folio.sh`):
   - Tauri utiliza el WebView2 nativo de Windows (instalador ligero de ~10 MB, 100% open-source y sin nube).
2. **Declarar la asociación de archivos `.pdf`** en `tauri.conf.json` (`bundle.fileAssociations` con extensión `pdf` y MIME `application/pdf`).
3. **Leer el argumento de ruta en Rust** (`std::env::args()` / plugin `single-instance`), leer los bytes del `.pdf` de forma segura en el proceso nativo y enviarlos al frontend mediante un evento Tauri (`open-pdf-file`) que llama directamente a `ingestPdfBuffers(..., { replace: true })` en modo **Visor**.
4. **Opcionalmente empaquetar el motor Python** como *sidecar* (PyInstaller) o seguir conectándolo localmente en `127.0.0.1:8765` cuando se requiera OCR/compresión/edición existente.

---

## Roadmap

### Fase 1 — MVP Funcional (Completada)
- [x] Visor PDF HD con miniaturas, zoom, drag-and-drop y modo claro/oscuro.
- [x] Organizador de páginas (unir, dividir/extraer, reordenar, rotar, eliminar).
- [x] Texto, firma (canvas/PNG), marca de agua configurable y exportación local.

### Fase 2 — Edición Avanzada y Anotaciones (Completada)
- [x] Historial completo Deshacer / Rehacer (`Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z`).
- [x] Resaltador, rectángulo, elipse, línea, sellos rápidos, numeración/encabezados y editor de metadatos.

### Fase 3 — Motor Local Python + Herramientas Vectoriales tipo Illustrator (Completada)
- [x] Servicio local Python (`backend-pdf/`) con `GET /health`, `POST /ocr`, `POST /compress`, `POST /inspect` y `POST /unlock`.
- [x] Detección automática de PDFs protegidos con contraseña y modal **Quitar contraseña / Desbloquear PDF** (conservando 100% del formato original).
- [x] Indicador de conexión en vivo y modal integrado para ejecutar OCR, compresión e inspección y cargar resultados al editor.
- [x] Herramientas vectoriales ampliadas: flecha (`arrow`) y trazo libre (`freehand`) sobre PDF.
- [x] Selección múltiple (`Shift+Clic`), rotación de objetos, orden de capas (al frente / adelante / atrás / al fondo) y alineación/distribución rápida respecto a la página o entre objetos.
- [x] Rediseño ergonómico de interfaz: barra superior en dos niveles limpios (Documento/Vista + Herramientas agrupadas con Cortar/Copiar/Pegar), ajuste al ancho automático y panel derecho contextual colapsable optimizado para 1366×768 y 1920×1080.
- [x] Visor de alta nitidez HiDPI (`pdfRenderer.js` + `PdfPageCanvas` memorizado): supersampling real con `transform` nativo de PDF.js (hasta `3x` / 4096 px), doble buffer offscreen sin parpadeos y capa interactiva desacoplada para mantener textos pequeños y tablas nítidos en cualquier zoom.
- [x] Interacción directa pulida sobre el lienzo: capa SVG elevada sobre el overlay para seleccionar/arrastrar líneas, flechas y trazos libres; enfoque automático al insertar cuadros de texto; apertura automática del panel de propiedades y aislamiento de eventos al dibujar sobre objetos existentes.
- [x] Edición directa de contenido existente del PDF (**Editar existente**): detección de líneas de texto e imágenes/firmas embebidas mediante PyMuPDF (`POST /detect-elements`), edición/eliminación/reemplazo en vivo desde el panel derecho y aplicación limpia vía redacción + reinserción (`POST /apply-edits`).
- [x] Modo **Visor integrado** (`viewer` <-> `editor`): al abrir un PDF se muestra primero en un visor limpio sin redirecciones externas, con navegación, zoom, miniaturas opcionales y acciones directas de **Ir a edición**, **Compartir** (Web Share API con respaldo de descarga), **Descargar** e **Imprimir** (iframe oculto local).
- [x] **Modo Lienzo / Bloquear pantalla para firmar** (`SignatureModal.jsx`): cuaderno de firma amplio y proporcionado a la hoja (`16:10` centrado en pantalla bloqueada y `16:9` en el modal) con bloqueo de scroll, gestos y pull-to-refresh (`touch-action: none`, `overscroll-behavior: none`), modo **Deslizar sin pulsar** desactivado por defecto (activación 100% voluntaria desde el botón superior, tecla `D` o sosteniendo `Shift`) con corte automático tipo *"levantar el dedo y tocar en otro lado"* (`150 ms` de inactividad, salto de distancia `> 8%` / `56 px` y corte instantáneo por clic/toque), suavizado con curvas Bézier cuadráticas, `PointerEvent` + `setPointerCapture` y renderizado HiDPI (`devicePixelRatio`).
- [x] **Conversor Universal 100% Local (`convert_service.py` + `PythonEngineModal.jsx` + `DropzoneEmptyState.jsx`)**: convierte **Excel (`.xlsx`, `.csv`), Word (`.docx`), PowerPoint (`.pptx`), Imágenes (PNG/JPG/WEBP/BMP/TIFF) y TXT/MD/HTML a PDF** (con soporte automático de `.xls`/`.doc`/`.ppt` si LibreOffice está instalado) y exporta cualquier PDF a **Excel (`.xlsx`), Word (`.docx`), Imágenes (`PNG`/`JPG` o `.zip` multipágina), Texto (`.txt`) y Markdown (`.md`)**.
- [x] **Edición optimizada para PDFs provenientes de Excel (`edit_existing_service.py` + `PropertiesPanel.jsx`)**: detección individual de celdas mediante `page.find_tables()` y separación por huecos horizontales (sin unir columnas de una fila), redacción transparente (`fill=False`) con `PDF_REDACT_LINE_ART_NONE` que conserva 100% de bordes y rellenos de celda, alineación (`Izquierda`/`Centro`/`Derecha`) y autoajuste de fuente dentro de la celda para no invadir columnas vecinas.
