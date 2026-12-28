import React, { useRef, useState } from 'react';
import {
  FileUp,
  ShieldCheck,
  Layers,
  Scissors,
  Type,
  PenTool,
  Droplets,
  Sparkles,
  Sun,
  Moon,
  FileText,
  LockOpen,
  ArrowLeftRight,
} from 'lucide-react';
import { CONVERTIBLE_TO_PDF_EXTENSIONS, isConvertibleToPdfFile } from '../utils/pythonEngineClient';

export default function DropzoneEmptyState({
  onFilesSelected,
  onCreateSamplePdf,
  onOpenUnlockModal,
  onOpenConvertModal,
  darkMode,
  onToggleDarkMode,
  isLoading,
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []).filter(
      (f) =>
        f.type === 'application/pdf' ||
        f.name.toLowerCase().endsWith('.pdf') ||
        isConvertibleToPdfFile(f)
    );
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const handleInputChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onFilesSelected(files);
    }
    e.target.value = '';
  };

  const features = [
    {
      icon: Layers,
      title: 'Organizar y Unir',
      desc: 'Combina múltiples PDFs, reordena con drag & drop, rota o elimina páginas.',
    },
    {
      icon: Scissors,
      title: 'Dividir y Extraer',
      desc: 'Extrae rangos exactos (ej. 1-3, 5) en nuevos archivos sin perder calidad.',
    },
    {
      icon: Type,
      title: 'Texto y Edición',
      desc: 'Agrega cuadros de texto configurables directamente sobre cualquier página.',
    },
    {
      icon: PenTool,
      title: 'Firmar Documentos',
      desc: 'Dibuja tu firma a mano alzada o inserta tu firma en imagen PNG transparente.',
    },
    {
      icon: Droplets,
      title: 'Marcas de Agua',
      desc: 'Estampa texto en modo centrado o mosaico con opacidad y ángulo a medida.',
    },
    {
      icon: ShieldCheck,
      title: '100% Privado y Local',
      desc: 'Todo se procesa en tu navegador. Ningún documento se sube a la nube.',
    },
  ];

  return (
    <div className="h-full w-full flex flex-col bg-slate-50 dark:bg-slate-950 overflow-y-auto">
      {/* Top minimal bar */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-indigo-700 flex items-center justify-center text-white shadow-md shadow-brand-500/20">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white leading-none">
              FolioPDF
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Estudio PDF Local · Open-Source
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
            <ShieldCheck className="w-3.5 h-3.5" />
            Procesamiento 100% local
          </span>
          <button
            onClick={onToggleDarkMode}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
            title={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main center */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-10 max-w-5xl mx-auto w-full">
        <div className="text-center mb-8 max-w-2xl">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Edita, organiza y firma tus PDFs{' '}
            <span className="text-brand-600 dark:text-brand-400">sin subirlos a la nube</span>
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Herramienta profesional de escritorio en tu navegador. Calidad original garantizada, sin
            límites ni suscripciones.
          </p>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !isLoading && fileInputRef.current?.click()}
          className={`w-full max-w-2xl rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-all duration-200 ${
            isDragging
              ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-500/10 scale-[1.01] shadow-lg shadow-brand-500/10'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/70 hover:border-brand-400 dark:hover:border-brand-500 hover:bg-slate-50/50 dark:hover:bg-slate-900'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={`application/pdf,.pdf,${CONVERTIBLE_TO_PDF_EXTENSIONS.join(',')}`}
            multiple
            className="hidden"
            onChange={handleInputChange}
          />

          <div className="mx-auto w-16 h-16 rounded-2xl bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-4">
            <FileUp className="w-8 h-8" />
          </div>

          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isLoading
              ? 'Procesando documento...'
              : 'Arrastra PDFs o archivos de Excel, Word, PowerPoint e imágenes aquí'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
            Los archivos de Office e imágenes se convierten a PDF localmente; si seleccionas varios,
            se unen automáticamente en orden.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
            >
              <FileUp className="w-4 h-4" />
              Abrir PDF / Office
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={(e) => {
                e.stopPropagation();
                onOpenConvertModal?.();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-brand-300 dark:border-brand-500/40 bg-brand-50 dark:bg-brand-500/15 hover:bg-brand-100 dark:hover:bg-brand-500/25 text-brand-700 dark:text-brand-300 text-sm font-semibold transition-colors disabled:opacity-50"
            >
              <ArrowLeftRight className="w-4 h-4" />
              Convertir Excel / Word / Más
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={(e) => {
                e.stopPropagation();
                onCreateSamplePdf();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-brand-500" />
              Probar con PDF de ejemplo
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={(e) => {
                e.stopPropagation();
                onOpenUnlockModal();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors disabled:opacity-50"
            >
              <LockOpen className="w-4 h-4 text-emerald-500" />
              Desbloquear PDF
            </button>
          </div>
        </div>

        {/* Features grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-10 w-full">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/50 flex items-start gap-3"
              >
                <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-brand-600 dark:text-brand-400 shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {feat.title}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {feat.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
