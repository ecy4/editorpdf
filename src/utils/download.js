/**
 * Utilidades de exportación, descarga, impresión y compartición local de PDFs
 * sin modificar el archivo original ni depender de servicios externos.
 */

function ensurePdfFilename(filename = 'documento-editado.pdf') {
  const trimmed = (filename || 'documento-editado.pdf').trim();
  return trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
}

/**
 * Descarga un archivo PDF generado en memoria sin modificar el archivo original.
 *
 * @param {Uint8Array} pdfBytes
 * @param {string} filename
 */
export function downloadPdfBytes(pdfBytes, filename = 'documento-editado.pdf') {
  const safeName = ensurePdfFilename(filename);
  downloadBinaryFile(pdfBytes, safeName, 'application/pdf');
}

/**
 * Descarga cualquier archivo binario generado localmente (Word, Excel, PNG/JPG, ZIP, TXT, MD).
 *
 * @param {Uint8Array} bytes
 * @param {string} filename
 * @param {string} mimeType
 */
export function downloadBinaryFile(
  bytes,
  filename = 'archivo',
  mimeType = 'application/octet-stream'
) {
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Imprime un PDF generado en memoria mediante un <iframe> oculto local,
 * sin redirigir la pestaña actual ni abrir servicios externos.
 *
 * @param {Uint8Array} pdfBytes
 * @returns {Promise<void>}
 */
export function printPdfBytes(pdfBytes) {
  return new Promise((resolve, reject) => {
    try {
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      iframe.style.pointerEvents = 'none';
      iframe.src = url;

      const cleanup = () => {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
          URL.revokeObjectURL(url);
        }, 60000);
      };

      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          cleanup();
          resolve();
        } catch (err) {
          cleanup();
          reject(err);
        }
      };

      iframe.onerror = () => {
        cleanup();
        reject(new Error('No se pudo cargar el documento para imprimir.'));
      };

      document.body.appendChild(iframe);
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Comparte el PDF usando Web Share API (navigator.share con files) si el navegador
 * lo soporta. Devuelve el estado de la operación para feedback claro al usuario.
 *
 * @param {Uint8Array} pdfBytes
 * @param {string} filename
 * @returns {Promise<{ status: 'shared' | 'cancelled' | 'unsupported' }>}
 */
export async function sharePdfBytes(pdfBytes, filename = 'documento.pdf') {
  const safeName = ensurePdfFilename(filename);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([pdfBytes], safeName, { type: 'application/pdf' });
    const shareData = {
      title: safeName,
      text: 'Documento PDF preparado localmente con FolioPDF Studio',
      files: [file],
    };

    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share(shareData);
        return { status: 'shared' };
      } catch (err) {
        if (err?.name === 'AbortError') {
          return { status: 'cancelled' };
        }
        return { status: 'unsupported' };
      }
    }
  }

  return { status: 'unsupported' };
}

/**
 * Formatea bytes a texto legible (KB, MB).
 */
export function formatFileSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
