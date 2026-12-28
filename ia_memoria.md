# Memoria Técnica de Arquitectura — FolioPDF (`ia_memoria.md`)

> Este documento mantiene el registro vivo de la arquitectura, decisiones técnicas, librerías, archivos creados/modificados y estado del proyecto para garantizar continuidad entre sesiones de desarrollo.

---

## 1. Resumen del Proyecto
- **Nombre**: FolioPDF Studio
- **Objetivo**: Aplicación web/escritorio 100% local y open-source para visualización, organización, edición vectorial y procesamiento profundo de documentos PDF sin servicios pagos en la nube.
- **Estado Actual**: **Modo Visor Integrado (`viewer` <-> `editor`) + Edición de contenido existente + Visor HiDPI + Rediseño ergonómico + Arranque unificado + Desbloqueo completados y verificados**.
- **Entorno verificado**: Node.js `v24.19.0`, npm `v11.17.0`, Vite `v6.4.6`, Python `3.13.15`, Windows.

---

## 2. Decisiones Técnicas y de Arquitectura

### 2.1 Arquitectura Híbrida 100% Local (Cliente + Servicio Python en `127.0.0.1`)
- **Frontend autónomo**: Todas las operaciones de visualización (`pdfjs-dist` con worker offline), edición vectorial, organización, sellos, firmas, numeración, metadatos y exportación (`pdf-lib`) siguen ejecutándose 100% en el navegador sin requerir servidor.
- **Servicio local opcional (`backend-pdf/`, FastAPI + Uvicorn en `127.0.0.1:8765`)**:
  - Restringido a `127.0.0.1` con CORS limitado a los orígenes locales de Vite (`5173` / `4173`).
  - `GET /health`: verifica conectividad y disponibilidad de Tesseract OCR en `PATH`.
  - `POST /ocr`: acepta PDF o imagen (convierte imágenes a PDF vía Pillow), renderiza cada página con PyMuPDF al DPI solicitado, extrae texto y genera capa PDF buscable con `pytesseract.image_to_pdf_or_hocr(..., extension="pdf")`, ensamblando el PDF final con PyMuPDF.
  - `POST /compress`: recomprime imágenes embebidas según calidad (`low`/`medium`/`high`) y ejecuta `doc.tobytes(garbage=4, deflate=True, clean=True)` devolviendo métricas de ahorro y el PDF en base64.
  - `POST /inspect`: analiza palabras, fuentes únicas, imágenes embebidas y trazos vectoriales (`page.get_drawings()`) por página.
  - `POST /unlock`: quita cifrado o restricciones de permisos de PDFs propios/autorizados mediante `PyMuPDF` (`doc.authenticate(password)` + `doc.tobytes(encryption=fitz.PDF_ENCRYPT_NONE, garbage=3, deflate=True)`), devolviendo errores HTTP claros (`401` contraseña incorrecta o faltante, `400` PDF dañado) sin alterar el archivo original ni el formato.
- **Detección automática y UX de desbloqueo (`src/engine/pdfRenderer.js` + `src/components/UnlockPdfModal.jsx`)**:
  - `isPdfPasswordError(err)` intercepta `PasswordException` de `pdfjs-dist` al intentar abrir/unir un PDF protegido y abre automáticamente `UnlockPdfModal` precargado con ese archivo.
  - También accesible directamente desde `DropzoneEmptyState.jsx` y `TopToolbar.jsx`, con aviso explícito de uso legítimo para documentos propios o autorizados y opción inmediata de **Abrir en el editor** o **Descargar copia**.
- **Integración UI (`src/utils/pythonEngineClient.js` + `src/components/PythonEngineModal.jsx`)**:
  - Sondeo ligero de `/health` al iniciar y cada 15 s, mostrando estado en vivo (`Python OK` / `Python Off`) en `TopToolbar.jsx`.
  - Manejo claro cuando el servicio está desconectado (muestra comandos exactos de inicio local) y carga directa en el editor o descarga de los PDFs devueltos por OCR/Compresión.
