import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';

/**
 * Convierte color hexadecimal (#RRGGBB) a color RGB de pdf-lib.
 */
function hexToRgb(hex = '#111827') {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return rgb(
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0
  );
}

/**
 * Convierte un Data URL (PNG/JPEG) a Uint8Array sin depender de fetch().
 */
function dataUrlToUint8Array(dataUrl) {
  const [, base64] = dataUrl.split(',');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Devuelve las dimensiones visuales (vW, vH) y traduce una coordenada visual
 * (vx desde la izquierda, vy desde arriba) a coordenadas PDF (pdfX, pdfY)
 * considerando la rotación efectiva de la página (0, 90, 180, 270).
 */
function visualToPdfPoint(vx, vy, pageWidth, pageHeight, rotation) {
  const rot = ((rotation % 360) + 360) % 360;
  switch (rot) {
    case 90:
      return { x: vy, y: vx };
    case 180:
      return { x: pageWidth - vx, y: vy };
    case 270:
      return { x: pageWidth - vy, y: pageHeight - vx };
    case 0:
    default:
      return { x: vx, y: pageHeight - vy };
  }
}

function getVisualDimensions(pageWidth, pageHeight, rotation) {
  const rot = ((rotation % 360) + 360) % 360;
  if (rot === 90 || rot === 270) {
    return { vW: pageHeight, vH: pageWidth };
  }
  return { vW: pageWidth, vH: pageHeight };
}

/**
 * Mapea nombre de familia y negrita a fuentes estándar PDF embebibles sin archivos externos.
 */
async function resolveFont(pdfDoc, fontCache, fontFamily = 'Helvetica', bold = false) {
  const key = `${fontFamily}-${bold ? 'B' : 'R'}`;
  if (fontCache.has(key)) return fontCache.get(key);

  let stdFont = StandardFonts.Helvetica;
  if (fontFamily === 'TimesRoman') {
    stdFont = bold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman;
  } else if (fontFamily === 'Courier') {
    stdFont = bold ? StandardFonts.CourierBold : StandardFonts.Courier;
  } else {
    stdFont = bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
  }

  const embedded = await pdfDoc.embedFont(stdFont);
  fontCache.set(key, embedded);
  return embedded;
}

/**
 * Envuelve texto en múltiples líneas según un ancho máximo en puntos PDF.
 */
function wrapTextLines(text, font, fontSize, maxWidth) {
  const rawLines = (text || '').split(/\r?\n/);
  const result = [];

  for (const rawLine of rawLines) {
    if (!rawLine.trim()) {
      result.push('');
      continue;
    }

    const words = rawLine.split(' ');
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      let width = 0;
      try {
        width = font.widthOfTextAtSize(candidate, fontSize);
      } catch {
        width = candidate.length * fontSize * 0.55;
      }

      if (width > maxWidth && current) {
        result.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) result.push(current);
  }

  return result;
}

/**
 * Limpia caracteres fuera de WinAnsi para evitar excepciones con fuentes estándar de pdf-lib.
 */
function sanitizeWinAnsi(str = '') {
  return str
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '?');
}

/**
 * Lee los metadatos embebidos de un PDF usando pdf-lib.
 *
 * @param {Uint8Array} bytes
 * @returns {Promise<{ title: string, author: string, subject: string, keywords: string, creator: string }>}
 */
export async function readPdfMetadata(bytes) {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    return {
      title: doc.getTitle() || '',
      author: doc.getAuthor() || '',
      subject: doc.getSubject() || '',
      keywords: doc.getKeywords() || '',
      creator: doc.getCreator() || 'FolioPDF Studio',
    };
  } catch {
    return {
      title: '',
      author: '',
      subject: '',
      keywords: '',
      creator: 'FolioPDF Studio',
    };
  }
}

/**
 * Formatea una plantilla de encabezado o pie de página sustituyendo {n} y {total}.
 */
export function formatHeaderFooterText(template, pageNumber, totalPages) {
  if (!template) return '';
  return template
    .replace(/\{n\}/gi, String(pageNumber))
    .replace(/\{total\}/gi, String(totalPages));
}

