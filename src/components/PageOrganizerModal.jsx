import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  LayoutGrid,
  RotateCw,
  Trash2,
  FilePlus2,
  Scissors,
  CheckSquare,
  Square,
  GripVertical,
} from 'lucide-react';
import { renderPageToCanvas } from '../engine/pdfRenderer';

function GridPageCard({
  page,
  index,
  sourceFile,
  isChecked,
  onToggleCheck,
  onRotate,
  onDelete,
  canDelete,
  onDragStart,
  onDragOver,
  onDrop,
  isDragOver,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let active = true;
    async function render() {
      if (!sourceFile?.pdfJsDoc || !canvasRef.current) return;
      try {
        await renderPageToCanvas(
          sourceFile.pdfJsDoc,
          page.sourcePageIndex,
          canvasRef.current,
          0.36,
          page.rotation,
          { highQuality: false, doubleBuffer: false }
        );
      } catch {
        // Ignorar si se cancela
      }
    }
    if (active) render();
    return () => {
      active = false;
    };
  }, [sourceFile, page.sourcePageIndex, page.rotation]);

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={(e) => onDrop(e, index)}
      onClick={() => onToggleCheck(page.uid)}
      className={`group relative rounded-2xl border p-3 cursor-pointer transition-all select-none ${
        isDragOver
          ? 'border-brand-500 ring-2 ring-brand-500/40 bg-brand-50 dark:bg-brand-500/15'
          : isChecked
          ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-500/15 shadow-md'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
      }`}
    >
      {/* Top row: selection checkbox + quick actions */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          {isChecked ? (
            <CheckSquare className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          ) : (
            <Square className="w-4 h-4 text-slate-400" />
          )}
          <span>Página {index + 1}</span>
        </div>

        <div className="flex items-center gap-1">
          <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRotate(page.uid);
            }}
            className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
            title="Rotar 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canDelete}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(page.uid);
            }}
            className="p-1 rounded-md text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-30"
            title="Eliminar página"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Thumbnail canvas */}
      <div className="h-44 flex items-center justify-center bg-slate-100 dark:bg-slate-950 rounded-xl p-2 overflow-hidden">
        <canvas ref={canvasRef} className="max-h-full max-w-full w-auto h-auto rounded shadow" />
      </div>

      {/* Source file name badge */}
      <p
        className="mt-2 text-[10px] text-slate-500 dark:text-slate-400 truncate text-center"
        title={sourceFile?.name}
      >
        {sourceFile?.name}
      </p>
    </div>
  );
}

export default function PageOrganizerModal({
  isOpen,
  onClose,
  pages,
  sourceFiles,
  onRotatePages,
  onDeletePages,
  onReorderPages,
  onExtractSelection,
  onAppendFiles,
}) {
  const [selectedUids, setSelectedUids] = useState([]);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) setSelectedUids([]);
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleSelect = (uid) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const selectAll = () => {
    if (selectedUids.length === pages.length) {
      setSelectedUids([]);
    } else {
      setSelectedUids(pages.map((p) => p.uid));
    }
  };

  const handleBulkRotate = () => {
    if (selectedUids.length === 0) return;
    onRotatePages(selectedUids);
  };

  const handleBulkDelete = () => {
    if (selectedUids.length === 0 || selectedUids.length >= pages.length) return;
    onDeletePages(selectedUids);
    setSelectedUids([]);
  };

  const handleBulkExtract = async () => {
    if (selectedUids.length === 0) return;
    const indices = pages
      .map((p, idx) => (selectedUids.includes(p.uid) ? idx : -1))
      .filter((idx) => idx !== -1);
    await onExtractSelection(indices, 'seleccion-extraida.pdf');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-6xl h-[88vh] rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <LayoutGrid className="w-5 h-5 text-brand-500" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-none">
                Organizar páginas
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Arrastra para reordenar, selecciona varias páginas para rotar, extraer o eliminar.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <X className="w-4 h-4" />
            Listo
          </button>
        </div>

        {/* Bulk action toolbar */}
        <div className="px-6 py-3 bg-white/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={selectAll}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {selectedUids.length === pages.length
                ? 'Deseleccionar todo'
                : 'Seleccionar todo'}
            </button>

            <span className="text-xs text-slate-500 dark:text-slate-400 px-1">
              {selectedUids.length} seleccionada(s)
            </span>

            <div className="w-px h-5 bg-slate-300 dark:bg-slate-700 mx-1" />

            <button
              type="button"
              disabled={selectedUids.length === 0}
              onClick={handleBulkRotate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Rotar selección
            </button>

            <button
              type="button"
              disabled={selectedUids.length === 0}
              onClick={handleBulkExtract}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40"
            >
              <Scissors className="w-3.5 h-3.5" />
              Extraer selección
            </button>

            <button
              type="button"
              disabled={selectedUids.length === 0 || selectedUids.length >= pages.length}
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Eliminar selección
            </button>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                if (files.length > 0) onAppendFiles(files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 border border-brand-200 dark:border-brand-500/30 hover:bg-brand-100 dark:hover:bg-brand-500/25"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Insertar otro PDF
            </button>
          </div>
        </div>

        {/* Pages grid */}
        <div
          className="flex-1 overflow-y-auto p-6"
          onDragEnd={() => {
            setDragIndex(null);
            setDragOverIndex(null);
          }}
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {pages.map((page, index) => (
              <GridPageCard
                key={page.uid}
                page={page}
                index={index}
                sourceFile={sourceFiles[page.fileId]}
                isChecked={selectedUids.includes(page.uid)}
                onToggleCheck={toggleSelect}
                onRotate={(uid) => onRotatePages([uid])}
                onDelete={(uid) => onDeletePages([uid])}
                canDelete={pages.length > 1}
                onDragStart={(e, i) => {
                  setDragIndex(i);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e, i) => {
                  e.preventDefault();
                  if (dragOverIndex !== i) setDragOverIndex(i);
                }}
                onDrop={(e, targetIdx) => {
                  e.preventDefault();
                  if (dragIndex !== null && dragIndex !== targetIdx) {
                    onReorderPages(dragIndex, targetIdx);
                  }
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                isDragOver={dragOverIndex === index && dragIndex !== index}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
