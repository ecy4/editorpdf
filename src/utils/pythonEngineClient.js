/**
 * Cliente HTTP local para comunicarse con el motor Python de FolioPDF Studio
 * (por defecto en http://127.0.0.1:8765).
 */

export const DEFAULT_PYTHON_ENGINE_URL = 'http://127.0.0.1:8765';

export const CONVERTIBLE_TO_PDF_EXTENSIONS = [
  '.xlsx',
  '.xls',
  '.csv',
  '.docx',
  '.doc',
  '.pptx',
  '.ppt',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.bmp',
  '.tif',
  '.tiff',
  '.txt',
  '.md',
  '.html',
  '.htm',
];

export function isConvertibleToPdfFile(file) {
  const name = (file?.name || '').toLowerCase();
  return CONVERTIBLE_TO_PDF_EXTENSIONS.some((ext) => name.endsWith(ext));
}

export function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function checkPythonEngineHealth(baseUrl = DEFAULT_PYTHON_ENGINE_URL) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: controller.signal });
    if (!res.ok) return { connected: false, tesseract: false, tesseractVersion: null };
    const data = await res.json();
    return {
      connected: data?.status === 'ok',
      tesseract: Boolean(data?.tesseract),
      tesseractVersion: data?.tesseract_version || null,
      converters: data?.converters || null,
    };
  } catch {
    return { connected: false, tesseract: false, tesseractVersion: null };
  } finally {
    clearTimeout(timeout);
  }
}

export async function requestLocalOcr(
  fileBlob,
  filename,
  { lang = 'spa+eng', dpi = 200, baseUrl = DEFAULT_PYTHON_ENGINE_URL } = {}
) {
  const form = new FormData();
  form.append('file', fileBlob, filename);
  form.append('lang', lang);
  form.append('dpi', String(dpi));

  const res = await fetch(`${baseUrl}/ocr`, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error HTTP ${res.status} al ejecutar OCR.`);
  }
  return data;
}

export async function requestLocalCompress(
  pdfBlob,
  filename,
  { quality = 'medium', baseUrl = DEFAULT_PYTHON_ENGINE_URL } = {}
) {
  const form = new FormData();
  form.append('file', pdfBlob, filename);
  form.append('quality', quality);

  const res = await fetch(`${baseUrl}/compress`, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error HTTP ${res.status} al comprimir PDF.`);
  }
  return data;
}

export async function requestLocalInspect(
  pdfBlob,
  filename,
  { baseUrl = DEFAULT_PYTHON_ENGINE_URL } = {}
) {
  const form = new FormData();
  form.append('file', pdfBlob, filename);

  const res = await fetch(`${baseUrl}/inspect`, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error HTTP ${res.status} al inspeccionar PDF.`);
  }
  return data;
}

export async function requestLocalUnlock(
  pdfBlob,
  filename,
  { password = '', baseUrl = DEFAULT_PYTHON_ENGINE_URL } = {}
) {
  const form = new FormData();
  form.append('file', pdfBlob, filename);
  form.append('password', password);

  let res;
  try {
    res = await fetch(`${baseUrl}/unlock`, { method: 'POST', body: form });
  } catch {
    throw new Error(
      'No se pudo conectar con el motor local Python (127.0.0.1:8765). Inicia el servicio e inténtalo de nuevo.'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.detail || `Error HTTP ${res.status} al desbloquear el PDF.`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function requestDetectElements(
  pdfBlob,
  filename,
  pageIndex = 0,
  { baseUrl = DEFAULT_PYTHON_ENGINE_URL } = {}
) {
  const form = new FormData();
  form.append('file', pdfBlob, filename);
  form.append('page_index', String(pageIndex));

  let res;
  try {
    res = await fetch(`${baseUrl}/detect-elements`, { method: 'POST', body: form });
  } catch {
    throw new Error(
      'No se pudo conectar con el motor local Python (127.0.0.1:8765). Inicia iniciar-folio.bat para editar contenido existente.'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error HTTP ${res.status} al detectar elementos.`);
  }
  return data;
}

export async function requestApplyEdits(
  pdfBlob,
  filename,
  edits = [],
  { baseUrl = DEFAULT_PYTHON_ENGINE_URL } = {}
) {
  const form = new FormData();
  form.append('file', pdfBlob, filename);
  form.append('edits_json', JSON.stringify(edits));

  let res;
  try {
    res = await fetch(`${baseUrl}/apply-edits`, { method: 'POST', body: form });
  } catch {
    throw new Error(
      'No se pudo conectar con el motor local Python (127.0.0.1:8765) para aplicar los cambios.'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error HTTP ${res.status} al aplicar ediciones.`);
  }
  return data;
}

export async function requestConvertToPdf(
  fileBlob,
  filename,
  { orientation = 'auto', baseUrl = DEFAULT_PYTHON_ENGINE_URL } = {}
) {
  const form = new FormData();
  form.append('file', fileBlob, filename);
  form.append('orientation', orientation);

  let res;
  try {
    res = await fetch(`${baseUrl}/convert-to-pdf`, { method: 'POST', body: form });
  } catch {
    throw new Error(
      'No se pudo conectar con el motor local Python (127.0.0.1:8765). Inicia iniciar-folio.bat para convertir Excel, Word y otros archivos.'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error HTTP ${res.status} al convertir el archivo a PDF.`);
  }
  return data;
}

export async function requestConvertFromPdf(
  pdfBlob,
  filename,
  { targetFormat = 'docx', dpi = 200, baseUrl = DEFAULT_PYTHON_ENGINE_URL } = {}
) {
  const form = new FormData();
  form.append('file', pdfBlob, filename);
  form.append('target_format', targetFormat);
  form.append('dpi', String(dpi));

  let res;
  try {
    res = await fetch(`${baseUrl}/convert-from-pdf`, { method: 'POST', body: form });
  } catch {
    throw new Error(
      'No se pudo conectar con el motor local Python (127.0.0.1:8765) para exportar el PDF.'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error HTTP ${res.status} al convertir el PDF.`);
  }
  return data;
}