/**
 * Genera el PDF final a partir del modelo virtual de páginas, archivos fuente,
 * anotaciones (text, signature, highlight, rect, ellipse, line, stamp),
 * marca de agua, encabezados/pies de página y metadatos.
 *
 * @param {Object} params
 * @param {Array} params.pages - Arreglo de páginas en orden final
 * @param {Object} params.sourceFiles - Mapa { [fileId]: { bytes: Uint8Array, name: string } }
 * @param {Array} params.annotations - Anotaciones
 * @param {Object|null} params.watermark - Configuración de marca de agua
 * @param {Object|null} params.headerFooter - Configuración de encabezados/pies y numeración
 * @param {Object|null} params.metadata - Metadatos del documento PDF
 * @returns {Promise<Uint8Array>}
 */
export async function buildExportPdf({
  pages,
  sourceFiles,
  annotations = [],
  watermark = null,
  headerFooter = null,
  metadata = null,
}) {
  if (!pages || pages.length === 0) {
    throw new Error('No hay páginas para exportar.');
  }

  const outDoc = await PDFDocument.create();
  outDoc.setProducer('FolioPDF Studio (Local Open-Source)');
  outDoc.setCreator(metadata?.creator?.trim() || 'FolioPDF Studio');
  if (metadata?.title?.trim()) outDoc.setTitle(metadata.title.trim());
  if (metadata?.author?.trim()) outDoc.setAuthor(metadata.author.trim());
  if (metadata?.subject?.trim()) outDoc.setSubject(metadata.subject.trim());
  if (metadata?.keywords?.trim()) {
    const kwList = metadata.keywords
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    if (kwList.length > 0) outDoc.setKeywords(kwList);
  }

  // Cargar cada PDF fuente una sola vez
  const loadedSources = new Map();
  const neededFileIds = new Set(pages.map((p) => p.fileId));
  for (const fileId of neededFileIds) {
    const src = sourceFiles[fileId];
    if (!src) continue;
    const pdfDoc = await PDFDocument.load(src.bytes, { ignoreEncryption: true });
    loadedSources.set(fileId, pdfDoc);
  }

  const fontCache = new Map();
  const imageCache = new Map();
  const totalExportPages = pages.length;

  for (let pageOrderIdx = 0; pageOrderIdx < pages.length; pageOrderIdx++) {
    const pageItem = pages[pageOrderIdx];
    const srcDoc = loadedSources.get(pageItem.fileId);
    if (!srcDoc) continue;

    const [copiedPage] = await outDoc.copyPages(srcDoc, [pageItem.sourcePageIndex]);
    const originalRotation = copiedPage.getRotation().angle || 0;
    const effectiveRotation = (((originalRotation + (pageItem.rotation || 0)) % 360) + 360) % 360;
    copiedPage.setRotation(degrees(effectiveRotation));

    outDoc.addPage(copiedPage);

    const { width: pageWidth, height: pageHeight } = copiedPage.getSize();
    const { vW, vH } = getVisualDimensions(pageWidth, pageHeight, effectiveRotation);

    // 1. Estampar Marca de Agua si está activa
    if (watermark && watermark.enabled && watermark.text && watermark.text.trim()) {
      const wmFont = await resolveFont(outDoc, fontCache, 'Helvetica', true);
      const wmText = sanitizeWinAnsi(watermark.text.trim());
      const wmSize = Math.max(10, Number(watermark.fontSize) || 48);
      const wmOpacity = Math.min(1, Math.max(0.05, Number(watermark.opacity) || 0.2));
      const wmColor = hexToRgb(watermark.color || '#6366f1');
      const userAngle = Number(watermark.angle) || -45;
      const pdfDrawAngle = effectiveRotation - userAngle;

      const textWidth = wmFont.widthOfTextAtSize(wmText, wmSize);

      if (watermark.mode === 'tiled') {
        const stepX = Math.max(textWidth + 80, vW / 2.2);
        const stepY = Math.max(wmSize * 3.5, vH / 3.2);

        for (let vy = stepY * 0.5; vy < vH; vy += stepY) {
          for (let vx = stepX * 0.45; vx < vW; vx += stepX) {
            const rad = (userAngle * Math.PI) / 180;
            const offsetVx = vx - (textWidth / 2) * Math.cos(rad);
            const offsetVy = vy - (textWidth / 2) * Math.sin(rad);
            const pt = visualToPdfPoint(offsetVx, offsetVy, pageWidth, pageHeight, effectiveRotation);

            copiedPage.drawText(wmText, {
              x: pt.x,
              y: pt.y,
              size: wmSize * 0.72,
              font: wmFont,
              color: wmColor,
              opacity: wmOpacity,
              rotate: degrees(pdfDrawAngle),
            });
          }
        }
      } else {
        // Centrado único
        const cx = vW / 2;
        const cy = vH / 2;
        const rad = (userAngle * Math.PI) / 180;
        const startVx = cx - (textWidth / 2) * Math.cos(rad);
        const startVy = cy - (textWidth / 2) * Math.sin(rad) + wmSize * 0.3;
        const pt = visualToPdfPoint(startVx, startVy, pageWidth, pageHeight, effectiveRotation);

        copiedPage.drawText(wmText, {
          x: pt.x,
          y: pt.y,
          size: wmSize,
          font: wmFont,
          color: wmColor,
          opacity: wmOpacity,
          rotate: degrees(pdfDrawAngle),
        });
      }
    }

    // 2. Estampar Anotaciones de esta página
    const pageAnnotations = annotations.filter((a) => a.pageUid === pageItem.uid);

    for (const ann of pageAnnotations) {
      if (ann.type === 'highlight') {
        const vx = ann.x * vW;
        const vy = ann.y * vH;
        const vw = Math.max(4, (ann.width || 0.2) * vW);
        const vh = Math.max(4, (ann.height || 0.04) * vH);
        const pt = visualToPdfPoint(vx, vy + vh, pageWidth, pageHeight, effectiveRotation);

        copiedPage.drawRectangle({
          x: pt.x,
          y: pt.y,
          width: vw,
          height: vh,
          color: hexToRgb(ann.color || '#fde047'),
          opacity: Math.min(1, Math.max(0.05, Number(ann.opacity) ?? 0.4)),
          rotate: degrees(effectiveRotation),
        });
      } else if (ann.type === 'rect') {
        const vx = ann.x * vW;
        const vy = ann.y * vH;
        const vw = Math.max(4, (ann.width || 0.2) * vW);
        const vh = Math.max(4, (ann.height || 0.12) * vH);
        const userAngle = Number(ann.rotation) || 0;
        const rad = (userAngle * Math.PI) / 180;
        const cx = vx + vw / 2;
        const cy = vy + vh / 2;
        const blVx = cx + (-vw / 2) * Math.cos(rad) - (vh / 2) * Math.sin(rad);
        const blVy = cy + (-vw / 2) * Math.sin(rad) + (vh / 2) * Math.cos(rad);
        const pt = visualToPdfPoint(blVx, blVy, pageWidth, pageHeight, effectiveRotation);
        const hasFill = ann.fillColor && ann.fillColor !== 'transparent';
        const op = Math.min(1, Math.max(0.05, Number(ann.opacity) ?? 1));

        copiedPage.drawRectangle({
          x: pt.x,
          y: pt.y,
          width: vw,
          height: vh,
          color: hasFill ? hexToRgb(ann.fillColor) : undefined,
          opacity: hasFill ? op : undefined,
          borderColor: hexToRgb(ann.strokeColor || '#ef4444'),
          borderWidth: Math.max(0.5, Number(ann.strokeWidth) || 2),
          borderOpacity: op,
          rotate: degrees(effectiveRotation - userAngle),
        });
      } else if (ann.type === 'ellipse') {
        const vx = ann.x * vW;
        const vy = ann.y * vH;
        const vw = Math.max(4, (ann.width || 0.2) * vW);
        const vh = Math.max(4, (ann.height || 0.12) * vH);
        const pt = visualToPdfPoint(
          vx + vw / 2,
          vy + vh / 2,
          pageWidth,
          pageHeight,
          effectiveRotation
        );
        const isSwapped = effectiveRotation === 90 || effectiveRotation === 270;
        const hasFill = ann.fillColor && ann.fillColor !== 'transparent';
        const op = Math.min(1, Math.max(0.05, Number(ann.opacity) ?? 1));

        copiedPage.drawEllipse({
          x: pt.x,
          y: pt.y,
          xScale: isSwapped ? vh / 2 : vw / 2,
          yScale: isSwapped ? vw / 2 : vh / 2,
          color: hasFill ? hexToRgb(ann.fillColor) : undefined,
          opacity: hasFill ? op : undefined,
          borderColor: hexToRgb(ann.strokeColor || '#2563eb'),
          borderWidth: Math.max(0.5, Number(ann.strokeWidth) || 2),
          borderOpacity: op,
        });
      } else if (ann.type === 'line' || ann.type === 'arrow') {
        const vx1 = ann.x1 * vW;
        const vy1 = ann.y1 * vH;
        const vx2 = ann.x2 * vW;
        const vy2 = ann.y2 * vH;
        const start = visualToPdfPoint(vx1, vy1, pageWidth, pageHeight, effectiveRotation);
        const end = visualToPdfPoint(vx2, vy2, pageWidth, pageHeight, effectiveRotation);
        const thickness = Math.max(0.5, Number(ann.strokeWidth) || 2.5);
        const strokeRgb = hexToRgb(ann.strokeColor || '#dc2626');
        const op = Math.min(1, Math.max(0.05, Number(ann.opacity) ?? 1));

        copiedPage.drawLine({
          start,
          end,
          thickness,
          color: strokeRgb,
          opacity: op,
        });

        // Punta de flecha vectorial si type === 'arrow'
        if (ann.type === 'arrow') {
          const angle = Math.atan2(vy2 - vy1, vx2 - vx1);
          const headLen = Math.max(10, thickness * 4.2);
          const spread = Math.PI / 6.5;

          const leftTip = visualToPdfPoint(
            vx2 - headLen * Math.cos(angle - spread),
            vy2 - headLen * Math.sin(angle - spread),
            pageWidth,
            pageHeight,
            effectiveRotation
          );
          const rightTip = visualToPdfPoint(
            vx2 - headLen * Math.cos(angle + spread),
            vy2 - headLen * Math.sin(angle + spread),
            pageWidth,
            pageHeight,
            effectiveRotation
          );

          copiedPage.drawLine({
            start: end,
            end: leftTip,
            thickness,
            color: strokeRgb,
            opacity: op,
          });
          copiedPage.drawLine({
            start: end,
            end: rightTip,
            thickness,
            color: strokeRgb,
            opacity: op,
          });
        }
      } else if (ann.type === 'freehand' && Array.isArray(ann.points) && ann.points.length >= 2) {
        const thickness = Math.max(0.5, Number(ann.strokeWidth) || 2.5);
        const strokeRgb = hexToRgb(ann.strokeColor || '#1d4ed8');
        const op = Math.min(1, Math.max(0.05, Number(ann.opacity) ?? 1));

        for (let i = 1; i < ann.points.length; i++) {
          const p0 = ann.points[i - 1];
          const p1 = ann.points[i];
          const start = visualToPdfPoint(
            p0.x * vW,
            p0.y * vH,
            pageWidth,
            pageHeight,
            effectiveRotation
          );
          const end = visualToPdfPoint(
            p1.x * vW,
            p1.y * vH,
            pageWidth,
            pageHeight,
            effectiveRotation
          );
          copiedPage.drawLine({
            start,
            end,
            thickness,
            color: strokeRgb,
            opacity: op,
          });
        }
      } else if (ann.type === 'stamp' && ann.label && ann.label.trim()) {
        const fontBold = await resolveFont(outDoc, fontCache, 'Helvetica', true);
        const fontReg = await resolveFont(outDoc, fontCache, 'Helvetica', false);
        const vw = Math.max(60, (ann.width || 0.26) * vW);
        const vh = Math.max(28, (ann.height || 0.09) * vH);
        const cx = ann.x * vW + vw / 2;
        const cy = ann.y * vH + vh / 2;
        const userAngle = Number(ann.rotation) || 0;
        const rad = (userAngle * Math.PI) / 180;
        const pdfAngle = effectiveRotation - userAngle;
        const stampColor = hexToRgb(ann.color || '#059669');
        const op = Math.min(1, Math.max(0.1, Number(ann.opacity) ?? 0.88));

        // Helper para rotar un desplazamiento local (lx, ly) respecto al centro del sello
        const rotatedPoint = (lx, ly) => {
          const rvx = cx + lx * Math.cos(rad) - ly * Math.sin(rad);
          const rvy = cy + lx * Math.sin(rad) + ly * Math.cos(rad);
          return visualToPdfPoint(rvx, rvy, pageWidth, pageHeight, effectiveRotation);
        };

        // Borde exterior
        const outerBl = rotatedPoint(-vw / 2, vh / 2);
        copiedPage.drawRectangle({
          x: outerBl.x,
          y: outerBl.y,
          width: vw,
          height: vh,
          borderColor: stampColor,
          borderWidth: 2.5,
          borderOpacity: op,
          rotate: degrees(pdfAngle),
        });

        // Borde interior sutil
        const pad = 3.5;
        const innerBl = rotatedPoint(-vw / 2 + pad, vh / 2 - pad);
        copiedPage.drawRectangle({
          x: innerBl.x,
          y: innerBl.y,
          width: Math.max(10, vw - pad * 2),
          height: Math.max(10, vh - pad * 2),
          borderColor: stampColor,
          borderWidth: 0.8,
          borderOpacity: op * 0.8,
          rotate: degrees(pdfAngle),
        });

        // Texto principal del sello ajustado al ancho
        const cleanLabel = sanitizeWinAnsi(ann.label.trim().toUpperCase());
        const hasSub = Boolean(ann.subtext && ann.subtext.trim());
        let labelSize = Math.min(vh * (hasSub ? 0.38 : 0.48), 28);
        let labelWidth = fontBold.widthOfTextAtSize(cleanLabel, labelSize);
        const maxLabelW = vw - 18;
        if (labelWidth > maxLabelW && labelWidth > 0) {
          labelSize = labelSize * (maxLabelW / labelWidth);
          labelWidth = fontBold.widthOfTextAtSize(cleanLabel, labelSize);
        }

        const labelLocalY = hasSub ? -vh * 0.05 : labelSize * 0.34;
        const labelPt = rotatedPoint(-labelWidth / 2, labelLocalY);
        copiedPage.drawText(cleanLabel, {
          x: labelPt.x,
          y: labelPt.y,
          size: Math.max(7, labelSize),
          font: fontBold,
          color: stampColor,
          opacity: op,
          rotate: degrees(pdfAngle),
        });

        // Subtexto / fecha opcional
        if (hasSub) {
          const cleanSub = sanitizeWinAnsi(ann.subtext.trim());
          const subSize = Math.max(6.5, Math.min(vh * 0.2, 11));
          const subWidth = fontReg.widthOfTextAtSize(cleanSub, subSize);
          const subPt = rotatedPoint(-subWidth / 2, vh * 0.28);
          copiedPage.drawText(cleanSub, {
            x: subPt.x,
            y: subPt.y,
            size: subSize,
            font: fontReg,
            color: stampColor,
            opacity: op * 0.9,
            rotate: degrees(pdfAngle),
          });
        }
      } else if (ann.type === 'text' && ann.text && ann.text.trim()) {
        const font = await resolveFont(outDoc, fontCache, ann.fontFamily, ann.bold);
        const fontSize = Math.max(8, Number(ann.fontSize) || 16);
        const lineHeight = fontSize * 1.25;
        const boxVx = ann.x * vW;
        const boxVy = ann.y * vH;
        const boxVw = Math.max(40, (ann.width || 0.25) * vW);

        const cleanText = sanitizeWinAnsi(ann.text);
        const lines = wrapTextLines(cleanText, font, fontSize, boxVw);

        // Fondo opcional (útil para cubrir texto previo o destacar)
        if (ann.backgroundColor && ann.backgroundColor !== 'transparent') {
          const boxHeight = Math.max(lines.length * lineHeight + 8, fontSize + 8);
          const bgPt = visualToPdfPoint(
            boxVx - 3,
            boxVy + boxHeight - 3,
            pageWidth,
            pageHeight,
            effectiveRotation
          );
          copiedPage.drawRectangle({
            x: bgPt.x,
            y: bgPt.y,
            width: boxVw + 6,
            height: boxHeight,
            color: hexToRgb(ann.backgroundColor),
            rotate: degrees(effectiveRotation),
          });
        }

        const textColor = hexToRgb(ann.color || '#111827');

        lines.forEach((line, idx) => {
          const lineVy = boxVy + fontSize + idx * lineHeight;
          const pt = visualToPdfPoint(boxVx, lineVy, pageWidth, pageHeight, effectiveRotation);
          copiedPage.drawText(line, {
            x: pt.x,
            y: pt.y,
            size: fontSize,
            font,
            color: textColor,
            rotate: degrees(effectiveRotation),
          });
        });
      } else if (ann.type === 'signature' && ann.dataUrl) {
        let embeddedImg = imageCache.get(ann.dataUrl);
        if (!embeddedImg) {
          const imgBytes = dataUrlToUint8Array(ann.dataUrl);
          if (ann.dataUrl.startsWith('data:image/jpeg') || ann.dataUrl.startsWith('data:image/jpg')) {
            embeddedImg = await outDoc.embedJpg(imgBytes);
          } else {
            embeddedImg = await outDoc.embedPng(imgBytes);
          }
          imageCache.set(ann.dataUrl, embeddedImg);
        }

        const drawW = (ann.width || 0.24) * vW;
        const drawH = (ann.height || 0.1) * vH;
        const userAngle = Number(ann.rotation) || 0;
        const rad = (userAngle * Math.PI) / 180;
        const cx = ann.x * vW + drawW / 2;
        const cy = ann.y * vH + drawH / 2;
        const blVx = cx + (-drawW / 2) * Math.cos(rad) - (drawH / 2) * Math.sin(rad);
        const blVy = cy + (-drawW / 2) * Math.sin(rad) + (drawH / 2) * Math.cos(rad);
        const pt = visualToPdfPoint(blVx, blVy, pageWidth, pageHeight, effectiveRotation);

        copiedPage.drawImage(embeddedImg, {
          x: pt.x,
          y: pt.y,
          width: drawW,
          height: drawH,
          rotate: degrees(effectiveRotation - userAngle),
        });
      }
    }

    // 3. Estampar Encabezado / Pie de Página y Numeración
    if (headerFooter && headerFooter.enabled) {
      const hfFont = await resolveFont(outDoc, fontCache, 'Helvetica', false);
      const hfSize = Math.max(7, Math.min(24, Number(headerFooter.fontSize) || 10));
      const hfMargin = Math.max(12, Math.min(100, Number(headerFooter.margin) || 28));
      const hfColor = hexToRgb(headerFooter.color || '#475569');
      const startNum = Number(headerFooter.startNumber) || 1;
      const currentNum = startNum + pageOrderIdx;

      const drawAlignedText = (rawText, isTop) => {
        const formatted = sanitizeWinAnsi(
          formatHeaderFooterText(rawText, currentNum, totalExportPages).trim()
        );
        if (!formatted) return;

        const textW = hfFont.widthOfTextAtSize(formatted, hfSize);
        let vx = hfMargin;
        if (headerFooter.align === 'center') {
          vx = (vW - textW) / 2;
        } else if (headerFooter.align === 'right') {
          vx = Math.max(hfMargin, vW - hfMargin - textW);
        }
        const vy = isTop ? hfMargin + hfSize * 0.8 : vH - hfMargin;
        const pt = visualToPdfPoint(vx, vy, pageWidth, pageHeight, effectiveRotation);

        copiedPage.drawText(formatted, {
          x: pt.x,
          y: pt.y,
          size: hfSize,
          font: hfFont,
          color: hfColor,
          rotate: degrees(effectiveRotation),
        });
      };

      if (headerFooter.position === 'top' || headerFooter.position === 'both') {
        drawAlignedText(headerFooter.headerText, true);
      }
      if (headerFooter.position === 'bottom' || headerFooter.position === 'both') {
        drawAlignedText(headerFooter.footerText, false);
      }
    }
  }

  return outDoc.save();
}

