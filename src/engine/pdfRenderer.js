import * as pdfjsLib from 'pdfjs-dist';

// Configuración 100% local del Worker de PDF.js (sin CDNs externos)
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

// Registro por canvas para cancelar renderizados en curso y evitar colisiones
const activeRenderTasks = new WeakMap();

// Límite seguro de dimensión de backing store para evitar desbordar memoria GPU
const MAX_CANVAS_SIDE = 4096;

/**
 * Detecta si un error lanzado por pdfjs-dist corresponde a un PDF protegido con contraseña.
 */
export function isPdfPasswordError(err) {
  if (!err) return false;
  return (
    err.name === 'PasswordException' ||
    err.code === pdfjsLib.PasswordResponses.NEED_PASSWORD ||
    err.code === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD
  );
}

/**
 * Carga un documento PDF en pdf.js usando una copia del Uint8Array
 * para evitar que el ArrayBuffer original sea transferido/desprendido al Worker.
 *
 * @param {Uint8Array} bytes
 * @param {string} [password]
 * @returns {Promise<import('pdfjs-dist').PDFDocumentProxy>}
 */
export async function loadPdfForViewing(bytes, password) {
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    cMapPacked: true,
    ...(password ? { password } : {}),
  });
  return loadingTask.promise;
}

/**
 * Cancela cualquier tarea de renderizado pendiente asociada a un canvas.
 */
export function cancelCanvasRender(canvas) {
  if (!canvas) return;
  const prev = activeRenderTasks.get(canvas);
  if (prev) {
    try {
      prev.cancel();
    } catch {
      // Ya finalizada
    }
    activeRenderTasks.delete(canvas);
  }
}

/**
 * Renderiza una página específica en un elemento <canvas> con nitidez HiDPI real,
 * supersampling inteligente (para textos pequeños y bordes finos en pantallas 1x/2x/3x)
 * y doble buffer offscreen para evitar parpadeos al cambiar de zoom o página.
 *
 * @param {import('pdfjs-dist').PDFDocumentProxy} pdfJsDoc
 * @param {number} pageIndex0Based
 * @param {HTMLCanvasElement} canvas
 * @param {number} scale
 * @param {number} extraRotation
 * @param {{ highQuality?: boolean, doubleBuffer?: boolean }} [options]
 * @returns {Promise<{ width: number, height: number, baseWidth: number, baseHeight: number, totalRotation: number, outputScale: number }>}
 */
export async function renderPageToCanvas(
  pdfJsDoc,
  pageIndex0Based,
  canvas,
  scale = 1,
  extraRotation = 0,
  options = {}
) {
  const { highQuality = true, doubleBuffer = true } = options;

  cancelCanvasRender(canvas);

  const page = await pdfJsDoc.getPage(pageIndex0Based + 1);
  const totalRotation = (((page.rotate || 0) + extraRotation) % 360 + 360) % 360;

  const baseViewport = page.getViewport({ scale: 1, rotation: totalRotation });
  const viewport = page.getViewport({ scale, rotation: totalRotation });

  const cssWidth = Math.max(1, Math.round(viewport.width));
  const cssHeight = Math.max(1, Math.round(viewport.height));

  // Calcular factor de resolución física (HiDPI + supersampling para textos pequeños)
  const rawDpr = Math.min(window.devicePixelRatio || 1, 3);
  let outputScale = highQuality
    ? Math.max(rawDpr, scale <= 1.5 ? 2 : 1.5)
    : Math.min(rawDpr, 1.5);

  // Proteger límite máximo de textura/canvas para evitar fallos en zoom alto
  const maxSideAtScale = Math.max(cssWidth * outputScale, cssHeight * outputScale);
  if (maxSideAtScale > MAX_CANVAS_SIDE) {
    outputScale = Math.max(1, MAX_CANVAS_SIDE / Math.max(cssWidth, cssHeight));
  }

  const backingWidth = Math.max(1, Math.round(cssWidth * outputScale));
  const backingHeight = Math.max(1, Math.round(cssHeight * outputScale));

  const targetCanvas = doubleBuffer ? document.createElement('canvas') : canvas;
  targetCanvas.width = backingWidth;
  targetCanvas.height = backingHeight;

  const targetCtx = targetCanvas.getContext('2d', { alpha: false });
  targetCtx.fillStyle = '#ffffff';
  targetCtx.fillRect(0, 0, backingWidth, backingHeight);

  const transform =
    outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;

  const renderTask = page.render({
    canvasContext: targetCtx,
    viewport,
    transform,
    intent: 'display',
  });

  activeRenderTasks.set(canvas, renderTask);

  try {
    await renderTask.promise;
  } finally {
    if (activeRenderTasks.get(canvas) === renderTask) {
      activeRenderTasks.delete(canvas);
    }
  }

  // Intercambio atómico desde offscreen al canvas visible (cero parpadeos)
  if (doubleBuffer) {
    canvas.width = backingWidth;
    canvas.height = backingHeight;
    const visibleCtx = canvas.getContext('2d', { alpha: false });
    visibleCtx.imageSmoothingEnabled = true;
    visibleCtx.imageSmoothingQuality = 'high';
    visibleCtx.drawImage(targetCanvas, 0, 0);
  }

  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;

  return {
    width: cssWidth,
    height: cssHeight,
    baseWidth: baseViewport.width,
    baseHeight: baseViewport.height,
    totalRotation,
    outputScale,
  };
}
