import React, { useEffect, useRef, useState, memo } from 'react';
import { Trash2, Move, FilePlus2 } from 'lucide-react';
import { renderPageToCanvas, cancelCanvasRender } from '../engine/pdfRenderer';
import { formatHeaderFooterText } from '../engine/pdfProcessor';

const FONT_CSS_MAP = {
  Helvetica: 'Helvetica, Arial, sans-serif',
  TimesRoman: '"Times New Roman", Times, serif',
  Courier: '"Courier New", Courier, monospace',
};

const DRAW_TOOLS = ['highlight', 'rect', 'ellipse', 'line', 'arrow', 'freehand'];

const TOOL_HINTS = {
  text: 'Haz clic en la página para insertar un cuadro de texto',
  highlight: 'Arrastra sobre la página para resaltar un área',
  rect: 'Arrastra sobre la página para dibujar un rectángulo',
  ellipse: 'Arrastra sobre la página para dibujar una elipse',
  line: 'Arrastra sobre la página para trazar una línea',
  arrow: 'Arrastra sobre la página para trazar una flecha',
  freehand: 'Arrastra libremente sobre la página para dibujar un trazo',
};

function getArrowHeadPoints(x1, y1, x2, y2, strokeWidth) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLen = Math.max(10, strokeWidth * 4.2);
  const spread = Math.PI / 6.5;
  const lx = x2 - headLen * Math.cos(angle - spread);
  const ly = y2 - headLen * Math.sin(angle - spread);
  const rx = x2 - headLen * Math.cos(angle + spread);
  const ry = y2 - headLen * Math.sin(angle + spread);
  return `${lx},${ly} ${x2},${y2} ${rx},${ry}`;
}

/**
 * Capa base aislada del PDF (<canvas>).
 * Memorizada para evitar re-renderizados o parpadeos al mover/seleccionar anotaciones.
 */
const PdfPageCanvas = memo(function PdfPageCanvas({
  pdfJsDoc,
  sourcePageIndex,
  rotation,
  zoom,
  onDimensionsChange,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;

    async function render() {
      if (!pdfJsDoc || sourcePageIndex == null || !canvas) return;
      try {
        const dims = await renderPageToCanvas(
          pdfJsDoc,
          sourcePageIndex,
          canvas,
          zoom,
          rotation,
          { highQuality: true, doubleBuffer: true }
        );
        if (active) {
          onDimensionsChange(dims);
        }
      } catch {
        // Ignorar cancelaciones al cambiar zoom o página rápidamente
      }
    }

    render();
    return () => {
      active = false;
      cancelCanvasRender(canvas);
    };
  }, [pdfJsDoc, sourcePageIndex, rotation, zoom, onDimensionsChange]);

  return <canvas ref={canvasRef} className="block select-none pointer-events-none" />;
});

