import React, { useState, useEffect } from 'react';
import { X, Hash, Check, AlignLeft, AlignCenter, AlignRight } from 'lucide-react';
import { formatHeaderFooterText } from '../engine/pdfProcessor';

export default function HeaderFooterModal({
  isOpen,
  onClose,
  headerFooter,
  totalPages,
  onSave,
}) {
  const [draft, setDraft] = useState(headerFooter);

  useEffect(() => {
    if (isOpen) {
      setDraft(headerFooter);
    }
  }, [isOpen, headerFooter]);

  if (!isOpen) return null;

  const update = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

  const handleConfirm = () => {
    onSave(draft);
    onClose();
  };

  const previewHeader = formatHeaderFooterText(
    draft.headerText,
    Number(draft.startNumber) || 1,
    totalPages || 1
  );
  const previewFooter = formatHeaderFooterText(
    draft.footerText,
    Number(draft.startNumber) || 1,
    totalPages || 1
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Hash className="w-5 h-5 text-brand-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Numeración, encabezado y pie de página
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Enable toggle */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Activar numeración / encabezados
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Usa <code className="text-brand-600 dark:text-brand-400">{'{n}'}</code> para el número actual y{' '}
                <code className="text-brand-600 dark:text-brand-400">{'{total}'}</code> para el total.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.enabled}
              onClick={() => update({ enabled: !draft.enabled })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                draft.enabled ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  draft.enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Position */}
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Posición en la página
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'bottom', label: 'Pie de página' },
                { id: 'top', label: 'Encabezado' },
                { id: 'both', label: 'Ambos' },
              ].map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => update({ position: pos.id, enabled: true })}
                  className={`py-2 rounded-xl text-xs font-medium border transition-colors ${
                    draft.position === pos.id
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>

          {/* Header text */}
          {(draft.position === 'top' || draft.position === 'both') && (
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Texto de encabezado
              </label>
              <input
                type="text"
                value={draft.headerText}
                onChange={(e) => update({ headerText: e.target.value, enabled: true })}
                placeholder="Ej. Informe Confidencial · Página {n}"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          )}

          {/* Footer text */}
          {(draft.position === 'bottom' || draft.position === 'both') && (
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Texto de pie de página
              </label>
              <input
                type="text"
                value={draft.footerText}
                onChange={(e) => update({ footerText: e.target.value, enabled: true })}
                placeholder="Ej. Página {n} de {total}"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {['Página {n} de {total}', '{n} / {total}', '- {n} -'].map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => update({ footerText: tpl, enabled: true })}
                    className="px-2 py-0.5 rounded-md text-[11px] bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-500/20 text-slate-600 dark:text-slate-300"
                  >
                    {tpl}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Alignment + Color */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Alineación
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'left', icon: AlignLeft, label: 'Izquierda' },
                  { id: 'center', icon: AlignCenter, label: 'Centro' },
                  { id: 'right', icon: AlignRight, label: 'Derecha' },
                ].map((a) => {
                  const Icon = a.icon;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => update({ align: a.id })}
                      title={a.label}
                      className={`py-2 rounded-lg flex items-center justify-center border ${
                        draft.align === a.id
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Inicio N°
                </label>
                <input
                  type="number"
                  min={1}
                  value={draft.startNumber}
                  onChange={(e) =>
                    update({ startNumber: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Color
                </label>
                <input
                  type="color"
                  value={draft.color}
                  onChange={(e) => update({ color: e.target.value })}
                  className="w-full h-8 rounded cursor-pointer bg-transparent border-0"
                />
              </div>
            </div>
          </div>

          {/* Font size & Margin */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                <span>Tamaño</span>
                <span>{draft.fontSize} pt</span>
              </label>
              <input
                type="range"
                min={8}
                max={20}
                value={draft.fontSize}
                onChange={(e) => update({ fontSize: Number(e.target.value) })}
                className="w-full accent-brand-600"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                <span>Margen</span>
                <span>{draft.margin} pt</span>
              </label>
              <input
                type="range"
                min={14}
                max={72}
                value={draft.margin}
                onChange={(e) => update({ margin: Number(e.target.value) })}
                className="w-full accent-brand-600"
              />
            </div>
          </div>

          {/* Mini Page Preview */}
          <div className="rounded-xl bg-slate-100 dark:bg-slate-950 p-4 flex justify-center border border-slate-200 dark:border-slate-800">
            <div className="w-48 h-28 bg-white rounded shadow-sm border border-slate-200 flex flex-col justify-between p-2.5 text-[10px]">
              <div
                style={{
                  color: draft.color,
                  textAlign: draft.align,
                  opacity: draft.enabled ? 1 : 0.35,
                }}
                className="truncate min-h-[14px]"
              >
                {(draft.position === 'top' || draft.position === 'both') && previewHeader}
              </div>
              <div className="space-y-1.5 px-2 opacity-30">
                <div className="h-1.5 bg-slate-300 rounded w-3/4" />
                <div className="h-1.5 bg-slate-300 rounded w-full" />
                <div className="h-1.5 bg-slate-300 rounded w-5/6" />
              </div>
              <div
                style={{
                  color: draft.color,
                  textAlign: draft.align,
                  opacity: draft.enabled ? 1 : 0.35,
                }}
                className="truncate min-h-[14px]"
              >
                {(draft.position === 'bottom' || draft.position === 'both') && previewFooter}
              </div>
            </div>
          </div>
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
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            Aplicar cambios
          </button>
        </div>
      </div>
    </div>
  );
}