- **Arranque local unificado (`scripts/dev-all.mjs`, `iniciar-folio.bat`, `iniciar-folio.sh`)**:
  - Orquestador Node ESM sin dependencias externas (`npm run dev:all` / `npm start`) que valida `package.json`, `node_modules/` y `backend-pdf/main.py`.
  - Detecta automáticamente `backend-pdf/.venv` (Windows y Unix) o el `python`/`python3` del sistema y verifica `fastapi`, `uvicorn` y `fitz` antes de lanzar `127.0.0.1:8765` junto con Vite (`localhost:5173`). Si falta Python o alguna librería, avisa claramente en español y continúa levantando el frontend.
  - Cierre limpio sin procesos huérfanos en `SIGINT`/`SIGTERM`/`exit` (`taskkill /PID ... /T /F` en Windows y `process.kill(-pid, 'SIGTERM')` en Unix). Puertos ajustables mediante `FOLIOPDF_WEB_PORT`, `FOLIOPDF_PY_HOST` y `FOLIOPDF_PY_PORT`.

### 2.2 Herramientas PDF tipo Illustrator (Capas, Selección Múltiple, Alineación y Vectores)
- **Z-Order / Orden de capas**: El orden de elementos en `docState.annotations` define directamente el orden de renderizado tanto en `PdfCanvasViewer.jsx` como en `pdfProcessor.js`. `handleReorderLayer` permite *Traer al frente*, *Adelante*, *Atrás* y *Enviar al fondo* con soporte completo de Undo/Redo.
- **Selección múltiple (`Shift+Clic`)**: `selectedAnnotationIds` almacena múltiples IDs en la página activa.
- **Alineación y distribución (`handleAlignSelected`)**:
  - Con 1 objeto seleccionado: alinea respecto a los márgenes de la página (`left`, `centerH`, `right`, `top`, `centerV`, `bottom`).
  - Con 2+ objetos seleccionados: alinea respecto a la caja envolvente de la selección; con 3+ habilita distribución equidistante (`distributeH`, `distributeV`).
  - Soporta de forma unificada cajas, líneas/flechas y trazos libres mediante `getAnnotationBounds` y `translateAnnotation`.
- **Nuevos tipos vectoriales y rotación de objetos**:
  - `arrow`: línea vectorial con punta de flecha calculada geométricamente tanto en SVG como en `pdf-lib` respetando rotaciones de página (`0°/90°/180°/270°`).
  - `freehand`: trazo libre normalizado (`points: [{ x, y }, ...]`), renderizado con `<polyline>` en SVG y exportado como segmentos vectoriales conectados en `pdf-lib`.
  - Rotación por objeto (`rotation`) en `rect`, `signature` y `stamp`, proyectada alrededor del centro visual antes de mapear con `visualToPdfPoint`.

### 2.3 Rediseño Ergonómico de Interfaz (Desktop 1366×768 y 1920×1080)
- **Barra superior en dos niveles (`src/components/TopToolbar.jsx`)**:
  - *Nivel 1 (Documento y Vista)*: Toggle de miniaturas, nombre de archivo con título completo en `title` (hover), Abrir/Unir PDF, navegación `< X / Y >`, controles de zoom + botón **Ajustar** (calcula zoom ideal según el ancho del lienzo), indicador compacto `Python OK / Python Off`, toggle de panel derecho, tema claro/oscuro y botón principal `Exportar`.
  - *Nivel 2 (Herramientas agrupadas)*: Historial (Deshacer/Rehacer), Contenido/Anotaciones (Seleccionar, Texto, menú desplegable **Formas** con Resaltador/Rectángulo/Elipse/Línea/Flecha/Trazo libre, Sello, Firmar, Numeración, Marca de agua), Páginas (Organizar, Dividir, Rotar) y Edición de objeto (Cortar `Ctrl+X`, Copiar `Ctrl+C`, Pegar `Ctrl+V` entre páginas, Duplicar, Eliminar).
- **Panel derecho contextual colapsable (`src/components/PropertiesPanel.jsx`)**:
  - Se colapsa/expande con el botón `PanelRight` (o `X`). Cuando hay un objeto seleccionado muestra propiedades de estilo, rotación, alineación y orden de capas; cuando no hay selección ofrece accesos rápidos a OCR Local, Comprimir PDF, Inspeccionar PDF, Desbloquear PDF y Metadatos del PDF.
- **Lienzo y miniaturas equilibrados**: Miniaturas en ancho cómodo `w-52`, zoom inicial `115%` para lectura cómoda de formularios y botón **Ajustar al ancho** conectado vía `fitWidthTrigger` en `PdfCanvasViewer.jsx`.