/**
 * Genera un PDF de demostración de 3 páginas 100% en cliente para probar
 * todas las herramientas sin necesidad de subir un archivo propio.
 */
export async function createSamplePdfBytes() {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const slides = [
    {
      title: 'FolioPDF Studio - Documento de Ejemplo',
      subtitle: 'Pagina 1 de 3 · Edicion y Gestion 100% Local',
      body: [
        'Este documento fue generado localmente en tu navegador.',
        '',
        'Puedes probar las funciones de la Fase 1 ahora mismo:',
        '- Reordenar, rotar o eliminar paginas desde la barra lateral o el Organizador.',
        '- Unir otro archivo PDF arrastrandolo sobre el lienzo.',
        '- Agregar cuadros de texto con la herramienta Texto.',
        '- Insertar tu firma dibujada o desde una imagen PNG.',
        '- Aplicar una marca de agua en modo centrado o mosaico.',
        '- Dividir/extraer rangos especificos o exportar el PDF final.',
      ],
    },
    {
      title: 'Seccion 2: Contrato y Zona de Firma',
      subtitle: 'Pagina 2 de 3 · Prueba la herramienta Firmar',
      body: [
        'Utiliza el boton "Firmar" en la barra superior para dibujar tu firma',
        'o cargar una imagen PNG con fondo transparente.',
        '',
        'Luego arrastrala sobre la linea inferior y ajusta su tamano.',
        '',
        '',
        'Firma del responsable: ______________________________________',
        'Fecha: ______________________',
      ],
    },
    {
      title: 'Seccion 3: Notas y Division de Rangos',
      subtitle: 'Pagina 3 de 3 · Prueba Dividir y Organizar',
      body: [
        'Abre "Dividir" en la barra superior y escribe por ejemplo "1-2" o "3"',
        'para exportar unicamente las paginas seleccionadas en un archivo aparte.',
        '',
        'Todo el procesamiento ocurre en tu equipo: tus documentos nunca salen',
        'de tu navegador.',
      ],
    },
  ];

  for (const slide of slides) {
    const page = doc.addPage([595.28, 841.89]); // A4
    const { width, height } = page.getSize();

    // Header band
    page.drawRectangle({
      x: 0,
      y: height - 110,
      width,
      height: 110,
      color: rgb(0.31, 0.27, 0.9),
    });

    page.drawText(slide.title, {
      x: 48,
      y: height - 58,
      size: 20,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    page.drawText(slide.subtitle, {
      x: 48,
      y: height - 84,
      size: 11,
      font: fontRegular,
      color: rgb(0.88, 0.9, 1),
    });

    let cursorY = height - 165;
    for (const line of slide.body) {
      if (line) {
        page.drawText(line, {
          x: 48,
          y: cursorY,
          size: 12,
          font: fontRegular,
          color: rgb(0.12, 0.16, 0.23),
        });
      }
      cursorY -= 24;
    }

    page.drawText('Generado localmente con FolioPDF Studio (Open-Source)', {
      x: 48,
      y: 40,
      size: 9,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.58),
    });
  }

  return doc.save();
}
