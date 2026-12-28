import React, { useState, useMemo, useEffect } from 'react';
import { X, Scissors, Download, Loader2, AlertCircle } from 'lucide-react';
import { parsePageRanges } from '../utils/pageRangeParser';

export default function SplitExtractModal({
  isOpen,
  onClose,
  totalPages,
  currentPageIndex,
  defaultName,
  onExtractPages,
}) {
  const [rangeInput, setRangeInput] = useState('1');
  const [fileName, setFileName] = useState('paginas-extraidas.pdf');
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setRangeInput(`${currentPageIndex + 1}`);
      const base = (defaultName || 'documento').replace(/\.pdf$/i, '');
      setFileName(`${base}-extraido.pdf`);
    }
  }, [isOpen, currentPageIndex, defaultName]);

  const parsed = useMemo(
    () => parsePageRanges(rangeInput, totalPages),
    [rangeInput, totalPages]
  );

  if (!isOpen) return null;

  const applyPreset = (type) => {
    if (type === 'current') {
      setRangeInput(`${currentPageIndex + 1}`);
    } else if (type === 'firstHalf') {
      const mid = Math.max(1, Math.ceil(totalPages / 2));
      setRangeInput(mid === 1 ? '1' : `1-${mid}`);
    } else if (type === 'secondHalf') {
      const mid = Math.ceil(totalPages / 2);
      setRangeInput(mid >= totalPages ? `${totalPages}` : `${mid + 1}-${totalPages}`);
    } else if (type === 'odd') {
      const nums = [];
      for (let i = 1; i <= totalPages; i += 2) nums.push(i);
      setRangeInput(nums.join(', '));
    } else if (type === 'even') {
      const nums = [];
      for (let i = 2; i <= totalPages; i += 2) nums.push(i);
      setRangeInput(nums.length ? nums.join(', ') : '1');
    }
  };

  const handleConfirm = async () => {
    if (parsed.error || parsed.indices.length === 0) return;
    setIsProcessing(true);
    try {
      await onExtractPages(parsed.indices, fileName);
      onClose();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scissors className="w-5 h-5 text-brand-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Dividir / Extraer páginas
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
        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Extrae las páginas que necesites en un nuevo archivo PDF independiente (incluye tus
            rotaciones, textos, firmas y marca de agua actuales). Documento actual:{' '}
            <strong className="text-slate-700 dark:text-slate-200">{totalPages} páginas</strong>.
          </p>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Rango de páginas (ej. 1-3, 5, 7-9)
            </label>
            <input
              type="text"
              value={rangeInput}
              onChange={(e) => setRangeInput(e.target.value)}
              placeholder="Ej. 1-3, 5"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            {parsed.error ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-500">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {parsed.error}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                Se extraerán {parsed.indices.length}{' '}
                {parsed.indices.length === 1 ? 'página' : 'páginas'}.
              </p>
            )}
          </div>

          {/* Quick presets */}
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Selección rápida:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'current', label: `Página actual (${currentPageIndex + 1})` },
                { id: 'firstHalf', label: 'Primera mitad' },
                { id: 'secondHalf', label: 'Segunda mitad' },
                { id: 'odd', label: 'Impares' },
                { id: 'even', label: 'Pares' },
              ].map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-500/20 text-slate-700 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-300 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Nombre del archivo resultante
            </label>
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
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
            disabled={isProcessing || !!parsed.error || parsed.indices.length === 0}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
          >
            {isProcessing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Extraer y descargar PDF
          </button>
        </div>
      </div>
    </div>
  );
}