### 2.4 Renderizado HiDPI de Alta Nitidez y Cero Parpadeos (`src/engine/pdfRenderer.js` + `PdfCanvasViewer.jsx`)
- **Supersampling HiDPI real (`transform` nativo de PDF.js)**: En `renderPageToCanvas`, se calcula `rawDpr = Math.min(window.devicePixelRatio || 1, 3)` y se aplica supersampling mínimo (`Math.max(rawDpr, scale <= 1.5 ? 2 : 1.5)`) en el visor principal, protegido por un tope de `MAX_CANVAS_SIDE = 4096` px para evitar desbordes de memoria GPU. Se pasa `transform: [outputScale, 0, 0, outputScale, 0, 0]` directamente a `page.render(...)` con `intent: 'display'` para máxima definición de textos pequeños y bordes de tablas.
- **Doble buffer offscreen + cancelación por `WeakMap`**: El visor principal renderiza primero en un `<canvas>` offscreen y realiza un intercambio atómico al canvas visible al completar, eliminando destellos blancos al cambiar de zoom o página. `activeRenderTasks` (`WeakMap`) cancela cualquier renderizado previo en vuelo sobre el mismo canvas.
- **Aislamiento de la capa PDF (`PdfPageCanvas = React.memo`)**: El `<canvas>` base del PDF está aislado en un componente memorizado que solo depende de `pdfJsDoc`, `sourcePageIndex`, `rotation` y `zoom`, evitando re-renderizados redundantes al mover el ratón, seleccionar o editar anotaciones. Las miniaturas (`ThumbnailSidebar.jsx`, `PageOrganizerModal.jsx`) usan `{ highQuality: false, doubleBuffer: false }` para mantener agilidad.
- **Alineación exacta con exportación**: El contenedor del lienzo y la capa de anotaciones usan las dimensiones CSS redondeadas exactas (`Math.round(viewport.width/height)`) que coinciden 1:1 con las coordenadas normalizadas (`0..1`) exportadas por `pdfProcessor.js`.

### 2.5 Corrección de Capas Interactivas y Edición Directa sobre el Lienzo (`PdfCanvasViewer.jsx` + `App.jsx`)
- **Causa raíz 1 (Oclusión de capa SVG)**: El `<svg>` de líneas, flechas y trazos libres compartía `z-20` pero estaba en el DOM *antes* del `div` de `overlayRef` (`inset-0 z-20`), por lo que el overlay interceptaba todos los clics sobre trazos SVG. **Solución**: se ubicó el `<svg>` después del overlay con `z-30 pointer-events-none` y `<g>` con `pointer-events-auto` solo en modo `select`.
- **Causa raíz 2 (Dibujo sobre elementos previos)**: Al tener activa una herramienta de dibujo/texto, las cajas existentes seguían capturando `pointerDown`. **Solución**: se aplica `pointer-events-none` a objetos existentes mientras `activeTool !== 'select'`, permitiendo dibujar encima sin arrastrar elementos previos.
- **Causa raíz 3 (Edición inmediata y panel contextual)**: Al crear cuadros de texto no se enfocaba el `<textarea>`, y al crear texto/formas/sellos/firmas no se abría automáticamente `showRightPanel` si estaba colapsado o si estaba activo `showWatermarkPanel`. **Solución**: autoenfoque y selección de texto (`autoFocusTextId`), apertura automática del panel derecho al crear cualquier objeto, `onPointerDown` aislado en botones de eliminar y `touch-none` en elementos arrastrables.

### 2.6 Detección y Edición Directa de Contenido Existente del PDF (`edit_existing_service.py`)
- **`POST /detect-elements`**: Usa `page.get_text("dict")` (a granularidad de línea para máxima precisión en formularios y tablas) y `page.get_image_info(xrefs=True)` de PyMuPDF, devolviendo coordenadas normalizadas (`0..1`) sobre `page.rect` junto con fuente aproximada, tamaño, negrita, color y `xref`.
- **`POST /apply-edits`**: Agrupa modificaciones por página y ejecuta dos fases atómicas con PyMuPDF:
  1. Redacción limpia (`page.add_redact_annot` + `page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_PIXELS)`) cubriendo el `bbox` original con el color de fondo configurado (`#ffffff` por defecto) para remover el texto o los píxeles de la imagen/firma anterior sin dañar el resto de la página.
  2. Reinserción del texto editado (`page.insert_textbox` con fallback `insert_text`) con tipografía Base14 equivalente (`helv`/`hebo`/`tiro`/`tibo`/`cour`/`cobo`), tamaño y color, o inserción proporcional de la nueva firma/imagen (`page.insert_image(..., keep_proportion=True)`).
