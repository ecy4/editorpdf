import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  X,
  PenTool,
  Upload,
  Eraser,
  Check,
  Lock,
  Unlock,
  Undo2,
  Maximize2,
  Hand,
} from 'lucide-react';

const INK_COLORS = [
  { label: 'Negro', value: '#0f172a' },
  { label: 'Azul tinta', value: '#1e3a8a' },
  { label: 'Índigo', value: '#4338ca' },
  { label: 'Rojo', value: '#b91c1c' },
];

// Umbrales para comportamiento tipo "levantar el dedo y tocar en otro lado"
const HOVER_IDLE_MS = 150;
const HOVER_JUMP_NORM = 0.08;
const HOVER_JUMP_PX = 56;

/**
 * Dibuja un trazo suavizado mediante curvas Bézier cuadráticas (puntos medios)
 * para lograr firmas fluidas incluso desde touchpad o pantalla táctil.
 */
function drawSmoothStroke(ctx, stroke, cssW, cssH, dpr) {
  const pts = stroke.points;
  if (!pts || pts.length === 0) return;

  const toPx = (p) => ({ x: p.x * cssW * dpr, y: p.y * cssH * dpr });
  const scaledWidth = Math.max(1.2, stroke.width * dpr);

  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = scaledWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (pts.length === 1) {
    const p = toPx(pts[0]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, scaledWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const p0 = toPx(pts[0]);
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);

  if (pts.length === 2) {
    const p1 = toPx(pts[1]);
    ctx.lineTo(p1.x, p1.y);
  } else {
    for (let i = 1; i < pts.length - 1; i++) {
      const curr = toPx(pts[i]);
      const next = toPx(pts[i + 1]);
      const midX = (curr.x + next.x) / 2;
      const midY = (curr.y + next.y) / 2;
      ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
    }
    const last = toPx(pts[pts.length - 1]);
    ctx.lineTo(last.x, last.y);
  }

  ctx.stroke();
  ctx.restore();
}

/**
 * Recorta el espacio transparente sobrante alrededor de la firma dibujada
 * manteniendo la resolución HiDPI completa para nitidez máxima al exportar al PDF.
 */
function trimCanvasToDataUrl(canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  if (!width || !height) return null;

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let hasPixels = false;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 10) {
        hasPixels = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!hasPixels) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const pad = Math.round(14 * dpr);
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + pad * 2);
  const sh = Math.min(height - sy, maxY - minY + pad * 2);

  const trimmed = document.createElement('canvas');
  trimmed.width = sw;
  trimmed.height = sh;
  trimmed.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);

  return {
    dataUrl: trimmed.toDataURL('image/png'),
    aspectRatio: sh / sw,
  };
}

