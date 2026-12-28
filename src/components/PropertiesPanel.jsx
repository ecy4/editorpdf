import React from 'react';
import {
  X,
  Type,
  PenTool,
  Droplets,
  Highlighter,
  Square,
  Circle,
  Minus,
  ArrowUpRight,
  Pencil,
  Stamp,
  Trash2,
  Copy,
  Bold,
  AlignCenter,
  Grid2x2,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignHorizontalSpaceAround,
  AlignVerticalSpaceAround,
  BringToFront,
  SendToBack,
  ArrowUp,
  ArrowDown,
  Layers,
  SlidersHorizontal,
  ScanText,
  Minimize2,
  SearchCode,
  LockOpen,
  FileBadge,
  Cpu,
  ScanSearch,
  Image as ImageIcon,
  RotateCcw,
  Check,
  Upload,
  Loader2,
  ArrowLeftRight,
  Table2,
  AlignLeft,
  AlignRight,
} from 'lucide-react';

const PRESET_COLORS = ['#111827', '#1d4ed8', '#dc2626', '#047857', '#6366f1', '#7c3aed'];
const HIGHLIGHT_COLORS = ['#fde047', '#86efac', '#93c5fd', '#fda4af', '#fdba74'];
const WATERMARK_PRESETS = ['CONFIDENCIAL', 'BORRADOR', 'COPIA', 'APROBADO', 'SOLO LECTURA'];

function PanelTitle({
  selectedAnnotation,
  selectedCount,
  selectedDetectedElement,
  showWatermarkPanel,
}) {
  if (selectedDetectedElement) {
    return selectedDetectedElement.kind === 'image' ? (
      <>
        <ImageIcon className="w-4 h-4 text-amber-500" />
        <span>Imagen / Firma existente</span>
      </>
    ) : (
      <>
        <ScanSearch className="w-4 h-4 text-brand-500" />
        <span>Texto existente del PDF</span>
      </>
    );
  }
  if (showWatermarkPanel && selectedCount === 0) {
    return (
      <>
        <Droplets className="w-4 h-4 text-brand-500" />
        <span>Marca de agua</span>
      </>
    );
  }
  if (selectedCount > 1) {
    return (
      <>
        <Layers className="w-4 h-4 text-brand-500" />
        <span>{selectedCount} objetos seleccionados</span>
      </>
    );
  }
  switch (selectedAnnotation?.type) {
    case 'text':
      return (
        <>
          <Type className="w-4 h-4 text-brand-500" />
          <span>Propiedades de texto</span>
        </>
      );
    case 'signature':
      return (
        <>
          <PenTool className="w-4 h-4 text-brand-500" />
          <span>Propiedades de firma</span>
        </>
      );
    case 'highlight':
      return (
        <>
          <Highlighter className="w-4 h-4 text-amber-500" />
          <span>Resaltador</span>
        </>
      );
    case 'rect':
      return (
        <>
          <Square className="w-4 h-4 text-brand-500" />
          <span>Rectángulo</span>
        </>
      );
    case 'ellipse':
      return (
        <>
          <Circle className="w-4 h-4 text-brand-500" />
          <span>Elipse</span>
        </>
      );
    case 'line':
      return (
        <>
          <Minus className="w-4 h-4 text-brand-500 -rotate-45" />
          <span>Línea</span>
        </>
      );
    case 'arrow':
      return (
        <>
          <ArrowUpRight className="w-4 h-4 text-brand-500" />
          <span>Flecha</span>
        </>
      );
    case 'freehand':
      return (
        <>
          <Pencil className="w-4 h-4 text-brand-500" />
          <span>Trazo libre</span>
        </>
      );
    case 'stamp':
      return (
        <>
          <Stamp className="w-4 h-4 text-brand-500" />
          <span>Propiedades de sello</span>
        </>
      );
    default:
      return (
        <>
          <SlidersHorizontal className="w-4 h-4 text-brand-500" />
          <span>Herramientas y documento</span>
        </>
      );
  }
}