export default function PdfCanvasViewer({
  page,
  pageIndex,
  totalPages,
  sourceFile,
  zoom,
  fitWidthTrigger = 0,
  onComputedFitZoom,
  activeTool,
  annotations,
  selectedAnnotationIds = [],
  onSelectAnnotation,
  onAddTextAnnotation,
  onAddShapeAnnotation,
  onBeginTransaction,
  onUpdateAnnotation,
  onDeleteAnnotation,
  watermark,
  headerFooter,
  onDropFiles,
  editExistingMode = false,
  detectedElements = [],
  pendingEdits = {},
  selectedDetectedId = null,
  onSelectDetectedElement,
  readOnly = false,
}) {
  const containerRef = useRef(null);
  const overlayRef = useRef(null);
  const [pageDims, setPageDims] = useState({ width: 0, height: 0, baseWidth: 595, baseHeight: 842 });
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [draftShape, setDraftShape] = useState(null);
  const prevAnnotationIdsRef = useRef(new Set());
  const [autoFocusTextId, setAutoFocusTextId] = useState(null);

  // Detectar cuadros de texto recién creados para enfocar automáticamente el cursor
  useEffect(() => {
    const prevSet = prevAnnotationIdsRef.current;
    const newlyAddedText = annotations.find(
      (a) => a.type === 'text' && a.pageUid === page?.uid && !prevSet.has(a.id)
    );
    if (newlyAddedText) {
      setAutoFocusTextId(newlyAddedText.id);
    }
    prevAnnotationIdsRef.current = new Set(annotations.map((a) => a.id));
  }, [annotations, page?.uid]);

  // Calcular zoom "Ajustar al ancho" cuando el usuario pulsa el botón
  useEffect(() => {
    if (!fitWidthTrigger || !containerRef.current || !pageDims.baseWidth) return;
    const available = containerRef.current.clientWidth - 64;
    if (available > 120) {
      const ideal = Math.min(2.2, Math.max(0.5, Number((available / pageDims.baseWidth).toFixed(2))));
      onComputedFitZoom?.(ideal);
    }
  }, [fitWidthTrigger, pageDims.baseWidth, onComputedFitZoom]);

  const handleOverlayPointerDown = (e) => {
    if (readOnly) return;
    if (e.target !== overlayRef.current) return;
    if (pageDims.width <= 0 || pageDims.height <= 0) return;

    const rect = overlayRef.current.getBoundingClientRect();
    const startX = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const startY = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    if (activeTool === 'text') {
      e.preventDefault();
      onAddTextAnnotation(
        page.uid,
        Math.min(0.8, Math.max(0.02, startX)),
        Math.min(0.9, Math.max(0.02, startY))
      );
      return;
    }

    if (activeTool === 'freehand') {
      e.preventDefault();
      const pts = [{ x: startX, y: startY }];
      setDraftShape({ type: 'freehand', points: pts });

      const handleMove = (moveEvent) => {
        const curX = Math.min(1, Math.max(0, (moveEvent.clientX - rect.left) / rect.width));
        const curY = Math.min(1, Math.max(0, (moveEvent.clientY - rect.top) / rect.height));
        const last = pts[pts.length - 1];
        if (Math.hypot(curX - last.x, curY - last.y) >= 0.003) {
          pts.push({ x: curX, y: curY });
          setDraftShape({ type: 'freehand', points: [...pts] });
        }
      };

      const handleUp = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        setDraftShape(null);
        if (pts.length >= 2) {
          onAddShapeAnnotation(page.uid, 'freehand', { points: pts });
        }
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      return;
    }

    if (DRAW_TOOLS.includes(activeTool)) {
      e.preventDefault();
      const toolType = activeTool;
      let latest = { x1: startX, y1: startY, x2: startX, y2: startY };
      setDraftShape({ type: toolType, ...latest });

      const handleMove = (moveEvent) => {
        const curX = Math.min(1, Math.max(0, (moveEvent.clientX - rect.left) / rect.width));
        const curY = Math.min(1, Math.max(0, (moveEvent.clientY - rect.top) / rect.height));
        latest = { x1: startX, y1: startY, x2: curX, y2: curY };
        setDraftShape({ type: toolType, ...latest });
      };

      const handleUp = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        setDraftShape(null);

        const dx = Math.abs(latest.x2 - latest.x1);
        const dy = Math.abs(latest.y2 - latest.y1);

        if (toolType === 'line' || toolType === 'arrow') {
          const x2 = dx < 0.015 && dy < 0.015 ? Math.min(0.95, startX + 0.2) : latest.x2;
          const y2 = dx < 0.015 && dy < 0.015 ? startY : latest.y2;
          onAddShapeAnnotation(page.uid, toolType, { x1: startX, y1: startY, x2, y2 });
        } else {
          const x = Math.min(latest.x1, latest.x2);
          const y = Math.min(latest.y1, latest.y2);
          const width =
            dx < 0.015 ? (toolType === 'highlight' ? 0.26 : 0.2) : Math.max(0.02, dx);
          const height =
            dy < 0.015 ? (toolType === 'highlight' ? 0.035 : 0.12) : Math.max(0.015, dy);
          onAddShapeAnnotation(page.uid, toolType, {
            x: Math.min(x, 1 - width),
            y: Math.min(y, 1 - height),
            width,
            height,
          });
        }
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      return;
    }

    onSelectAnnotation(null, false);
  };

  // Drag box annotation
  const startDragAnnotation = (e, ann) => {
    e.stopPropagation();
    onSelectAnnotation(ann.id, e.shiftKey);
    if (e.shiftKey) return;
    onBeginTransaction();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = ann.x;
    const origY = ann.y;
    const w = pageDims.width || 1;
    const h = pageDims.height || 1;

    const handleMove = (moveEvent) => {
      const dx = (moveEvent.clientX - startClientX) / w;
      const dy = (moveEvent.clientY - startClientY) / h;
      const nextX = Math.min(Math.max(0, origX + dx), 1 - (ann.width || 0.06));
      const nextY = Math.min(Math.max(0, origY + dy), 1 - (ann.height || 0.03));
      onUpdateAnnotation(ann.id, { x: nextX, y: nextY }, { recordHistory: false });
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  // Drag line / arrow or endpoints
  const startDragLine = (e, ann, mode = 'move') => {
    e.stopPropagation();
    e.preventDefault();
    onSelectAnnotation(ann.id, e.shiftKey);
    if (e.shiftKey) return;
    onBeginTransaction();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const { x1, y1, x2, y2 } = ann;
    const w = pageDims.width || 1;
    const h = pageDims.height || 1;

    const handleMove = (moveEvent) => {
      const dx = (moveEvent.clientX - startClientX) / w;
      const dy = (moveEvent.clientY - startClientY) / h;
      const clamp = (v) => Math.min(1, Math.max(0, v));

      if (mode === 'p1') {
        onUpdateAnnotation(ann.id, { x1: clamp(x1 + dx), y1: clamp(y1 + dy) }, { recordHistory: false });
      } else if (mode === 'p2') {
        onUpdateAnnotation(ann.id, { x2: clamp(x2 + dx), y2: clamp(y2 + dy) }, { recordHistory: false });
      } else {
        onUpdateAnnotation(
          ann.id,
          { x1: clamp(x1 + dx), y1: clamp(y1 + dy), x2: clamp(x2 + dx), y2: clamp(y2 + dy) },
          { recordHistory: false }
        );
      }
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  // Drag freehand path
  const startDragFreehand = (e, ann) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectAnnotation(ann.id, e.shiftKey);
    if (e.shiftKey) return;
    onBeginTransaction();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origPoints = ann.points || [];
    const w = pageDims.width || 1;
    const h = pageDims.height || 1;

    const handleMove = (moveEvent) => {
      const dx = (moveEvent.clientX - startClientX) / w;
      const dy = (moveEvent.clientY - startClientY) / h;
      const moved = origPoints.map((p) => ({
        x: Math.min(1, Math.max(0, p.x + dx)),
        y: Math.min(1, Math.max(0, p.y + dy)),
      }));
      onUpdateAnnotation(ann.id, { points: moved }, { recordHistory: false });
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  // Resize box annotations
  const startResizeAnnotation = (e, ann) => {
    e.stopPropagation();
    e.preventDefault();
    onBeginTransaction();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origW = ann.width || 0.25;
    const origH = ann.height || 0.1;
    const aspectRatio = origH / origW;
    const w = pageDims.width || 1;
    const h = pageDims.height || 1;

    const handleMove = (moveEvent) => {
      const dx = (moveEvent.clientX - startClientX) / w;
      const dy = (moveEvent.clientY - startClientY) / h;
      const nextW = Math.min(1 - ann.x, Math.max(0.03, origW + dx));

      if (ann.type === 'signature') {
        const nextH = Math.min(1 - ann.y, Math.max(0.025, nextW * aspectRatio));
        onUpdateAnnotation(ann.id, { width: nextW, height: nextH }, { recordHistory: false });
      } else if (ann.type === 'text') {
        onUpdateAnnotation(ann.id, { width: Math.max(0.08, nextW) }, { recordHistory: false });
      } else {
        const nextH = Math.min(1 - ann.y, Math.max(0.015, origH + dy));
        onUpdateAnnotation(ann.id, { width: nextW, height: nextH }, { recordHistory: false });
      }
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  // Drag & drop PDF files onto workspace
  const handleWorkspaceDragOver = (e) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      setIsDraggingFile(true);
    }
  };

  const handleWorkspaceDragLeave = (e) => {
    if (e.currentTarget === e.target) setIsDraggingFile(false);
  };

  const handleWorkspaceDrop = (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    const files = Array.from(e.dataTransfer.files || []).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (files.length > 0) onDropFiles(files);
  };

  const pageAnnotations = annotations.filter((a) => a.pageUid === page?.uid);
  const svgAnnotations = pageAnnotations.filter(
    (a) => a.type === 'line' || a.type === 'arrow' || a.type === 'freehand'
  );
  const boxAnnotations = pageAnnotations.filter(
    (a) => a.type !== 'line' && a.type !== 'arrow' && a.type !== 'freehand'
  );

  const hfNum = (Number(headerFooter?.startNumber) || 1) + pageIndex;
  const headerPreview = headerFooter?.enabled
    ? formatHeaderFooterText(headerFooter.headerText, hfNum, totalPages)
    : '';
  const footerPreview = headerFooter?.enabled
    ? formatHeaderFooterText(headerFooter.footerText, hfNum, totalPages)
    : '';

  return (
    <div
      ref={containerRef}
      className="relative flex-1 overflow-auto workspace-canvas-bg bg-slate-100 dark:bg-slate-950 flex justify-center p-5 sm:p-8"
      onDragOver={handleWorkspaceDragOver}
      onDragLeave={handleWorkspaceDragLeave}
      onDrop={handleWorkspaceDrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onSelectAnnotation(null, false);
      }}
    >
      {/* Drop overlay */}
      {isDraggingFile && (
        <div className="fixed inset-0 z-40 bg-brand-600/20 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
          <div className="bg-white dark:bg-slate-900 border-2 border-dashed border-brand-500 rounded-2xl px-8 py-6 shadow-2xl flex flex-col items-center gap-2">
            <FilePlus2 className="w-10 h-10 text-brand-500" />
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              Suelta para unir PDF al documento actual
            </p>
          </div>
        </div>
      )}

      {/* Active tool hint pill */}
      {!readOnly && editExistingMode ? (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-full bg-indigo-600 text-white text-xs font-medium shadow-lg pointer-events-none">
          Modo Editar Existente: haz clic en cualquier texto o imagen/firma detectada para editarla o eliminarla
        </div>
      ) : (
        !readOnly &&
        TOOL_HINTS[activeTool] && (
          <div className="fixed top-28 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-brand-600 text-white text-xs font-medium shadow-lg pointer-events-none">
            {TOOL_HINTS[activeTool]}
          </div>
        )
      )}

      {/* Page container */}
      <div
        className="relative my-auto shadow-2xl shadow-slate-900/20 dark:shadow-black/60 bg-white ring-1 ring-slate-200 dark:ring-slate-800"
        style={{
          width: pageDims.width ? `${Math.round(pageDims.width)}px` : 'auto',
          height: pageDims.height ? `${Math.round(pageDims.height)}px` : 'auto',
        }}
      >
        <PdfPageCanvas
          pdfJsDoc={sourceFile?.pdfJsDoc}
          sourcePageIndex={page?.sourcePageIndex}
          rotation={page?.rotation || 0}
          zoom={zoom}
          onDimensionsChange={setPageDims}
        />

        {/* Watermark Live Preview */}
        {watermark?.enabled && watermark.text?.trim() && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none select-none z-10">
            {watermark.mode === 'tiled' ? (
              <div className="w-full h-full grid grid-cols-2 grid-rows-3 place-items-center">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <span
                    key={idx}
                    style={{
                      color: watermark.color || '#6366f1',
                      opacity: watermark.opacity ?? 0.2,
                      fontSize: `${(watermark.fontSize || 48) * 0.72 * zoom}px`,
                      transform: `rotate(${watermark.angle ?? -45}deg)`,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {watermark.text}
                  </span>
                ))}
              </div>
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <span
                  style={{
                    color: watermark.color || '#6366f1',
                    opacity: watermark.opacity ?? 0.2,
                    fontSize: `${(watermark.fontSize || 48) * zoom}px`,
                    transform: `rotate(${watermark.angle ?? -45}deg)`,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {watermark.text}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Header & Footer Live Preview */}
        {headerFooter?.enabled && (
          <div className="absolute inset-0 pointer-events-none select-none z-10">
            {(headerFooter.position === 'top' || headerFooter.position === 'both') &&
              headerPreview.trim() && (
                <div
                  style={{
                    top: `${(headerFooter.margin || 28) * zoom}px`,
                    left: `${(headerFooter.margin || 28) * zoom}px`,
                    right: `${(headerFooter.margin || 28) * zoom}px`,
                    fontSize: `${(headerFooter.fontSize || 10) * zoom}px`,
                    color: headerFooter.color || '#475569',
                    textAlign: headerFooter.align || 'center',
                  }}
                  className="absolute leading-none truncate"
                >
                  {headerPreview}
                </div>
              )}

            {(headerFooter.position === 'bottom' || headerFooter.position === 'both') &&
              footerPreview.trim() && (
                <div
                  style={{
                    bottom: `${(headerFooter.margin || 28) * zoom}px`,
                    left: `${(headerFooter.margin || 28) * zoom}px`,
                    right: `${(headerFooter.margin || 28) * zoom}px`,
                    fontSize: `${(headerFooter.fontSize || 10) * zoom}px`,
                    color: headerFooter.color || '#475569',
                    textAlign: headerFooter.align || 'center',
                  }}
                  className="absolute leading-none truncate"
                >
                  {footerPreview}
                </div>
              )}
          </div>
        )}

        {/* Interactive Overlay for Box Annotations & Drawing */}
        <div
          ref={overlayRef}
          onPointerDown={handleOverlayPointerDown}
          className={`absolute inset-0 z-20 ${
            readOnly
              ? 'pointer-events-none'
              : activeTool !== 'select'
              ? 'cursor-crosshair'
              : 'cursor-default'
          }`}
        >
          {/* Draft Preview for Highlight / Rect / Ellipse */}
          {draftShape &&
            draftShape.type !== 'line' &&
            draftShape.type !== 'arrow' &&
            draftShape.type !== 'freehand' && (
              <div
                style={{
                  left: `${Math.min(draftShape.x1, draftShape.x2) * 100}%`,
                  top: `${Math.min(draftShape.y1, draftShape.y2) * 100}%`,
                  width: `${Math.abs(draftShape.x2 - draftShape.x1) * 100}%`,
                  height: `${Math.abs(draftShape.y2 - draftShape.y1) * 100}%`,
                  backgroundColor:
                    draftShape.type === 'highlight' ? 'rgba(253, 224, 71, 0.45)' : 'transparent',
                  border:
                    draftShape.type === 'highlight'
                      ? '1px dashed #ca8a04'
                      : `2px dashed ${draftShape.type === 'ellipse' ? '#2563eb' : '#ef4444'}`,
                  borderRadius: draftShape.type === 'ellipse' ? '9999px' : '2px',
                }}
                className="absolute pointer-events-none"
              />
            )}

          {/* Render Box Annotations in exact z-order */}
          {boxAnnotations.map((ann, zIdx) => {
            const isSelected = !readOnly && selectedAnnotationIds.includes(ann.id);
            const isSingleSelected = isSelected && selectedAnnotationIds.length === 1;
            const zStyle = { zIndex: isSelected ? 40 + zIdx : 20 + zIdx };
            const pointerMode =
              !readOnly && activeTool === 'select' ? 'pointer-events-auto' : 'pointer-events-none';

            if (ann.type === 'highlight') {
              return (
                <div
                  key={ann.id}
                  onPointerDown={(e) => startDragAnnotation(e, ann)}
                  style={{
                    ...zStyle,
                    left: `${ann.x * 100}%`,
                    top: `${ann.y * 100}%`,
                    width: `${(ann.width || 0.24) * 100}%`,
                    height: `${(ann.height || 0.035) * 100}%`,
                    backgroundColor: ann.color || '#fde047',
                    opacity: ann.opacity ?? 0.4,
                  }}
                  className={`absolute touch-none cursor-grab active:cursor-grabbing mix-blend-multiply ${pointerMode} ${
                    isSelected ? 'ring-2 ring-brand-500' : 'hover:ring-1 hover:ring-brand-400/80'
                  }`}
                >
                  {isSingleSelected && (
                    <div
                      onPointerDown={(e) => startResizeAnnotation(e, ann)}
                      className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-brand-600 border-2 border-white shadow cursor-nwse-resize"
                    />
                  )}
                </div>
              );
            }

            if (ann.type === 'rect' || ann.type === 'ellipse') {
              return (
                <div
                  key={ann.id}
                  onPointerDown={(e) => startDragAnnotation(e, ann)}
                  style={{
                    ...zStyle,
                    left: `${ann.x * 100}%`,
                    top: `${ann.y * 100}%`,
                    width: `${(ann.width || 0.2) * 100}%`,
                    height: `${(ann.height || 0.12) * 100}%`,
                    borderColor: ann.strokeColor || (ann.type === 'ellipse' ? '#2563eb' : '#ef4444'),
                    borderWidth: `${(ann.strokeWidth || 2) * zoom}px`,
                    borderStyle: 'solid',
                    backgroundColor:
                      ann.fillColor && ann.fillColor !== 'transparent'
                        ? ann.fillColor
                        : 'transparent',
                    opacity: ann.opacity ?? 1,
                    borderRadius: ann.type === 'ellipse' ? '9999px' : '2px',
                    transform: ann.rotation ? `rotate(${ann.rotation}deg)` : undefined,
                  }}
                  className={`absolute touch-none cursor-grab active:cursor-grabbing ${pointerMode} ${
                    isSelected ? 'ring-2 ring-brand-500 ring-offset-1' : ''
                  }`}
                >
                  {isSingleSelected && (
                    <>
                      <div className="absolute -top-7 right-0 flex items-center gap-1 bg-slate-900 text-white rounded-md px-1.5 py-0.5 text-[10px] shadow-md">
                        <span>{ann.type === 'ellipse' ? 'Elipse' : 'Rectángulo'}</span>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteAnnotation(ann.id);
                          }}
                          className="p-0.5 text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <div
                        onPointerDown={(e) => startResizeAnnotation(e, ann)}
                        className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-brand-600 border-2 border-white shadow cursor-nwse-resize"
                      />
                    </>
                  )}
                </div>
              );
            }

            if (ann.type === 'stamp') {
              return (
                <div
                  key={ann.id}
                  onPointerDown={(e) => startDragAnnotation(e, ann)}
                  style={{
                    ...zStyle,
                    left: `${ann.x * 100}%`,
                    top: `${ann.y * 100}%`,
                    width: `${(ann.width || 0.26) * 100}%`,
                    height: `${(ann.height || 0.09) * 100}%`,
                  }}
                  className={`absolute touch-none select-none cursor-grab active:cursor-grabbing ${pointerMode} ${
                    isSelected ? 'ring-2 ring-brand-500 rounded' : ''
                  }`}
                >
                  {isSingleSelected && (
                    <div className="absolute -top-7 right-0 flex items-center gap-1 bg-slate-900 text-white rounded-md px-1.5 py-0.5 text-[10px] shadow-md">
                      <span>Sello</span>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteAnnotation(ann.id);
                        }}
                        className="p-0.5 text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <div
                    style={{
                      borderColor: ann.color || '#059669',
                      color: ann.color || '#059669',
                      opacity: ann.opacity ?? 0.88,
                      transform: `rotate(${ann.rotation || 0}deg)`,
                    }}
                    className="w-full h-full border-[2.5px] rounded flex items-center justify-center p-0.5 pointer-events-none"
                  >
                    <div className="w-full h-full border border-current/75 flex flex-col items-center justify-center px-1 overflow-hidden text-center">
                      <span
                        style={{
                          fontSize: `${Math.max(
                            8,
                            Math.min((ann.height || 0.09) * pageDims.height * 0.38, 24 * zoom)
                          )}px`,
                        }}
                        className="font-black tracking-wider leading-none uppercase truncate max-w-full"
                      >
                        {ann.label}
                      </span>
                      {ann.subtext && (
                        <span
                          style={{
                            fontSize: `${Math.max(
                              6.5,
                              Math.min((ann.height || 0.09) * pageDims.height * 0.19, 10 * zoom)
                            )}px`,
                          }}
                          className="font-semibold tracking-wide mt-0.5 opacity-90 truncate max-w-full leading-none"
                        >
                          {ann.subtext}
                        </span>
                      )}
                    </div>
                  </div>

                  {isSingleSelected && (
                    <div
                      onPointerDown={(e) => startResizeAnnotation(e, ann)}
                      className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-brand-600 border-2 border-white shadow cursor-nwse-resize"
                    />
                  )}
                </div>
              );
            }

            if (ann.type === 'text') {
              return (
                <div
                  key={ann.id}
                  onPointerDown={(e) => {
                    if (e.target === e.currentTarget) {
                      startDragAnnotation(e, ann);
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(ann.id, e.shiftKey);
                  }}
                  style={{
                    ...zStyle,
                    left: `${ann.x * 100}%`,
                    top: `${ann.y * 100}%`,
                    width: `${(ann.width || 0.28) * 100}%`,
                    backgroundColor:
                      ann.backgroundColor && ann.backgroundColor !== 'transparent'
                        ? ann.backgroundColor
                        : 'transparent',
                  }}
                  className={`absolute touch-none group rounded p-0.5 transition-shadow ${pointerMode} ${
                    isSelected
                      ? 'ring-2 ring-brand-500 shadow-md'
                      : 'hover:ring-1 hover:ring-brand-400/70'
                  }`}
                >
                  {isSingleSelected && (
                    <div className="absolute -top-7 left-0 flex items-center gap-1 bg-slate-900 text-white rounded-md px-1.5 py-0.5 text-[10px] shadow-md">
                      <button
                        type="button"
                        onPointerDown={(e) => startDragAnnotation(e, ann)}
                        className="flex items-center gap-1 cursor-grab active:cursor-grabbing pr-1"
                        title="Arrastrar cuadro de texto"
                      >
                        <Move className="w-3 h-3" />
                        Mover
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteAnnotation(ann.id);
                        }}
                        className="p-0.5 text-rose-400 hover:text-rose-300"
                        title="Eliminar texto"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <textarea
                    ref={(el) => {
                      if (el && autoFocusTextId === ann.id) {
                        el.focus();
                        el.select();
                        setAutoFocusTextId(null);
                      }
                    }}
                    value={ann.text}
                    onFocus={() => onBeginTransaction()}
                    onChange={(e) =>
                      onUpdateAnnotation(ann.id, { text: e.target.value }, { recordHistory: false })
                    }
                    onPointerDown={(e) => {
                      if (!isSingleSelected) {
                        startDragAnnotation(e, ann);
                      } else {
                        e.stopPropagation();
                      }
                    }}
                    placeholder="Escribe aquí..."
                    rows={Math.max(1, (ann.text || '').split('\n').length)}
                    style={{
                      fontSize: `${(ann.fontSize || 16) * zoom}px`,
                      lineHeight: 1.25,
                      color: ann.color || '#111827',
                      fontFamily: FONT_CSS_MAP[ann.fontFamily] || FONT_CSS_MAP.Helvetica,
                      fontWeight: ann.bold ? 700 : 400,
                    }}
                    className="w-full bg-transparent resize-none focus:outline-none p-0.5 overflow-hidden block"
                  />

                  {isSingleSelected && (
                    <div
                      onPointerDown={(e) => startResizeAnnotation(e, ann)}
                      className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-3 h-5 rounded-full bg-brand-600 border-2 border-white shadow cursor-ew-resize"
                      title="Ajustar ancho"
                    />
                  )}
                </div>
              );
            }

            if (ann.type === 'signature') {
              return (
                <div
                  key={ann.id}
                  onPointerDown={(e) => startDragAnnotation(e, ann)}
                  style={{
                    ...zStyle,
                    left: `${ann.x * 100}%`,
                    top: `${ann.y * 100}%`,
                    width: `${(ann.width || 0.24) * 100}%`,
                    height: `${(ann.height || 0.1) * 100}%`,
                    transform: ann.rotation ? `rotate(${ann.rotation}deg)` : undefined,
                  }}
                  className={`absolute touch-none select-none cursor-grab active:cursor-grabbing rounded ${pointerMode} ${
                    isSelected
                      ? 'ring-2 ring-brand-500 bg-brand-500/5'
                      : 'hover:ring-1 hover:ring-brand-400/70'
                  }`}
                >
                  {isSingleSelected && (
                    <div className="absolute -top-7 right-0 flex items-center gap-1 bg-slate-900 text-white rounded-md px-1.5 py-0.5 text-[10px] shadow-md">
                      <span className="px-1">Firma</span>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteAnnotation(ann.id);
                        }}
                        className="p-0.5 text-rose-400 hover:text-rose-300"
                        title="Eliminar firma"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <img
                    src={ann.dataUrl}
                    alt="Firma"
                    draggable={false}
                    className="w-full h-full object-contain pointer-events-none"
                  />

                  {isSingleSelected && (
                    <div
                      onPointerDown={(e) => startResizeAnnotation(e, ann)}
                      className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-brand-600 border-2 border-white shadow cursor-nwse-resize"
                      title="Redimensionar firma"
                    />
                  )}
                </div>
              );
            }

            return null;
          })}
        </div>

        {/* Detected Existing PDF Elements Overlay (Mode: Editar Existente) */}
        {!readOnly && editExistingMode && detectedElements.length > 0 && (
          <div
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) onSelectDetectedElement?.(null);
            }}
            className="absolute inset-0 z-40"
          >
            {detectedElements.map((el) => {
              const isSelected = el.id === selectedDetectedId;
              const edit = pendingEdits[el.id];
              const isDeleted = edit?.action === 'delete';
              const isEditedText = el.kind === 'text' && edit?.action === 'edit';
              const isReplacedImg = el.kind === 'image' && edit?.action === 'replace';

              return (
                <div
                  key={el.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectDetectedElement?.(el.id);
                  }}
                  style={{
                    left: `${el.x * 100}%`,
                    top: `${el.y * 100}%`,
                    width: `${el.width * 100}%`,
                    height: `${el.height * 100}%`,
                  }}
                  title={
                    el.kind === 'text'
                      ? `Texto detectado: "${el.text}"`
                      : `Imagen/Firma detectada (${el.pixel_width}×${el.pixel_height}px)`
                  }
                  className={`absolute cursor-pointer transition-all rounded-[2px] ${
                    isSelected
                      ? 'ring-2 ring-brand-600 bg-brand-500/10 z-50'
                      : isDeleted
                      ? 'border border-rose-500 bg-rose-500/20'
                      : isEditedText || isReplacedImg
                      ? 'border border-emerald-500 bg-emerald-500/10'
                      : el.kind === 'image'
                      ? 'border border-dashed border-amber-500/80 hover:bg-amber-400/15'
                      : 'border border-dashed border-indigo-400/60 hover:border-brand-500 hover:bg-brand-500/10'
                  }`}
                >
                  {/* Live preview when text is edited */}
                  {isEditedText && (
                    <div
                      style={{
                        backgroundColor: edit.bg_color || '#ffffff',
                        color: edit.color || el.color || '#111827',
                        fontSize: `${(edit.font_size || el.font_size || 11) * zoom}px`,
                        fontFamily:
                          FONT_CSS_MAP[edit.font_family || el.font_family] ||
                          FONT_CSS_MAP.Helvetica,
                        fontWeight: (edit.bold ?? el.bold) ? 700 : 400,
                        lineHeight: 1.15,
                      }}
                      className="w-full h-full overflow-visible whitespace-pre-wrap px-0.5"
                    >
                      {edit.new_text}
                    </div>
                  )}

                  {/* Live preview when image is replaced */}
                  {isReplacedImg && edit.image_base64 && (
                    <div className="w-full h-full bg-white flex items-center justify-center">
                      <img
                        src={edit.image_base64}
                        alt="Reemplazo"
                        className="w-full h-full object-contain pointer-events-none"
                      />
                    </div>
                  )}

                  {/* Deleted indicator */}
                  {isDeleted && (
                    <div className="w-full h-full flex items-center justify-center bg-rose-500/25">
                      <span className="px-1 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold uppercase tracking-wider">
                        Eliminar
                      </span>
                    </div>
                  )}

                  {/* Subtle badge for detected images */}
                  {el.kind === 'image' && !isDeleted && !isReplacedImg && isSelected && (
                    <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-amber-600 text-white text-[9px] font-semibold whitespace-nowrap shadow">
                      Imagen / Firma
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* SVG Layer ABOVE overlay (z-30 pointer-events-none) so Lines, Arrows & Freehand are clickable in Select mode */}
        {(svgAnnotations.length > 0 ||
          draftShape?.type === 'line' ||
          draftShape?.type === 'arrow' ||
          draftShape?.type === 'freehand') &&
          pageDims.width > 0 && (
            <svg
              className="absolute inset-0 w-full h-full z-30 pointer-events-none"
              viewBox={`0 0 ${pageDims.width} ${pageDims.height}`}
            >
              {svgAnnotations.map((ann) => {
                const isSelected = !readOnly && selectedAnnotationIds.includes(ann.id);
                const svgPointerClass =
                  !readOnly && activeTool === 'select'
                    ? 'pointer-events-auto'
                    : 'pointer-events-none';

                if (ann.type === 'freehand') {
                  const polyPoints = (ann.points || [])
                    .map((p) => `${p.x * pageDims.width},${p.y * pageDims.height}`)
                    .join(' ');
                  return (
                    <g key={ann.id} className={svgPointerClass}>
                      <polyline
                        points={polyPoints}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                        className="cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => startDragFreehand(e, ann)}
                      />
                      <polyline
                        points={polyPoints}
                        fill="none"
                        stroke={ann.strokeColor || '#1d4ed8'}
                        strokeWidth={(ann.strokeWidth || 2.5) * zoom}
                        strokeOpacity={ann.opacity ?? 1}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="pointer-events-none"
                      />
                      {isSelected && (
                        <polyline
                          points={polyPoints}
                          fill="none"
                          stroke="#4f46e5"
                          strokeWidth={1.5}
                          strokeDasharray="4 3"
                          className="pointer-events-none"
                        />
                      )}
                    </g>
                  );
                }

                const x1 = ann.x1 * pageDims.width;
                const y1 = ann.y1 * pageDims.height;
                const x2 = ann.x2 * pageDims.width;
                const y2 = ann.y2 * pageDims.height;
                const sw = (ann.strokeWidth || 2.5) * zoom;

                return (
                  <g key={ann.id} className={svgPointerClass}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="transparent"
                      strokeWidth={14}
                      className="cursor-grab active:cursor-grabbing"
                      onPointerDown={(e) => startDragLine(e, ann, 'move')}
                    />
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={ann.strokeColor || '#dc2626'}
                      strokeWidth={sw}
                      strokeOpacity={ann.opacity ?? 1}
                      strokeLinecap="round"
                      className="pointer-events-none"
                    />
                    {ann.type === 'arrow' && (
                      <polyline
                        points={getArrowHeadPoints(x1, y1, x2, y2, sw)}
                        fill="none"
                        stroke={ann.strokeColor || '#dc2626'}
                        strokeWidth={sw}
                        strokeOpacity={ann.opacity ?? 1}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="pointer-events-none"
                      />
                    )}
                    {isSelected && (
                      <>
                        <circle
                          cx={x1}
                          cy={y1}
                          r={6}
                          fill="#4f46e5"
                          stroke="#ffffff"
                          strokeWidth={2}
                          className="cursor-move"
                          onPointerDown={(e) => startDragLine(e, ann, 'p1')}
                        />
                        <circle
                          cx={x2}
                          cy={y2}
                          r={6}
                          fill="#4f46e5"
                          stroke="#ffffff"
                          strokeWidth={2}
                          className="cursor-move"
                          onPointerDown={(e) => startDragLine(e, ann, 'p2')}
                        />
                      </>
                    )}
                  </g>
                );
              })}

              {/* Draft Line / Arrow */}
              {(draftShape?.type === 'line' || draftShape?.type === 'arrow') && (
                <>
                  <line
                    x1={draftShape.x1 * pageDims.width}
                    y1={draftShape.y1 * pageDims.height}
                    x2={draftShape.x2 * pageDims.width}
                    y2={draftShape.y2 * pageDims.height}
                    stroke="#dc2626"
                    strokeWidth={2.5 * zoom}
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                  />
                  {draftShape.type === 'arrow' && (
                    <polyline
                      points={getArrowHeadPoints(
                        draftShape.x1 * pageDims.width,
                        draftShape.y1 * pageDims.height,
                        draftShape.x2 * pageDims.width,
                        draftShape.y2 * pageDims.height,
                        2.5 * zoom
                      )}
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth={2.5 * zoom}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                </>
              )}

              {/* Draft Freehand */}
              {draftShape?.type === 'freehand' && draftShape.points?.length >= 2 && (
                <polyline
                  points={draftShape.points
                    .map((p) => `${p.x * pageDims.width},${p.y * pageDims.height}`)
                    .join(' ')}
                  fill="none"
                  stroke="#1d4ed8"
                  strokeWidth={2.5 * zoom}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          )}
      </div>
    </div>
  );
}