- **Flujo en Frontend**: Botón **Editar existente** en `TopToolbar.jsx`, recuadros interactivos con vista previa en vivo en `PdfCanvasViewer.jsx`, editor contextual de texto e imagen/firma (incluyendo reemplazo directo con `SignatureModal` o carga PNG/JPG) en `PropertiesPanel.jsx`, y botón **Aplicar (N)** (además de aplicación automática al exportar si quedaron cambios pendientes) que recarga el PDF actualizado preservando página y nitidez HiDPI.

### 2.7 Modo Visor Integrado (`viewer` <-> `editor`) y Acciones Directas (`ViewerToolbar.jsx` + `download.js`)
- **Flujo de apertura limpio**: Al cargar un nuevo PDF (`replace: true`), FolioPDF Studio entra en `viewMode = 'viewer'` directamente dentro de la app (sin abrir pestañas ni visores externos), mostrando `ViewerToolbar.jsx` con navegación de páginas, zoom, ajuste al ancho, miniaturas colapsables y las acciones **Imprimir**, **Descargar**, **Compartir** e **Ir a edición**.
- **Transición sin pérdida de contexto**: Alternar entre **Ir a edición** y **Visor** (`Eye` en `TopToolbar.jsx`) conserva el documento, la página actual, el zoom y todas las ediciones realizadas. En modo `viewer`, `PdfCanvasViewer.jsx` opera con `readOnly={true}` y oculta el panel derecho.
- **Acciones locales en `src/utils/download.js`**:
  - `printPdfBytes(pdfBytes)`: crea un `Blob` URL local en un `<iframe>` oculto, ejecuta `contentWindow.print()` y limpia el DOM y la URL sin redirigir la aplicación.
  - `sharePdfBytes(pdfBytes, filename)`: utiliza Web Share API (`navigator.share` con `files`) cuando el navegador lo soporta; si se cancela informa limpiamente y si el navegador de escritorio no lo soporta realiza una descarga de respaldo con notificación clara en español.

### 2.8 Apertura Segura sin Redirecciones y Ruta hacia Doble Clic `.pdf` en Windows
- **Protección global de Drag & Drop (`src/App.jsx`)**: Listeners globales `dragover`/`drop` sobre `window` impiden que el navegador navegue fuera de FolioPDF Studio si el usuario suelta un `.pdf` fuera del dropzone o del lienzo; en su lugar, carga el archivo directamente en modo **Visor**. `DropzoneEmptyState.jsx` y `PdfCanvasViewer.jsx` detienen la propagación (`stopPropagation`) para evitar dobles cargas, y en modo `viewer` soltar un PDF sobre el lienzo reemplaza el documento actual en vez de anexarlo.
- **Preparación para apertura por SO (`window.launchQueue`)**: `App.jsx` registra un consumidor de `launchQueue` (File Handling API) listo para abrir handles `.pdf` en modo **Visor**.
- **Decisión arquitectónica para doble clic `.pdf` en Windows**: Documentado en `README.md` por qué `iniciar-folio.bat` no sustituye una asociación nativa de archivos (sandbox del navegador) y la ruta recomendada con **Tauri v2** (`src-tauri/` + `fileAssociations` + lectura segura de bytes en Rust -> `ingestPdfBuffers` en modo Visor), manteniendo 100% compatible el flujo actual con `iniciar-folio.bat` / `iniciar-folio.sh`.