export default function PropertiesPanel({
  isOpen = true,
  selectedAnnotation,
  selectedCount = 0,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onDeleteSelected,
  onDuplicateAnnotation,
  onReorderLayer,
  onAlignSelected,
  showWatermarkPanel,
  onClosePanel,
  watermark,
  onUpdateWatermark,
  pythonConnected,
  onOpenPythonTab,
  onOpenUnlockModal,
  onOpenMetadataModal,
  totalPages = 0,
  totalAnnotations = 0,
  selectedDetectedElement = null,
  selectedDetectedEdit = null,
  pendingEditsCount = 0,
  isApplyingEdits = false,
  onUpdateDetectedEdit,
  onResetDetectedEdit,
  onReplaceDetectedWithSignature,
  onApplyPendingEdits,
}) {
  if (!isOpen) return null;

  const renderAlignAndLayerSection = () => (
    <div className="space-y-3 pb-4 border-b border-slate-200 dark:border-slate-800">
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Alineación
          </span>
          <span className="text-[10px] text-slate-400">
            {selectedCount > 1 ? 'Entre objetos' : 'Respecto a página'}
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1">
          {[
            { id: 'left', icon: AlignStartVertical, title: 'Alinear a la izquierda' },
            { id: 'centerH', icon: AlignCenterVertical, title: 'Centrar horizontalmente' },
            { id: 'right', icon: AlignEndVertical, title: 'Alinear a la derecha' },
            { id: 'top', icon: AlignStartHorizontal, title: 'Alinear arriba' },
            { id: 'centerV', icon: AlignCenterHorizontal, title: 'Centrar verticalmente' },
            { id: 'bottom', icon: AlignEndHorizontal, title: 'Alinear abajo' },
          ].map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => onAlignSelected(btn.id)}
                title={btn.title}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-brand-50 dark:hover:bg-brand-500/15 hover:border-brand-400 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>

        {selectedCount >= 3 && (
          <div className="grid grid-cols-2 gap-1.5 mt-1.5">
            <button
              type="button"
              onClick={() => onAlignSelected('distributeH')}
              className="inline-flex items-center justify-center gap-1 py-1 rounded-lg text-[11px] border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              <AlignHorizontalSpaceAround className="w-3.5 h-3.5" />
              Distribuir H
            </button>
            <button
              type="button"
              onClick={() => onAlignSelected('distributeV')}
              className="inline-flex items-center justify-center gap-1 py-1 rounded-lg text-[11px] border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              <AlignVerticalSpaceAround className="w-3.5 h-3.5" />
              Distribuir V
            </button>
          </div>
        )}
      </div>

      {selectedCount === 1 && selectedAnnotation && (
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            Orden de capas
          </span>
          <div className="grid grid-cols-4 gap-1">
            {[
              { id: 'back', icon: SendToBack, title: 'Enviar al fondo' },
              { id: 'backward', icon: ArrowDown, title: 'Enviar atrás' },
              { id: 'forward', icon: ArrowUp, title: 'Traer adelante' },
              { id: 'front', icon: BringToFront, title: 'Traer al frente' },
            ].map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onReorderLayer(selectedAnnotation.id, btn.id)}
                  title={btn.title}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  const renderFooterActions = (id) => (
    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
      <button
        type="button"
        onClick={() => onDuplicateAnnotation(id)}
        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <Copy className="w-3.5 h-3.5" />
        Duplicar
      </button>
      <button
        type="button"
        onClick={() => onDeleteAnnotation(id)}
        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/20"
      >
        <Trash2 className="w-3.5 h-3.5" />
        Eliminar
      </button>
    </div>
  );

  const isVectorStrokeType =
    selectedAnnotation &&
    ['rect', 'ellipse', 'line', 'arrow', 'freehand'].includes(selectedAnnotation.type);

  return (
    <aside className="w-72 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full overflow-y-auto z-20">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <PanelTitle
            selectedAnnotation={selectedAnnotation}
            selectedCount={selectedCount}
            selectedDetectedElement={selectedDetectedElement}
            showWatermarkPanel={showWatermarkPanel}
          />
        </div>
        <button
          onClick={onClosePanel}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Cerrar panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 space-y-4 flex-1">
        {/* DETECTED EXISTING ELEMENT EDITOR (TEXT OR IMAGE/SIGNATURE) */}
        {selectedDetectedElement && (
          <div className="space-y-4">
            {selectedDetectedElement.kind === 'text' ? (
              <>
                <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/20 text-[11px] text-indigo-800 dark:text-indigo-300 space-y-1">
                  {selectedDetectedElement.is_table_cell && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold">
                      <Table2 className="w-3 h-3" />
                      Celda de tabla / Excel (conserva bordes)
                    </span>
                  )}
                  <div>
                    Original: <strong className="break-words">&ldquo;{selectedDetectedElement.text}&rdquo;</strong>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                    Nuevo texto
                  </label>
                  <textarea
                    rows={3}
                    disabled={selectedDetectedEdit?.action === 'delete'}
                    value={
                      selectedDetectedEdit?.action === 'edit'
                        ? selectedDetectedEdit.new_text
                        : selectedDetectedElement.text
                    }
                    onChange={(e) =>
                      onUpdateDetectedEdit(selectedDetectedElement, {
                        action: 'edit',
                        new_text: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-40"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Tipografía
                    </label>
                    <select
                      value={
                        selectedDetectedEdit?.font_family ||
                        selectedDetectedElement.font_family ||
                        'Helvetica'
                      }
                      onChange={(e) =>
                        onUpdateDetectedEdit(selectedDetectedElement, {
                          action: 'edit',
                          font_family: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs"
                    >
                      <option value="Helvetica">Helvetica</option>
                      <option value="TimesRoman">Times</option>
                      <option value="Courier">Courier</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Tamaño (pt)
                    </label>
                    <input
                      type="number"
                      min={6}
                      max={72}
                      step={0.5}
                      value={
                        selectedDetectedEdit?.font_size ??
                        selectedDetectedElement.font_size ??
                        11
                      }
                      onChange={(e) =>
                        onUpdateDetectedEdit(selectedDetectedElement, {
                          action: 'edit',
                          font_size: Math.max(6, Math.min(72, Number(e.target.value) || 11)),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">Texto:</span>
                    <input
                      type="color"
                      value={
                        selectedDetectedEdit?.color ||
                        selectedDetectedElement.color ||
                        '#111827'
                      }
                      onChange={(e) =>
                        onUpdateDetectedEdit(selectedDetectedElement, {
                          action: 'edit',
                          color: e.target.value,
                        })
                      }
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">Fondo:</span>
                    <input
                      type="color"
                      disabled={selectedDetectedEdit?.preserve_bg ?? true}
                      value={
                        selectedDetectedEdit?.bg_color ||
                        selectedDetectedElement.bg_color ||
                        '#ffffff'
                      }
                      onChange={(e) =>
                        onUpdateDetectedEdit(selectedDetectedElement, {
                          action: selectedDetectedEdit?.action || 'edit',
                          preserve_bg: false,
                          bg_color: e.target.value,
                        })
                      }
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border-0 disabled:opacity-40"
                      title="Color personalizado de relleno (desactiva 'Conservar fondo' para usarlo)"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDetectedEdit(selectedDetectedElement, {
                        action: 'edit',
                        bold: !(selectedDetectedEdit?.bold ?? selectedDetectedElement.bold),
                      })
                    }
                    className={`p-1.5 rounded-lg border ${
                      (selectedDetectedEdit?.bold ?? selectedDetectedElement.bold)
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                    title="Negrita"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Alineación y preservación de fondo/bordes (ideal para PDFs exportados de Excel) */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'left', icon: AlignLeft, title: 'Alinear a la izquierda' },
                      { id: 'center', icon: AlignCenter, title: 'Centrar' },
                      { id: 'right', icon: AlignRight, title: 'Alinear a la derecha' },
                    ].map((al) => {
                      const AlIcon = al.icon;
                      const currentAlign =
                        selectedDetectedEdit?.align || selectedDetectedElement.align || 'left';
                      return (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() =>
                            onUpdateDetectedEdit(selectedDetectedElement, {
                              action: 'edit',
                              align: al.id,
                            })
                          }
                          title={al.title}
                          className={`p-1.5 rounded-lg border ${
                            currentAlign === al.id
                              ? 'bg-brand-600 text-white border-brand-600'
                              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <AlIcon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={selectedDetectedEdit?.preserve_bg ?? true}
                      onChange={(e) =>
                        onUpdateDetectedEdit(selectedDetectedElement, {
                          action: selectedDetectedEdit?.action || 'edit',
                          preserve_bg: e.target.checked,
                        })
                      }
                      className="rounded accent-brand-600"
                    />
                    Conservar fondo/bordes
                  </label>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDetectedEdit(selectedDetectedElement, { action: 'delete' })
                    }
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium ${
                      selectedDetectedEdit?.action === 'delete'
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400 hover:bg-rose-100'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Eliminar texto
                  </button>
                  {selectedDetectedEdit && (
                    <button
                      type="button"
                      onClick={() => onResetDetectedEdit(selectedDetectedElement.id)}
                      className="px-2.5 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Restaurar original"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                  <p className="font-semibold">Imagen o firma embebida detectada</p>
                  <p className="text-[11px] opacity-85">
                    Resolución original: {selectedDetectedElement.pixel_width} ×{' '}
                    {selectedDetectedElement.pixel_height} px (xref #{selectedDetectedElement.xref})
                  </p>
                </div>

                {selectedDetectedEdit?.action === 'replace' && selectedDetectedEdit.image_base64 && (
                  <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                    <img
                      src={selectedDetectedEdit.image_base64}
                      alt="Nueva imagen"
                      className="max-h-24 object-contain"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onReplaceDetectedWithSignature(selectedDetectedElement)}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-500/30 hover:bg-brand-100 text-xs font-semibold"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    Reemplazar con firma dibujada
                  </button>

                  <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Reemplazar con imagen (PNG/JPG)
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          onUpdateDetectedEdit(selectedDetectedElement, {
                            action: 'replace',
                            image_base64: reader.result,
                          });
                        };
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDetectedEdit(selectedDetectedElement, { action: 'delete' })
                      }
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium ${
                        selectedDetectedEdit?.action === 'delete'
                          ? 'bg-rose-600 text-white'
                          : 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400 hover:bg-rose-100'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar imagen
                    </button>
                    {selectedDetectedEdit && (
                      <button
                        type="button"
                        onClick={() => onResetDetectedEdit(selectedDetectedElement.id)}
                        className="px-2.5 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Restaurar original"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {pendingEditsCount > 0 && (
              <button
                type="button"
                disabled={isApplyingEdits}
                onClick={onApplyPendingEdits}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
              >
                {isApplyingEdits ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                Aplicar {pendingEditsCount} cambio(s) al PDF
              </button>
            )}
          </div>
        )}

        {/* DEFAULT CONTEXTUAL HUB: Quick access to local Python & Document tools */}
        {!selectedDetectedElement && selectedCount === 0 && !showWatermarkPanel && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-brand-500" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white leading-none">
                    Motor Local Python
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {pythonConnected ? 'Conectado en 127.0.0.1:8765' : 'Desconectado (opcional)'}
                  </p>
                </div>
              </div>
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  pythonConnected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </div>

            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Herramientas avanzadas
              </span>

              {[
                {
                  id: 'convert',
                  icon: ArrowLeftRight,
                  title: 'Convertir (Excel / Word / Más)',
                  desc: 'Excel, Word, PPTX, imágenes <-> PDF',
                  onClick: () => onOpenPythonTab('convert'),
                },
                {
                  id: 'ocr',
                  icon: ScanText,
                  title: 'OCR Local',
                  desc: 'Convierte escaneos en PDF buscable',
                  onClick: () => onOpenPythonTab('ocr'),
                },
                {
                  id: 'compress',
                  icon: Minimize2,
                  title: 'Comprimir PDF',
                  desc: 'Reduce el peso manteniendo legibilidad',
                  onClick: () => onOpenPythonTab('compress'),
                },
                {
                  id: 'inspect',
                  icon: SearchCode,
                  title: 'Inspeccionar PDF',
                  desc: 'Ver fuentes, imágenes y vectores',
                  onClick: () => onOpenPythonTab('inspect'),
                },
                {
                  id: 'unlock',
                  icon: LockOpen,
                  title: 'Desbloquear PDF',
                  desc: 'Quitar contraseña sin perder formato',
                  onClick: onOpenUnlockModal,
                },
                {
                  id: 'metadata',
                  icon: FileBadge,
                  title: 'Metadatos del PDF',
                  desc: 'Editar título, autor, asunto y claves',
                  onClick: onOpenMetadataModal,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className="w-full p-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 hover:border-brand-400 dark:hover:border-brand-500/60 bg-white dark:bg-slate-900 hover:bg-brand-50/40 dark:hover:bg-brand-500/10 flex items-center gap-3 text-left transition-all"
                  >
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-brand-600 dark:text-brand-400 shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex justify-between">
                <span>Páginas en documento</span>
                <strong className="text-slate-700 dark:text-slate-200">{totalPages}</strong>
              </div>
              <div className="flex justify-between">
                <span>Objetos añadidos</span>
                <strong className="text-slate-700 dark:text-slate-200">{totalAnnotations}</strong>
              </div>
              <p className="pt-2 leading-relaxed">
                Consejo: haz clic en cualquier texto, forma, firma o sello para ver aquí sus
                propiedades de estilo, alineación y orden de capas.
              </p>
            </div>
          </div>
        )}

        {/* Alignment & Layer Ordering for any selected annotation(s) */}
        {selectedCount > 0 && renderAlignAndLayerSection()}

        {/* MULTI-SELECT PANEL */}
        {selectedCount > 1 && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Mantén <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">Shift</kbd> y
              haz clic sobre objetos para añadir o quitar de la selección múltiple.
            </p>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/20"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Eliminar {selectedCount} seleccionados
            </button>
          </div>
        )}

        {/* HIGHLIGHT EDITOR */}
        {selectedCount === 1 && selectedAnnotation?.type === 'highlight' && (
          <>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Color de resaltado
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {HIGHLIGHT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateAnnotation(selectedAnnotation.id, { color: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-full border border-slate-300 dark:border-slate-600 ${
                      selectedAnnotation.color === hex
                        ? 'ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-slate-900 scale-110'
                        : ''
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={selectedAnnotation.color || '#fde047'}
                  onChange={(e) =>
                    onUpdateAnnotation(selectedAnnotation.id, { color: e.target.value })
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </div>
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                <span>Opacidad</span>
                <span>{Math.round((selectedAnnotation.opacity ?? 0.4) * 100)}%</span>
              </label>
              <input
                type="range"
                min={10}
                max={80}
                value={Math.round((selectedAnnotation.opacity ?? 0.4) * 100)}
                onChange={(e) =>
                  onUpdateAnnotation(selectedAnnotation.id, {
                    opacity: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-brand-600"
              />
            </div>

            {renderFooterActions(selectedAnnotation.id)}
          </>
        )}

        {/* RECT / ELLIPSE / LINE / ARROW / FREEHAND EDITOR */}
        {selectedCount === 1 && isVectorStrokeType && (
          <>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Color de trazo
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {PRESET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateAnnotation(selectedAnnotation.id, { strokeColor: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-full ${
                      selectedAnnotation.strokeColor === hex
                        ? 'ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-slate-900 scale-110'
                        : ''
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={selectedAnnotation.strokeColor || '#ef4444'}
                  onChange={(e) =>
                    onUpdateAnnotation(selectedAnnotation.id, { strokeColor: e.target.value })
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </div>
            </div>

            {(selectedAnnotation.type === 'rect' || selectedAnnotation.type === 'ellipse') && (
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Relleno
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAnnotation(selectedAnnotation.id, { fillColor: 'transparent' })
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs border ${
                      !selectedAnnotation.fillColor ||
                      selectedAnnotation.fillColor === 'transparent'
                        ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Sin relleno
                  </button>
                  <input
                    type="color"
                    value={
                      selectedAnnotation.fillColor && selectedAnnotation.fillColor !== 'transparent'
                        ? selectedAnnotation.fillColor
                        : '#eef2ff'
                    }
                    onChange={(e) =>
                      onUpdateAnnotation(selectedAnnotation.id, { fillColor: e.target.value })
                    }
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                    title="Elegir color de relleno"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                <span>Grosor del borde</span>
                <span>{selectedAnnotation.strokeWidth || 2} pt</span>
              </label>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={selectedAnnotation.strokeWidth || 2}
                onChange={(e) =>
                  onUpdateAnnotation(selectedAnnotation.id, {
                    strokeWidth: Number(e.target.value),
                  })
                }
                className="w-full accent-brand-600"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                <span>Opacidad</span>
                <span>{Math.round((selectedAnnotation.opacity ?? 1) * 100)}%</span>
              </label>
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round((selectedAnnotation.opacity ?? 1) * 100)}
                onChange={(e) =>
                  onUpdateAnnotation(selectedAnnotation.id, {
                    opacity: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-brand-600"
              />
            </div>

            {selectedAnnotation.type === 'rect' && (
              <div>
                <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  <span>Rotación</span>
                  <span>{selectedAnnotation.rotation || 0}°</span>
                </label>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={selectedAnnotation.rotation || 0}
                  onChange={(e) =>
                    onUpdateAnnotation(selectedAnnotation.id, {
                      rotation: Number(e.target.value),
                    })
                  }
                  className="w-full accent-brand-600"
                />
              </div>
            )}

            {renderFooterActions(selectedAnnotation.id)}
          </>
        )}

        {/* STAMP EDITOR */}
        {selectedCount === 1 && selectedAnnotation?.type === 'stamp' && (
          <>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Texto del sello
              </label>
              <input
                type="text"
                value={selectedAnnotation.label}
                onChange={(e) =>
                  onUpdateAnnotation(selectedAnnotation.id, {
                    label: e.target.value.toUpperCase(),
                  })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-sm font-bold uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Subtítulo / Fecha
              </label>
              <input
                type="text"
                value={selectedAnnotation.subtext || ''}
                onChange={(e) =>
                  onUpdateAnnotation(selectedAnnotation.id, { subtext: e.target.value })
                }
                placeholder="Opcional"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Color
              </label>
              <div className="flex items-center gap-2">
                {['#059669', '#dc2626', '#4f46e5', '#475569', '#d97706'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateAnnotation(selectedAnnotation.id, { color: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-full ${
                      selectedAnnotation.color === hex
                        ? 'ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-slate-900 scale-110'
                        : ''
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={selectedAnnotation.color || '#059669'}
                  onChange={(e) =>
                    onUpdateAnnotation(selectedAnnotation.id, { color: e.target.value })
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </div>
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                <span>Rotación</span>
                <span>{selectedAnnotation.rotation || 0}°</span>
              </label>
              <input
                type="range"
                min={-45}
                max={45}
                value={selectedAnnotation.rotation || 0}
                onChange={(e) =>
                  onUpdateAnnotation(selectedAnnotation.id, { rotation: Number(e.target.value) })
                }
                className="w-full accent-brand-600"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                <span>Opacidad</span>
                <span>{Math.round((selectedAnnotation.opacity ?? 0.88) * 100)}%</span>
              </label>
              <input
                type="range"
                min={25}
                max={100}
                value={Math.round((selectedAnnotation.opacity ?? 0.88) * 100)}
                onChange={(e) =>
                  onUpdateAnnotation(selectedAnnotation.id, {
                    opacity: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-brand-600"
              />
            </div>

            {renderFooterActions(selectedAnnotation.id)}
          </>
        )}

        {/* TEXT ANNOTATION EDITOR */}
        {selectedCount === 1 && selectedAnnotation?.type === 'text' && (
          <>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Contenido
              </label>
              <textarea
                rows={3}
                value={selectedAnnotation.text}
                onChange={(e) =>
                  onUpdateAnnotation(selectedAnnotation.id, { text: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Tipografía
                </label>
                <select
                  value={selectedAnnotation.fontFamily || 'Helvetica'}
                  onChange={(e) =>
                    onUpdateAnnotation(selectedAnnotation.id, { fontFamily: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="Helvetica">Helvetica (Sans)</option>
                  <option value="TimesRoman">Times (Serif)</option>
                  <option value="Courier">Courier (Mono)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Tamaño ({selectedAnnotation.fontSize || 16} pt)
                </label>
                <input
                  type="number"
                  min={8}
                  max={72}
                  value={selectedAnnotation.fontSize || 16}
                  onChange={(e) =>
                    onUpdateAnnotation(selectedAnnotation.id, {
                      fontSize: Math.max(8, Math.min(72, Number(e.target.value) || 16)),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Estilo</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateAnnotation(selectedAnnotation.id, { bold: !selectedAnnotation.bold })
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  selectedAnnotation.bold
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Bold className="w-3.5 h-3.5" />
                Negrita
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Color de texto
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {PRESET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateAnnotation(selectedAnnotation.id, { color: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      selectedAnnotation.color === hex
                        ? 'ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-slate-900 scale-110'
                        : 'hover:scale-105'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={selectedAnnotation.color || '#111827'}
                  onChange={(e) =>
                    onUpdateAnnotation(selectedAnnotation.id, { color: e.target.value })
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Fondo del cuadro
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAnnotation(selectedAnnotation.id, { backgroundColor: 'transparent' })
                  }
                  className={`px-2.5 py-1 rounded-lg text-xs border ${
                    !selectedAnnotation.backgroundColor ||
                    selectedAnnotation.backgroundColor === 'transparent'
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Transparente
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAnnotation(selectedAnnotation.id, { backgroundColor: '#ffffff' })
                  }
                  className={`px-2.5 py-1 rounded-lg text-xs border ${
                    selectedAnnotation.backgroundColor === '#ffffff'
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Blanco
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAnnotation(selectedAnnotation.id, { backgroundColor: '#fef08a' })
                  }
                  className={`px-2.5 py-1 rounded-lg text-xs border ${
                    selectedAnnotation.backgroundColor === '#fef08a'
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Resaltado
                </button>
              </div>
            </div>

            {renderFooterActions(selectedAnnotation.id)}
          </>
        )}

        {/* SIGNATURE ANNOTATION EDITOR */}
        {selectedCount === 1 && selectedAnnotation?.type === 'signature' && (
          <>
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
              <img
                src={selectedAnnotation.dataUrl}
                alt="Vista previa de firma"
                className="max-h-20 object-contain"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                <span>Ancho en página</span>
                <span>{Math.round((selectedAnnotation.width || 0.24) * 100)}%</span>
              </label>
              <input
                type="range"
                min={8}
                max={65}
                value={Math.round((selectedAnnotation.width || 0.24) * 100)}
                onChange={(e) => {
                  const nextW = Number(e.target.value) / 100;
                  const ratio =
                    (selectedAnnotation.height || 0.1) / (selectedAnnotation.width || 0.24);
                  onUpdateAnnotation(selectedAnnotation.id, {
                    width: nextW,
                    height: nextW * ratio,
                  });
                }}
                className="w-full accent-brand-600"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                <span>Rotación</span>
                <span>{selectedAnnotation.rotation || 0}°</span>
              </label>
              <input
                type="range"
                min={-45}
                max={45}
                value={selectedAnnotation.rotation || 0}
                onChange={(e) =>
                  onUpdateAnnotation(selectedAnnotation.id, { rotation: Number(e.target.value) })
                }
                className="w-full accent-brand-600"
              />
            </div>

            {renderFooterActions(selectedAnnotation.id)}
          </>
        )}

        {/* WATERMARK EDITOR */}
        {showWatermarkPanel && selectedCount === 0 && (
          <>
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Activar marca de agua
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Se aplica a todas las páginas
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={watermark.enabled}
                onClick={() => onUpdateWatermark({ enabled: !watermark.enabled })}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  watermark.enabled ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    watermark.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Texto de marca de agua
              </label>
              <input
                type="text"
                value={watermark.text}
                onChange={(e) => onUpdateWatermark({ text: e.target.value, enabled: true })}
                placeholder="Ej. CONFIDENCIAL"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {WATERMARK_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onUpdateWatermark({ text: preset, enabled: true })}
                    className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-500/20 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-300 transition-colors"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Distribución
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateWatermark({ mode: 'center' })}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                    watermark.mode === 'center'
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <AlignCenter className="w-3.5 h-3.5" />
                  Centrada
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateWatermark({ mode: 'tiled' })}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                    watermark.mode === 'tiled'
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Grid2x2 className="w-3.5 h-3.5" />
                  Mosaico
                </button>
              </div>
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                <span>Opacidad</span>
                <span>{Math.round((watermark.opacity ?? 0.2) * 100)}%</span>
              </label>
              <input
                type="range"
                min={5}
                max={90}
                value={Math.round((watermark.opacity ?? 0.2) * 100)}
                onChange={(e) => onUpdateWatermark({ opacity: Number(e.target.value) / 100 })}
                className="w-full accent-brand-600"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                <span>Tamaño de fuente</span>
                <span>{watermark.fontSize || 48} pt</span>
              </label>
              <input
                type="range"
                min={18}
                max={110}
                value={watermark.fontSize || 48}
                onChange={(e) => onUpdateWatermark({ fontSize: Number(e.target.value) })}
                className="w-full accent-brand-600"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                <span>Ángulo</span>
                <span>{watermark.angle ?? -45}°</span>
              </label>
              <input
                type="range"
                min={-90}
                max={90}
                value={watermark.angle ?? -45}
                onChange={(e) => onUpdateWatermark({ angle: Number(e.target.value) })}
                className="w-full accent-brand-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Color
              </label>
              <div className="flex items-center gap-2">
                {['#64748b', '#dc2626', '#4f46e5', '#047857', '#111827'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateWatermark({ color: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-full ${
                      watermark.color === hex
                        ? 'ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-slate-900 scale-110'
                        : ''
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={watermark.color || '#64748b'}
                  onChange={(e) => onUpdateWatermark({ color: e.target.value })}
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