export default function SignatureModal({
  isOpen,
  onClose,
  onInsertSignature,
  savedSignatures = [],
}) {
  const [tab, setTab] = useState('draw'); // 'draw' | 'upload'
  const [inkColor, setInkColor] = useState('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [strokeCount, setStrokeCount] = useState(0);
  const [isCanvasLocked, setIsCanvasLocked] = useState(false);
  const [hoverDrawEnabled, setHoverDrawEnabled] = useState(false);
  const [isHoldDrawKeyActive, setIsHoldDrawKeyActive] = useState(false);
  const [uploadedPreview, setUploadedPreview] = useState(null);

  const canvasRef = useRef(null);
  const strokesRef = useRef([]);
  const activeStrokeRef = useRef(null);
  const isDrawingRef = useRef(false);
  const hoverDrawingRef = useRef(false);
  const hoverDrawEnabledRef = useRef(false);
  const holdDrawKeyRef = useRef(false);
  const lastMoveTimeRef = useRef(0);
  const lastPointRef = useRef(null);
  const inactivityTimerRef = useRef(null);
  const fileInputRef = useRef(null);

  const clearInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) {
      clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = null;
    }
  }, []);

  const endHoverStroke = useCallback(() => {
    clearInactivityTimer();
    hoverDrawingRef.current = false;
    if (!isDrawingRef.current) {
      activeStrokeRef.current = null;
    }
    lastPointRef.current = null;
    lastMoveTimeRef.current = 0;
  }, [clearInactivityTimer]);

  const openLockedCanvas = useCallback(() => {
    endHoverStroke();
    hoverDrawEnabledRef.current = false;
    setHoverDrawEnabled(false);
    setIsCanvasLocked(true);
  }, [endHoverStroke]);

  const toggleHoverDraw = useCallback(() => {
    endHoverStroke();
    const next = !hoverDrawEnabledRef.current;
    hoverDrawEnabledRef.current = next;
    setHoverDrawEnabled(next);
  }, [endHoverStroke]);

  const redrawAllStrokes = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const backingW = Math.max(1, Math.round(rect.width * dpr));
    const backingH = Math.max(1, Math.round(rect.height * dpr));

    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, backingW, backingH);

    for (const stroke of strokesRef.current) {
      drawSmoothStroke(ctx, stroke, rect.width, rect.height, dpr);
    }
  }, []);

  // Reiniciar lienzo al abrir el modal y limpiar temporizadores al cerrar/desmontar
  useEffect(() => {
    if (isOpen) {
      clearInactivityTimer();
      strokesRef.current = [];
      activeStrokeRef.current = null;
      isDrawingRef.current = false;
      hoverDrawingRef.current = false;
      hoverDrawEnabledRef.current = false;
      holdDrawKeyRef.current = false;
      lastPointRef.current = null;
      lastMoveTimeRef.current = 0;
      setStrokeCount(0);
      setIsCanvasLocked(false);
      setHoverDrawEnabled(false);
      setIsHoldDrawKeyActive(false);
    }
    return () => {
      clearInactivityTimer();
    };
  }, [isOpen, clearInactivityTimer]);

  // Ajustar resolución HiDPI y redibujar al cambiar pestaña, modo lienzo o tamaño de ventana
  useEffect(() => {
    if (!isOpen || tab !== 'draw') return;
    const rafId = requestAnimationFrame(redrawAllStrokes);
    window.addEventListener('resize', redrawAllStrokes);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', redrawAllStrokes);
    };
  }, [isOpen, tab, isCanvasLocked, redrawAllStrokes]);

  // Bloqueo estricto de scroll, pull-to-refresh y gestos en Modo Lienzo
  useEffect(() => {
    if (!isOpen || !isCanvasLocked) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    const prevBodyUserSelect = document.body.style.userSelect;

    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    document.documentElement.style.overscrollBehavior = 'none';
    document.body.style.userSelect = 'none';

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
      document.body.style.userSelect = prevBodyUserSelect;
    };
  }, [isOpen, isCanvasLocked]);

  // Control por teclado en PC mientras está abierta la vista de dibujo de firma:
  // - Mantener Shift: activa temporalmente "Deslizar sin pulsar" y cierra el trazo al soltar
  // - Pulsar D: alterna entre Pausado (posicionar) y Activo (trazar al deslizar)
  // - Escape: sale del Modo Lienzo bloqueado
  // Sin usar Espacio (evita activar botones enfocados) ni Alt (evita menús del navegador)
  useEffect(() => {
    if (!isOpen || tab !== 'draw') return;

    const handleKeyDown = (e) => {
      const targetTag = e.target?.tagName;
      if (targetTag === 'TEXTAREA' || (targetTag === 'INPUT' && e.target.type !== 'range')) {
        return;
      }

      if (e.key === 'Escape' && isCanvasLocked) {
        e.preventDefault();
        e.stopPropagation();
        holdDrawKeyRef.current = false;
        setIsHoldDrawKeyActive(false);
        endHoverStroke();
        setIsCanvasLocked(false);
        return;
      }

      if (e.key === 'Shift' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!holdDrawKeyRef.current) {
          endHoverStroke();
          holdDrawKeyRef.current = true;
          setIsHoldDrawKeyActive(true);
        }
        return;
      }

      if (
        (e.code === 'KeyD' || e.key.toLowerCase() === 'd') &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey
      ) {
        e.preventDefault();
        toggleHoverDraw();
      }
    };

    const handleKeyUp = (e) => {
      if (e.key === 'Shift' && holdDrawKeyRef.current) {
        holdDrawKeyRef.current = false;
        setIsHoldDrawKeyActive(false);
        if (!hoverDrawEnabledRef.current) {
          endHoverStroke();
        }
      }
    };

    const handleWindowBlur = () => {
      if (holdDrawKeyRef.current) {
        holdDrawKeyRef.current = false;
        setIsHoldDrawKeyActive(false);
      }
      endHoverStroke();
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      window.removeEventListener('blur', handleWindowBlur);
      holdDrawKeyRef.current = false;
      setIsHoldDrawKeyActive(false);
      endHoverStroke();
    };
  }, [isOpen, tab, isCanvasLocked, endHoverStroke, toggleHoverDraw]);

  if (!isOpen) return null;

  const getNormalizedPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const startNewStrokeAt = (pt) => {
    const newStroke = {
      color: inkColor,
      width: strokeWidth,
      points: [pt],
    };
    activeStrokeRef.current = newStroke;
    strokesRef.current = [...strokesRef.current, newStroke];
    setStrokeCount(strokesRef.current.length);
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    // Un clic o toque corta de inmediato cualquier trazo hover activo para iniciar un punto nuevo limpio
    endHoverStroke();
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    const pt = getNormalizedPoint(e);
    startNewStrokeAt(pt);
    lastPointRef.current = pt;
    lastMoveTimeRef.current = performance.now();
    redrawAllStrokes();
  };

  const handlePointerMove = (e) => {
    const isHoverMode =
      (hoverDrawEnabledRef.current || holdDrawKeyRef.current) &&
      !isDrawingRef.current &&
      e.pointerType !== 'touch';

    if (!isDrawingRef.current && !isHoverMode) return;
    e.preventDefault();

    const events =
      typeof e.nativeEvent?.getCoalescedEvents === 'function'
        ? e.nativeEvent.getCoalescedEvents()
        : [e];
    const list = events.length > 0 ? events : [e];
    const now = performance.now();
    let changed = false;

    if (isHoverMode) {
      const rect = canvasRef.current.getBoundingClientRect();
      const dt = lastMoveTimeRef.current ? now - lastMoveTimeRef.current : Infinity;
      const firstPt = getNormalizedPoint(list[0]);
      const jumpDist = lastPointRef.current
        ? Math.hypot(firstPt.x - lastPointRef.current.x, firstPt.y - lastPointRef.current.y)
        : Infinity;
      const pixelJumpDist = lastPointRef.current
        ? Math.hypot(
            (firstPt.x - lastPointRef.current.x) * rect.width,
            (firstPt.y - lastPointRef.current.y) * rect.height
          )
        : Infinity;
      const isJump = jumpDist > HOVER_JUMP_NORM || pixelJumpDist > HOVER_JUMP_PX;

      // Comportamiento "levantar y tocar en otro lado": iniciar segmento nuevo tras pausa (~150 ms) o salto de distancia
      if (!hoverDrawingRef.current || !activeStrokeRef.current || dt > HOVER_IDLE_MS || isJump) {
        hoverDrawingRef.current = true;
        startNewStrokeAt(firstPt);
        lastPointRef.current = firstPt;
        changed = true;
      }

      const pts = activeStrokeRef.current.points;
      for (const ev of list) {
        const pt = getNormalizedPoint(ev);
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.0015) {
          pts.push(pt);
          lastPointRef.current = pt;
          changed = true;
        }
      }
      lastMoveTimeRef.current = now;

      // Temporizador corto de inactividad: cierra automáticamente el segmento al detener el movimiento
      clearInactivityTimer();
      inactivityTimerRef.current = setTimeout(() => {
        endHoverStroke();
      }, HOVER_IDLE_MS);
    } else if (activeStrokeRef.current) {
      const pts = activeStrokeRef.current.points;
      for (const ev of list) {
        const pt = getNormalizedPoint(ev);
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.0015) {
          pts.push(pt);
          lastPointRef.current = pt;
          changed = true;
        }
      }
      lastMoveTimeRef.current = now;
    }

    if (changed) {
      redrawAllStrokes();
    }
  };

  const handlePointerUp = (e) => {
    if (!isDrawingRef.current) return;
    clearInactivityTimer();
    isDrawingRef.current = false;
    activeStrokeRef.current = null;
    lastPointRef.current = null;
    lastMoveTimeRef.current = 0;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignorar si el puntero ya fue liberado
    }
  };

  const handleUndoStroke = () => {
    endHoverStroke();
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    redrawAllStrokes();
  };

  const handleClearCanvas = () => {
    endHoverStroke();
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokeCount(0);
    redrawAllStrokes();
  };

  const handleConfirmDraw = () => {
    endHoverStroke();
    if (!canvasRef.current || strokesRef.current.length === 0) return;
    redrawAllStrokes();
    const result = trimCanvasToDataUrl(canvasRef.current);
    if (!result) return;
    setIsCanvasLocked(false);
    onInsertSignature(result.dataUrl, result.aspectRatio);
    onClose();
  };

  const handleUploadFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        setUploadedPreview({
          dataUrl,
          aspectRatio: img.height / img.width,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleConfirmUpload = () => {
    if (!uploadedPreview) return;
    onInsertSignature(uploadedPreview.dataUrl, uploadedPreview.aspectRatio);
    setUploadedPreview(null);
    onClose();
  };

  const hasDrawn = strokeCount > 0;
  const isHoverDrawActive = hoverDrawEnabled || isHoldDrawKeyActive;

  // MODO LIENZO / PANTALLA BLOQUEADA A PANTALLA COMPLETA
  if (isCanvasLocked) {
    return (
      <div
        className="fixed inset-0 z-[60] bg-slate-950 flex flex-col select-none touch-none overscroll-none"
        style={{ touchAction: 'none', userSelect: 'none' }}
      >
        {/* Barra superior de control del Modo Lienzo */}
        <div className="shrink-0 px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-semibold">
              <Lock className="w-3.5 h-3.5" />
              Pantalla bloqueada para firmar
            </span>

            <button
              type="button"
              onClick={(e) => {
                toggleHoverDraw();
                e.currentTarget.blur();
              }}
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                isHoverDrawActive
                  ? 'bg-brand-600/30 text-brand-200 border-brand-400/70 hover:bg-brand-600/40'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700/80 hover:text-white'
              }`}
              title="Posiciona el cursor sin pintar cuando está pausado. Mantén Shift para trazar al deslizar o pulsa D (o clic aquí) para alternar."
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isHoverDrawActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                }`}
              />
              <Hand className="w-3.5 h-3.5" />
              <span>
                Deslizar sin pulsar:{' '}
                {isHoverDrawActive
                  ? isHoldDrawKeyActive && !hoverDrawEnabled
                    ? 'TRAZANDO (Shift)'
                    : 'ACTIVO (D)'
                  : 'PAUSADO'}
              </span>
              {!isHoverDrawActive && (
                <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-600 text-[10px] font-medium text-slate-300">
                  Mantén Shift o pulsa D
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Tinta y grosor */}
            <div className="flex items-center gap-1.5">
              {INK_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setInkColor(c.value)}
                  style={{ backgroundColor: c.value }}
                  title={c.label}
                  className={`w-6 h-6 rounded-full border border-white/25 ${
                    inkColor === c.value
                      ? 'ring-2 ring-offset-2 ring-brand-400 ring-offset-slate-900 scale-110'
                      : ''
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-400">Grosor:</span>
              <input
                type="range"
                min={1.5}
                max={8}
                step={0.5}
                value={strokeWidth}
                onChange={(e) => setStrokeWidth(Number(e.target.value))}
                className="w-24 accent-brand-500"
              />
            </div>

            <div className="w-px h-5 bg-slate-700 hidden sm:block" />

            <button
              type="button"
              disabled={!hasDrawn}
              onClick={handleUndoStroke}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium disabled:opacity-35 transition-colors"
              title="Deshacer último trazo"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Deshacer</span>
            </button>

            <button
              type="button"
              disabled={!hasDrawn}
              onClick={handleClearCanvas}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium disabled:opacity-35 transition-colors"
            >
              <Eraser className="w-3.5 h-3.5" />
              Limpiar
            </button>

            <button
              type="button"
              onClick={() => setIsCanvasLocked(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-600 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors"
            >
              <Unlock className="w-3.5 h-3.5" />
              Listo / Salir de bloqueo
            </button>

            <button
              type="button"
              disabled={!hasDrawn}
              onClick={handleConfirmDraw}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-md disabled:opacity-40 transition-colors"
            >
              <Check className="w-4 h-4" />
              Usar firma
            </button>
          </div>
        </div>

        {/* Cuaderno de firma proporcionado al espacio de trabajo/hoja con alto contraste */}
        <div className="flex-1 p-4 sm:p-8 flex items-center justify-center overflow-hidden">
          <div
            style={{
              width: 'min(100%, 64rem, calc((100vh - 8rem) * 1.6))',
              aspectRatio: '16 / 10',
            }}
            className={`relative max-h-full rounded-2xl bg-white shadow-2xl border-2 overflow-hidden transition-colors ${
              isHoverDrawActive
                ? 'border-brand-500 ring-2 ring-brand-500/30'
                : 'border-slate-700'
            }`}
          >
            {/* Línea guía sutil tipo cuaderno */}
            <div className="absolute left-8 right-8 bottom-[26%] border-b border-dashed border-slate-300 pointer-events-none" />
            <span className="absolute left-8 bottom-[21%] text-[11px] font-medium text-slate-400 pointer-events-none">
              Firma aquí
            </span>

            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={endHoverStroke}
              style={{ touchAction: 'none', userSelect: 'none' }}
              className={`w-full h-full touch-none select-none block ${
                isHoverDrawActive ? 'cursor-crosshair' : 'cursor-default'
              }`}
            />

            {!hasDrawn && (
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-6 text-center">
                <PenTool className="w-8 h-8 text-slate-300 mb-2" />
                <span className="text-base font-medium text-slate-400">
                  {isHoverDrawActive
                    ? 'Desliza sin pulsar para firmar: al detenerte un instante o cambiar de lugar inicia un trazo nuevo separado (clic corta al instante)'
                    : 'Posiciona el cursor libremente sin pintar. Pulsa D, mantén Shift o activa "Deslizar sin pulsar" para trazar sin clic'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // MODAL NORMAL DE FIRMA
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PenTool className="w-5 h-5 text-brand-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Insertar firma
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('draw')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              tab === 'draw'
                ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            Dibujar firma
          </button>
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              tab === 'upload'
                ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Subir imagen PNG
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {tab === 'draw' ? (
            <>
              {/* Botón destacado Modo Lienzo / Bloquear pantalla */}
              <button
                type="button"
                onClick={openLockedCanvas}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-brand-50 dark:bg-brand-500/15 hover:bg-brand-100 dark:hover:bg-brand-500/25 border border-brand-200 dark:border-brand-500/30 text-brand-700 dark:text-brand-300 text-xs font-semibold transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Modo lienzo / Bloquear pantalla para firmar</span>
                </span>
                <Maximize2 className="w-3.5 h-3.5 shrink-0 opacity-80" />
              </button>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Tinta:</span>
                  {INK_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setInkColor(c.value)}
                      style={{ backgroundColor: c.value }}
                      title={c.label}
                      className={`w-5 h-5 rounded-full ${
                        inkColor === c.value
                          ? 'ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-slate-900 scale-110'
                          : ''
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Grosor:</span>
                  <input
                    type="range"
                    min={1.5}
                    max={8}
                    step={0.5}
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    className="w-20 accent-brand-600"
                  />
                  <button
                    type="button"
                    disabled={!hasDrawn}
                    onClick={handleUndoStroke}
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                    title="Deshacer último trazo"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!hasDrawn}
                    onClick={handleClearCanvas}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    Limpiar
                  </button>
                </div>
              </div>

              <div
                className={`relative rounded-xl border-2 border-dashed bg-white overflow-hidden transition-colors ${
                  isHoverDrawActive
                    ? 'border-brand-500 ring-2 ring-brand-500/20'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onPointerLeave={endHoverStroke}
                  style={{ touchAction: 'none', userSelect: 'none' }}
                  className={`w-full aspect-[16/9] max-h-60 touch-none select-none block ${
                    isHoverDrawActive ? 'cursor-crosshair' : 'cursor-default'
                  }`}
                />
                {!hasDrawn && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-3 text-center">
                    <span className="text-sm text-slate-400">
                      {isHoverDrawActive
                        ? 'Trazando al deslizar (suelta Shift o pulsa D para pausar)'
                        : 'Dibuja tu firma aquí (o mantén Shift / pulsa D para deslizar sin pulsar)'}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <button
                  type="button"
                  onClick={(e) => {
                    toggleHoverDraw();
                    e.currentTarget.blur();
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium border transition-colors ${
                    isHoverDrawActive
                      ? 'bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 border-brand-300 dark:border-brand-500/40'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                  }`}
                >
                  <Hand className="w-3 h-3" />
                  <span>
                    Deslizar sin pulsar:{' '}
                    {isHoverDrawActive
                      ? isHoldDrawKeyActive && !hoverDrawEnabled
                        ? 'Trazando (Shift)'
                        : 'Activo (D)'
                      : 'Pausado'}
                  </span>
                </button>
                <span className="text-right">
                  PC: mantén <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold">Shift</kbd> o pulsa <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold">D</kbd>
                </span>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={handleUploadFile}
              />
              <div
                onClick={() => fileInputRef.current?.click()}
                className="h-44 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-brand-500 bg-slate-50 dark:bg-slate-800/50 flex flex-col items-center justify-center cursor-pointer p-4 transition-colors"
              >
                {uploadedPreview ? (
                  <img
                    src={uploadedPreview.dataUrl}
                    alt="Firma cargada"
                    className="max-h-36 object-contain"
                  />
                ) : (
                  <>
                    <Upload className="w-8 h-8 text-slate-400 mb-2" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      Haz clic para seleccionar imagen PNG o JPG
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Recomendado: PNG con fondo transparente
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Saved session signatures */}
          {savedSignatures.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Firmas recientes en esta sesión (clic para reutilizar):
              </p>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {savedSignatures.map((sig, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      onInsertSignature(sig.dataUrl, sig.aspectRatio);
                      onClose();
                    }}
                    className="shrink-0 h-12 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white hover:border-brand-500 flex items-center justify-center"
                  >
                    <img src={sig.dataUrl} alt="Firma guardada" className="max-h-9 object-contain" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={tab === 'draw' ? !hasDrawn : !uploadedPreview}
            onClick={tab === 'draw' ? handleConfirmDraw : handleConfirmUpload}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            Insertar en página
          </button>
        </div>
      </div>
    </div>
  );
}