### 2.9 Modo Lienzo / Pantalla Bloqueada para Firmar (`src/components/SignatureModal.jsx`)
- **Bloqueo de pantalla y proporción cómoda tipo hoja (`isCanvasLocked`)**: Al activar **Modo lienzo / Bloquear pantalla**, el lienzo se despliega en un overlay de alto contraste (`z-[60]`) con un cuaderno blanco centrado y proporcionado a la hoja (`aspect-ratio: 16/10`, ancho fluido `min(100%, 64rem, calc((100vh - 8rem) * 1.6))`, mientras el modal normal usa `max-w-xl` y `16/9`), bloqueando `document.body.style.overflow = 'hidden'`, `overscrollBehavior = 'none'` y `userSelect = 'none'` junto con `touch-action: none` para impedir scroll, pull-to-refresh o selección accidental. Conserva intactos los controles `Color`, `Grosor`, `Deshacer`, `Limpiar`, `Listo / Salir de bloqueo` (`Esc`) y `Usar firma`.
- **Modo "Deslizar sin pulsar" desactivado por defecto (activación voluntaria) + corte automático (`hoverDrawEnabled` + `inactivityTimerRef`)**: Inicia siempre **desactivado** (`false`) tanto en el modal como al entrar en **Pantalla bloqueada para firmar**, evitando trazos accidentales; solo se activa a voluntad del usuario haciendo clic en el botón **Deslizar sin pulsar**, pulsando `D` o sosteniendo `Shift`. Cuando está activo, un temporizador corto de inactividad (`HOVER_IDLE_MS = 150 ms`) cierra automáticamente el trazo al detener el movimiento, y la detección combinada de salto de distancia (`> 8%` normalizado o `> 56 px` CSS) separa trazos al cambiar de ubicación sin dibujar líneas rectas entre segmentos. Además, cualquier clic o toque (`handlePointerDown`) corta de inmediato el trazo hover activo para iniciar un punto nuevo limpio. Se evitan `Espacio` y `Alt`, y todos los listeners (`keydown`, `keyup`, `blur`) y temporizadores se limpian al salir.
- **Trazos vectoriales suavizados + HiDPI (`devicePixelRatio`)**: Los trazos se almacenan normalizados (`0..1`) en `strokesRef` y se redibujan mediante curvas Bézier cuadráticas (`quadraticCurveTo` con puntos medios) usando `PointerEvent`, `setPointerCapture` y `getCoalescedEvents` cuando el navegador lo soporta. Al entrar/salir de pantalla completa o redimensionar, los trazos se re-renderizan sin pérdida a resolución nativa (`Math.min(window.devicePixelRatio || 1, 3)`), garantizando firmas nítidas y con fondo transparente tras el recorte automático (`trimCanvasToDataUrl`) al exportar con `pdf-lib`.

### 2.10 Conversor Universal Local (`convert_service.py`) y Edición de PDFs Provenientes de Excel (`edit_existing_service.py`)
- **Conversión bidireccional 100% local (`POST /convert-to-pdf` y `POST /convert-from-pdf`)**:
  - *Hacia PDF*: `openpyxl` (`.xlsx`, preservando hojas, celdas combinadas, colores, negritas, alineación y orientación horizontal automática cuando hay >= 6 columnas), `csv`, `python-docx` (`.docx` con párrafos, títulos, estilos y tablas), `python-pptx` (`.pptx` manteniendo relación de aspecto por diapositiva), `Pillow` (imágenes PNG/JPG/WEBP/BMP/TIFF) y `fitz.Story` (HTML/Markdown/TXT). Si LibreOffice (`soffice`) está instalado localmente, también soporta formatos heredados (`.xls`, `.doc`, `.ppt`, `.ods`, `.odt`, `.odp`).
  - *Desde PDF*: exportación a **Excel (`.xlsx`)** usando `page.find_tables()` (con respaldo por coordenadas Y/X cuando no hay bordes explícitos), **Word (`.docx`)** con títulos, párrafos, tablas e imágenes, **Imágenes (`PNG`/`JPG` o `.zip` multipágina)**, **Texto (`.txt`)** y **Markdown (`.md`)**.
  - *Integración UI*: pestaña principal **Convertir (Office / Más)** en `PythonEngineModal.jsx` (accesible también desde la pantalla de inicio `DropzoneEmptyState.jsx` y `PropertiesPanel.jsx`) más soporte directo de arrastrar y soltar archivos Office/imágenes para convertirlos y abrirlos al instante.
- **Edición fiel de PDFs cuyo archivo original era Excel (`edit_existing_service.py` + `PropertiesPanel.jsx`)**:
  - `detect_page_elements` combina `page.find_tables()` y separación de spans por hueco horizontal para detectar cada celda de Excel como elemento individual (`is_table_cell`, `cell_bbox`, `align`, `bg_color`), evitando que toda una fila quede pegada.
  - `apply_pdf_edits` aplica redacción transparente (`fill=False` cuando `preserve_bg=True`) junto con `graphics=fitz.PDF_REDACT_LINE_ART_NONE`, eliminando únicamente los caracteres del texto viejo sin borrar bordes ni rellenos vectoriales de las celdas. Al reinsertar el nuevo valor, respeta la alineación (`left`/`center`/`right`) y ajusta suavemente el tamaño de fuente dentro de `cell_bbox` para no invadir columnas vecinas.

