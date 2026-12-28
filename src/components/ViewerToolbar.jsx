import React, { useRef } from 'react';
import {
  FileText,
  FolderOpen,
  PanelLeft,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Pencil,
  Share2,
  Download,
  Printer,
  Sun,
  Moon,
  Loader2,
} from 'lucide-react';

export default function ViewerToolbar({
  documentName,
  onOpenNewFiles,
  currentPageIndex,
  totalPages,
  onPageChange,
  zoom,
  onZoomChange,
  onFitToWidth,
  showSidebar,
  onToggleSidebar,
  darkMode,
  onToggleDarkMode,
  onEnterEditor,
  onSharePdf,
  onDownloadPdf,
  onPrintPdf,
  isBusyAction = false,
}) {
  const openInputRef = useRef(null);
  const zoomOptions = [0.5, 0.75, 1, 1.15, 1.25, 1.5, 2];

  const handleOpenChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) onOpenNewFiles(files);
    e.target.value = '';
  };

  return (
    <header className="h-14 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 flex items-center justify-between gap-3 select-none z-30">
      <input
        ref={openInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={handleOpenChange}
      />

      {/* Izquierda: Miniaturas + Marca + Nombre del documento + Abrir */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className={`p-1.5 rounded-lg transition-colors shrink-0 ${
            showSidebar
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
              : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title={showSidebar ? 'Ocultar miniaturas' : 'Mostrar miniaturas'}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0 pr-2 border-r border-slate-200 dark:border-slate-800">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-brand-500 to-indigo-700 flex items-center justify-center text-white shrink-0 shadow-sm">
            <FileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p
              title={documentName}
              className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[160px] sm:max-w-[220px] lg:max-w-[280px] leading-tight"
            >
              {documentName}
            </p>
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-none mt-0.5">
              Visor local · {totalPages} {totalPages === 1 ? 'página' : 'páginas'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap transition-colors"
          title="Abrir otro archivo PDF"
        >
          <FolderOpen className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          <span className="hidden lg:inline">Abrir PDF</span>
        </button>
      </div>

      {/* Centro: Navegación de páginas y Zoom */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg px-1 py-0.5 border border-slate-200/80 dark:border-slate-700">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(0, currentPageIndex - 1))}
            disabled={currentPageIndex <= 0}
            className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 transition-colors"
            title="Página anterior (←)"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-semibold px-2 tabular-nums text-slate-700 dark:text-slate-200">
            {currentPageIndex + 1} / {totalPages}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages - 1, currentPageIndex + 1))}
            disabled={currentPageIndex >= totalPages - 1}
            className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35 transition-colors"
            title="Página siguiente (→)"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg px-1 py-0.5 border border-slate-200/80 dark:border-slate-700">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(0.5, Number((zoom - 0.15).toFixed(2))))}
            className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 transition-colors"
            title="Alejar"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <select
            value={zoomOptions.includes(zoom) ? zoom : 'custom'}
            onChange={(e) => {
              if (e.target.value !== 'custom') onZoomChange(Number(e.target.value));
            }}
            className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none px-1 cursor-pointer"
            title="Nivel de zoom"
          >
            {!zoomOptions.includes(zoom) && (
              <option value="custom" className="dark:bg-slate-800">
                {Math.round(zoom * 100)}%
              </option>
            )}
            {zoomOptions.map((z) => (
              <option key={z} value={z} className="dark:bg-slate-800">
                {Math.round(z * 100)}%
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(2.5, Number((zoom + 0.15).toFixed(2))))}
            className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 transition-colors"
            title="Acercar"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-0.5" />
          <button
            type="button"
            onClick={onFitToWidth}
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
            title="Ajustar al ancho"
          >
            <Maximize2 className="w-3 h-3" />
            <span className="hidden xl:inline">Ajustar</span>
          </button>
        </div>
      </div>

      {/* Derecha: Acciones directas (Imprimir, Descargar, Compartir, Tema, Editar) */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={isBusyAction}
          onClick={onPrintPdf}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap transition-colors"
          title="Imprimir PDF"
        >
          <Printer className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Imprimir</span>
        </button>

        <button
          type="button"
          disabled={isBusyAction}
          onClick={onDownloadPdf}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap transition-colors"
          title="Descargar PDF"
        >
          {isBusyAction ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          <span className="hidden md:inline">Descargar</span>
        </button>

        <button
          type="button"
          disabled={isBusyAction}
          onClick={onSharePdf}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap transition-colors"
          title="Compartir PDF"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Compartir</span>
        </button>

        <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-0.5" />

        <button
          type="button"
          onClick={onToggleDarkMode}
          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onEnterEditor}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm shadow-brand-600/20 whitespace-nowrap transition-colors"
          title="Abrir todas las herramientas de edición de FolioPDF Studio"
        >
          <Pencil className="w-3.5 h-3.5" />
          <span>Ir a edición</span>
        </button>
      </div>
    </header>
  );
}
