import React, { useRef, useState, useEffect } from 'react';
import {
  FileText,
  FolderOpen,
  FilePlus2,
  Download,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  RotateCw,
  LayoutGrid,
  FileOutput,
  MousePointer2,
  Type,
  Highlighter,
  Shapes,
  Square,
  Circle,
  Minus,
  ArrowUpRight,
  Pencil,
  Stamp,
  PenTool,
  Droplets,
  Hash,
  Cpu,
  Undo2,
  Redo2,
  Scissors,
  Copy,
  ClipboardPaste,
  CopyPlus,
  Trash2,
  Sun,
  Moon,
  PanelLeft,
  PanelRight,
  Loader2,
  ScanSearch,
  Check,
  Eye,
} from 'lucide-react';

const SHAPE_TOOLS = [
  { id: 'highlight', label: 'Resaltador', icon: Highlighter },
  { id: 'rect', label: 'Rectángulo', icon: Square },
  { id: 'ellipse', label: 'Elipse', icon: Circle },
  { id: 'line', label: 'Línea', icon: Minus },
  { id: 'arrow', label: 'Flecha', icon: ArrowUpRight },
  { id: 'freehand', label: 'Trazo libre', icon: Pencil },
];

export default function TopToolbar({
  documentName,
  onDocumentNameChange,
  onOpenNewFiles,
  onAppendFiles,
  onExportPdf,
  isExporting,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  currentPageIndex,
  totalPages,
  onPageChange,
  zoom,
  onZoomChange,
  onFitToWidth,
  onRotateCurrentPage,
  onOpenOrganizer,
  onOpenSplitModal,
  activeTool,
  onSelectTool,
  onOpenStampModal,
  onOpenSignatureModal,
  onOpenHeaderFooterModal,
  headerFooterEnabled,
  onOpenPythonModal,
  pythonConnected,
  showWatermarkPanel,
  onToggleWatermarkPanel,
  watermarkEnabled,
  hasSelectedObject,
  hasClipboard,
  onCutSelected,
  onCopySelected,
  onPasteClipboard,
  onDuplicateSelected,
  onDeleteSelected,
  showSidebar,
  onToggleSidebar,
  showRightPanel,
  onToggleRightPanel,
  darkMode,
  onToggleDarkMode,
  editExistingMode = false,
  isDetectingElements = false,
  onToggleEditExisting,
  pendingEditsCount = 0,
  isApplyingEdits = false,
  onApplyPendingEdits,
  onReturnToViewer,
}) {
  const openInputRef = useRef(null);
  const appendInputRef = useRef(null);
  const shapesMenuRef = useRef(null);
  const [shapesOpen, setShapesOpen] = useState(false);

  const zoomOptions = [0.5, 0.75, 1, 1.15, 1.25, 1.5, 2];

  useEffect(() => {
    if (!shapesOpen) return;
    const handleOutside = (e) => {
      if (shapesMenuRef.current && !shapesMenuRef.current.contains(e.target)) {
        setShapesOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [shapesOpen]);

  const handleOpenChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) onOpenNewFiles(files);
    e.target.value = '';
  };

  const handleAppendChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) onAppendFiles(files);
    e.target.value = '';
  };

  const activeShapeMeta = SHAPE_TOOLS.find((s) => s.id === activeTool) || null;
  const ActiveShapeIcon = activeShapeMeta?.icon || Shapes;

  const toolBtn = (isActive) =>
    `inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
      isActive
        ? 'bg-brand-600 text-white shadow-sm'
        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
    }`;

  return (
    <header className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 select-none z-30">
      {/* Hidden file inputs */}
      <input
        ref={openInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={handleOpenChange}
      />
      <input
        ref={appendInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={handleAppendChange}
      />

      {/* NIVEL 1: Documento, Navegación, Zoom, Estado Python, Tema y Exportar */}
      <div className="h-12 px-3 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80">
        {/* Izquierda: Miniaturas + Marca + Archivo */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            className={`p-1.5 rounded-lg transition-colors shrink-0 ${
              showSidebar
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title={showSidebar ? 'Ocultar panel de miniaturas' : 'Mostrar panel de miniaturas'}
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 min-w-0 pr-2 border-r border-slate-200 dark:border-slate-800">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-brand-500 to-indigo-700 flex items-center justify-center text-white shrink-0 shadow-sm">
              <FileText className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={documentName}
              onChange={(e) => onDocumentNameChange(e.target.value)}
              title={documentName}
              className="w-36 sm:w-48 lg:w-56 bg-transparent text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-brand-500 rounded px-1.5 py-0.5 truncate"
            />
          </div>

          <button
            type="button"
            onClick={() => openInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap transition-colors"
            title="Cargar un nuevo archivo PDF"
          >
            <FolderOpen className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span className="hidden md:inline">Abrir PDF</span>
          </button>

          <button
            type="button"
            onClick={() => appendInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap transition-colors"
            title="Unir otro PDF al final del documento actual"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-brand-500" />
            <span className="hidden xl:inline">Unir</span>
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

          <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg px-1 py-0.5 border border-slate-200/80 dark:border-slate-700">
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
              title="Ajustar página al ancho disponible"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="hidden lg:inline">Ajustar</span>
            </button>
          </div>
        </div>

        {/* Derecha: Volver a Visor, Estado Python, Panel derecho, Tema y Exportar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onReturnToViewer}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap transition-colors"
            title="Volver a la vista limpia del visor (Imprimir / Compartir / Descargar)"
          >
            <Eye className="w-3.5 h-3.5 text-brand-500" />
            <span className="hidden md:inline">Visor</span>
          </button>
          <button
            type="button"
            onClick={onOpenPythonModal}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              pythonConnected
                ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
            title={
              pythonConnected
                ? 'Motor Python conectado (OCR, Compresión, Inspección)'
                : 'Motor Python desconectado (clic para abrir opciones)'
            }
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                pythonConnected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <Cpu className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">
              {pythonConnected ? 'Python OK' : 'Python Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleRightPanel}
            className={`p-1.5 rounded-lg transition-colors ${
              showRightPanel
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title={showRightPanel ? 'Ocultar panel derecho' : 'Mostrar panel derecho'}
          >
            <PanelRight className="w-4 h-4" />
          </button>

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
            onClick={onExportPdf}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm shadow-brand-600/20 whitespace-nowrap transition-colors disabled:opacity-60"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Exportar</span>
          </button>
        </div>
      </div>

      {/* NIVEL 2: Herramientas agrupadas con divisores sutiles */}
      <div className="h-11 px-3 bg-slate-50/90 dark:bg-slate-900/60 flex items-center justify-between gap-3 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {/* Grupo 1: Historial */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors"
              title="Deshacer (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Deshacer</span>
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors"
              title="Rehacer (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Rehacer</span>
            </button>
          </div>

          <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1.5" />

          {/* Grupo 2: Contenido y Anotaciones */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onSelectTool('select')}
              className={toolBtn(activeTool === 'select')}
              title="Seleccionar y mover objetos (Esc)"
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Seleccionar</span>
            </button>

            <button
              type="button"
              onClick={onToggleEditExisting}
              disabled={isDetectingElements}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                editExistingMode
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25'
              }`}
              title="Detectar y editar texto e imágenes/firmas que ya existen en el PDF (Motor Python)"
            >
              {isDetectingElements ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ScanSearch className="w-3.5 h-3.5" />
              )}
              <span>Editar existente</span>
            </button>

            {editExistingMode && pendingEditsCount > 0 && (
              <button
                type="button"
                disabled={isApplyingEdits}
                onClick={onApplyPendingEdits}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shadow-sm disabled:opacity-50"
                title="Aplicar modificaciones al PDF y recargar"
              >
                {isApplyingEdits ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Aplicar ({pendingEditsCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectTool(activeTool === 'text' ? 'select' : 'text')}
              className={toolBtn(activeTool === 'text')}
              title="Agregar cuadro de texto"
            >
              <Type className="w-3.5 h-3.5" />
              <span>Texto</span>
            </button>

            {/* Menú desplegable de Formas y Dibujo */}
            <div ref={shapesMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setShapesOpen((o) => !o)}
                className={toolBtn(Boolean(activeShapeMeta))}
                title="Resaltador y formas vectoriales"
              >
                <ActiveShapeIcon className="w-3.5 h-3.5" />
                <span>{activeShapeMeta ? activeShapeMeta.label : 'Formas'}</span>
                <ChevronDown className="w-3 h-3 opacity-75" />
              </button>

              {shapesOpen && (
                <div className="fixed mt-1.5 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-50">
                  {SHAPE_TOOLS.map((shape) => {
                    const Icon = shape.icon;
                    const isAct = activeTool === shape.id;
                    return (
                      <button
                        key={shape.id}
                        type="button"
                        onClick={() => {
                          onSelectTool(isAct ? 'select' : shape.id);
                          setShapesOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 transition-colors ${
                          isAct
                            ? 'bg-brand-50 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{shape.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenStampModal}
              className={toolBtn(false)}
              title="Insertar sello rápido"
            >
              <Stamp className="w-3.5 h-3.5" />
              <span>Sello</span>
            </button>

            <button
              type="button"
              onClick={onOpenSignatureModal}
              className={toolBtn(false)}
              title="Dibujar o subir firma"
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Firmar</span>
            </button>

            <button
              type="button"
              onClick={onOpenHeaderFooterModal}
              className={`relative ${toolBtn(false)}`}
              title="Numeración de páginas, encabezado y pie"
            >
              <Hash className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Numeración</span>
              {headerFooterEnabled && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 absolute top-1 right-1" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleWatermarkPanel}
              className={`relative ${toolBtn(showWatermarkPanel)}`}
              title="Configurar marca de agua"
            >
              <Droplets className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Marca de agua</span>
              {watermarkEnabled && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 absolute top-1 right-1" />
              )}
            </button>
          </div>

          <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1.5" />

          {/* Grupo 3: Páginas */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onOpenOrganizer}
              className={toolBtn(false)}
              title="Organizar páginas en cuadrícula"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Organizar</span>
            </button>
            <button
              type="button"
              onClick={onOpenSplitModal}
              className={toolBtn(false)}
              title="Dividir o extraer rangos de páginas"
            >
              <FileOutput className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Dividir</span>
            </button>
            <button
              type="button"
              onClick={onRotateCurrentPage}
              className="p-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
              title="Rotar página actual 90°"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Grupo 4: Edición de objeto (Cortar, Copiar, Pegar, Duplicar, Eliminar) */}
        <div className="flex items-center gap-0.5 pl-2 border-l border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={onCutSelected}
            disabled={!hasSelectedObject}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors"
            title="Cortar objeto (Ctrl+X)"
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onCopySelected}
            disabled={!hasSelectedObject}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors"
            title="Copiar objeto (Ctrl+C)"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onPasteClipboard}
            disabled={!hasClipboard}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors"
            title="Pegar objeto (Ctrl+V)"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDuplicateSelected}
            disabled={!hasSelectedObject}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors"
            title="Duplicar objeto"
          >
            <CopyPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!hasSelectedObject}
            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-30 transition-colors"
            title="Eliminar objeto (Supr)"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
