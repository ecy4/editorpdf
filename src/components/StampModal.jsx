import React, { useState } from 'react';
import { X, Stamp, Check, Calendar } from 'lucide-react';

const PRESET_STAMPS = [
  { label: 'APROBADO', color: '#059669' },
  { label: 'RECHAZADO', color: '#dc2626' },
  { label: 'CONFIDENCIAL', color: '#b91c1c' },
  { label: 'BORRADOR', color: '#475569' },
  { label: 'FIRMADO', color: '#4f46e5' },
  { label: 'URGENTE', color: '#d97706' },
];

function getTodayFormatted() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export default function StampModal({ isOpen, onClose, onInsertStamp }) {
  const [label, setLabel] = useState('APROBADO');
  const [color, setColor] = useState('#059669');
  const [includeDate, setIncludeDate] = useState(true);
  const [customSubtext, setCustomSubtext] = useState('');
  const [rotation, setRotation] = useState(-8);
  const [opacity, setOpacity] = useState(0.88);

  if (!isOpen) return null;

  const effectiveSubtext = includeDate
    ? customSubtext.trim()
      ? `${customSubtext.trim()} · ${getTodayFormatted()}`
      : getTodayFormatted()
    : customSubtext.trim();

  const handleConfirm = () => {
    if (!label.trim()) return;
    onInsertStamp({
      label: label.trim().toUpperCase(),
      subtext: effectiveSubtext,
      color,
      rotation,
      opacity,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Stamp className="w-5 h-5 text-brand-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Insertar sello rápido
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
          {/* Presets */}
          <div>
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Sellos predefinidos
            </span>
            <div className="grid grid-cols-3 gap-2">
              {PRESET_STAMPS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setLabel(preset.label);
                    setColor(preset.color);
                  }}
                  style={{
                    borderColor: preset.color,
                    color: preset.color,
                  }}
                  className={`py-2 px-2 rounded-xl border-2 text-xs font-extrabold tracking-wider transition-all ${
                    label === preset.label && color === preset.color
                      ? 'ring-2 ring-brand-500 ring-offset-2 dark:ring-offset-slate-900 scale-[1.02]'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Custom text & subtext */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Texto del sello
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ej. REVISADO"
                maxLength={24}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-semibold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Subtítulo opcional
              </label>
              <input
                type="text"
                value={customSubtext}
                onChange={(e) => setCustomSubtext(e.target.value)}
                placeholder="Ej. Dept. Legal"
                maxLength={28}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Date toggle + color + angle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDate}
                onChange={(e) => setIncludeDate(e.target.checked)}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              Incluir fecha ({getTodayFormatted()})
            </label>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">Color:</span>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                <span>Inclinación</span>
                <span>{rotation}°</span>
              </label>
              <input
                type="range"
                min={-30}
                max={30}
                value={rotation}
                onChange={(e) => setRotation(Number(e.target.value))}
                className="w-full accent-brand-600"
              />
            </div>
            <div>
              <label className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                <span>Opacidad</span>
                <span>{Math.round(opacity * 100)}%</span>
              </label>
              <input
                type="range"
                min={30}
                max={100}
                value={Math.round(opacity * 100)}
                onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                className="w-full accent-brand-600"
              />
            </div>
          </div>

          {/* Live preview */}
          <div className="h-28 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden">
            <div
              style={{
                borderColor: color,
                color,
                opacity,
                transform: `rotate(${rotation}deg)`,
              }}
              className="px-5 py-2 border-[3px] rounded-md text-center select-none shadow-sm"
            >
              <div className="border border-current/70 px-3 py-1">
                <div className="text-lg font-black tracking-widest leading-none">
                  {(label || 'SELLO').toUpperCase()}
                </div>
                {effectiveSubtext && (
                  <div className="text-[10px] font-semibold tracking-wide mt-1 opacity-90">
                    {effectiveSubtext}
                  </div>
                )}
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
            disabled={!label.trim()}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            Insertar sello
          </button>
        </div>
      </div>
    </div>
  );
}