---

## 3. Librerías Utilizadas (100% Open-Source)

| Capa | Librería | Propósito |
| :--- | :--- | :--- |
| Frontend | `react`, `react-dom`, `vite`, `tailwindcss`, `lucide-react` | UI profesional de escritorio |
| Frontend PDF | `pdfjs-dist` (`^4.10.38`), `pdf-lib` (`^1.17.1`) | Renderizado offline y edición vectorial/estructural |
| Backend Python | `fastapi`, `uvicorn[standard]`, `python-multipart` | API HTTP local ligera en `127.0.0.1:8765` |
| Backend PDF/OCR/Office | `pymupdf` (`fitz`), `pytesseract`, `Pillow`, `openpyxl`, `python-docx`, `python-pptx` (+ `Tesseract OCR`) | OCR, compresión, inspección, edición de tablas Excel y conversión Office/Imágenes <-> PDF |

---

## 4. Registro de Archivos Creados / Modificados (Fase 3)

| Archivo | Acción | Descripción |
| :--- | :--- | :--- |
| `backend-pdf/main.py` | Creado | Servidor FastAPI local con `/health`, `/ocr`, `/compress`, `/inspect` y CORS local |
| `backend-pdf/services/ocr_service.py` | Creado | Motor OCR local (PyMuPDF + Tesseract) con salida PDF buscable + texto |
| `backend-pdf/services/compress_service.py` | Creado | Compresión local configurable (`low`/`medium`/`high`) con PyMuPDF + Pillow |
| `backend-pdf/services/inspect_service.py` | Creado | Analizador de páginas, texto, fuentes, imágenes y vectores |
| `backend-pdf/services/unlock_service.py` | Creado | Servicio local PyMuPDF para quitar contraseña / restricciones de PDFs propios o autorizados |
| `backend-pdf/requirements.txt`, `backend-pdf/README_BACKEND.md` | Creados / Mod. | Dependencias Python, guía de Tesseract OCR y documentación de `/unlock` |
| `src/utils/pythonEngineClient.js` | Modificado | Cliente HTTP local (`/health`, `/ocr`, `/compress`, `/inspect`, `/unlock`) |
| `src/components/UnlockPdfModal.jsx` | Creado | Modal "Quitar contraseña / Desbloquear PDF" con validación, aviso de uso legítimo y apertura directa en editor |
| `src/engine/pdfRenderer.js` | Modificado | Detección `isPdfPasswordError` para `PasswordException` de `pdfjs-dist` |
| `src/components/DropzoneEmptyState.jsx` | Modificado | Acceso rápido "Desbloquear PDF" en pantalla inicial |
| `src/components/PythonEngineModal.jsx` | Creado | Interfaz para OCR, Compresión e Inspección con indicador y guía de arranque |
| `src/engine/pdfProcessor.js` | Modificado | Exportación de `arrow`, `freehand` y rotación en `rect` y `signature` respetando rotación de página |
| `src/components/TopToolbar.jsx` | Modificado | Herramientas Flecha y Trazo libre + indicador de estado `Python OK / Python Off` |
| `src/components/PdfCanvasViewer.jsx` | Modificado | Dibujo de flechas y trazos libres en SVG, selección múltiple `Shift+Clic`, rotación y z-order |
| `src/components/PropertiesPanel.jsx` | Modificado | Controles de alineación/distribución, orden de capas, rotación, flechas y trazos libres |
| `src/App.jsx` | Modificado | Estado `selectedAnnotationIds`, lógica de capas/alineación, health check Python y modal integrado |
| `scripts/dev-all.mjs` | Creado | Runner unificado Node ESM (sin dependencias extra) para iniciar Python + Vite con cierre limpio |
| `iniciar-folio.bat`, `iniciar-folio.sh` | Creados | Lanzadores locales para Windows y Unix/Git Bash con validación de estructura y Node |
| `package.json` | Modificado | Scripts unificados `dev:all` y `start` apuntando a `scripts/dev-all.mjs` |
| `src/components/TopToolbar.jsx` | Rediseñado | Barra superior en dos niveles limpios, menú Formas, Ajuste al ancho y Cortar/Copiar/Pegar |
| `src/components/PropertiesPanel.jsx` | Mejorado | Panel derecho colapsable con hub de accesos rápidos (OCR, Comprimir, Inspeccionar, Desbloquear, Metadatos) |
| `src/components/PdfCanvasViewer.jsx`, `ThumbnailSidebar.jsx`, `PythonEngineModal.jsx` | Ajustados | Cálculo de zoom Ajustar al ancho, pestaña inicial directa en PythonEngineModal y tarjetas limpias |
| `src/engine/pdfRenderer.js`, `src/components/PdfCanvasViewer.jsx`, `ThumbnailSidebar.jsx`, `PageOrganizerModal.jsx` | Optimizados | Renderizado HiDPI con supersampling, doble buffer offscreen, cancelación `WeakMap` y `PdfPageCanvas` memorizado |
| `src/components/PdfCanvasViewer.jsx`, `src/App.jsx` | Corregidos | Capa SVG interactiva (`z-30`), `pointer-events` por modo, autoenfoque de texto nuevo, apertura automática del panel derecho y aislamiento de botones |
| `backend-pdf/services/edit_existing_service.py`, `backend-pdf/main.py` | Creado / Mod. | Endpoints `POST /detect-elements` y `POST /apply-edits` con redacción limpia y reinserción PyMuPDF |
| `src/utils/pythonEngineClient.js`, `TopToolbar.jsx`, `PdfCanvasViewer.jsx`, `PropertiesPanel.jsx`, `App.jsx` | Modificados | Modo **Editar existente**, recuadros seleccionables, edición/eliminación/reemplazo en vivo y recarga tras aplicar cambios |
| `src/components/ViewerToolbar.jsx`, `src/utils/download.js`, `TopToolbar.jsx`, `PdfCanvasViewer.jsx`, `App.jsx` | Creado / Mod. | Modo Visor integrado (`viewer` <-> `editor`), `readOnly` en lienzo, imprimir en iframe oculto y compartir Web Share API con respaldo |
| `src/App.jsx`, `src/components/DropzoneEmptyState.jsx`, `src/components/PdfCanvasViewer.jsx` | Mejorados | Protección global de drag-and-drop sin redirecciones, apertura directa en Visor y consumidor `window.launchQueue` |
| `src/components/SignatureModal.jsx` | Mejorado | Modo Lienzo proporcionado (`16:10` / `16:9`), **Deslizar sin pulsar** desactivado por defecto (activación voluntaria por botón, `D` o `Shift`), corte automático (`150 ms`, salto `> 8%` / `56 px` y clic/toque), Bézier cuadrático y HiDPI |
| `backend-pdf/services/convert_service.py`, `backend-pdf/main.py`, `backend-pdf/requirements.txt` | Creado / Mod. | Conversor universal local (`POST /convert-to-pdf`, `POST /convert-from-pdf`) con `openpyxl`, `python-docx`, `python-pptx`, `Pillow` y `fitz.Story` |
| `backend-pdf/services/edit_existing_service.py` | Mejorado | Detección individual de celdas Excel/tablas (`find_tables()` + separación por huecos), preservación de bordes/rellenos (`PDF_REDACT_LINE_ART_NONE` + `fill=False`) y autoajuste dentro de la celda |
| `src/utils/pythonEngineClient.js`, `src/utils/download.js`, `PythonEngineModal.jsx`, `DropzoneEmptyState.jsx`, `PropertiesPanel.jsx`, `App.jsx` | Modificados | Pestaña **Convertir (Office / Más)**, drag-and-drop directo de Office/imágenes, descarga binaria multi-formato y controles de celda Excel (alineación y conservar fondo/bordes) |
| `README.md`, `ia_memoria.md`, `backend-pdf/README_BACKEND.md` | Modificados | Documentación del conversor universal local y edición optimizada de PDFs provenientes de Excel |

---

## 5. Estado Actual y Validaciones
- [x] `npm run build` exitoso (`dist/` compilado en `4.92 s` sin errores).
- [x] `python -m py_compile` exitoso en todos los módulos de `backend-pdf/`.
- [x] `README.md` e `ia_memoria.md` sincronizados con el estado real del repositorio.
