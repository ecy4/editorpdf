import React, { useEffect, useRef, useState } from 'react';
import { RotateCw, Trash2, ArrowUp, ArrowDown, GripVertical } from 'lucide-react';
import { renderPageToCanvas } from '../engine/pdfRenderer';

function ThumbnailItem({
  page,
  index,
  total,
  sourceFile,
  isSelected,
  annotationCount,
  onSelect,
  onRotate,
  onDelete,
  onMove,
  onDragStart,
  onDragOver,
  onDrop,
  isDragOver,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function draw() {
      if (!sourceFile?.pdfJsDoc || !canvasRef.current) return;
      try {
        await renderPageToCanvas(
          sourceFile.pdfJsDoc,
          page.sourcePageIndex,
          canvasRef.current,
          0.28,
          page.rotation,
          { highQuality: false, doubleBuffer: false }
        );
      } catch {
        // Ignorar cancelaciones al reordenar rápidamente
      }
    }
    if (!cancelled) draw();
    return () => {
      cancelled = true;
    };
  }, [sourceFile, page.sourcePageIndex, page.rotation]);

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={(e) => onDrop(e, index)}
      onClick={() => onSelect(index)}
      className={`group relative rounded-xl p-2 cursor-pointer transition-all border ${
        isDragOver
          ? 'border-brand-500 ring-2 ring-brand-500/30 bg-brand-50/50 dark:bg-brand-500/10'
          : isSelected
          ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-500/15 shadow-sm'
          : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70'
      }`}
    >
      {/* Top action bar on hover */}
      <div className="flex items-center justify-between mb-1.5 px-0.5">
        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <GripVertical className="w-3 h-3 text-slate-400 cursor-grab" />
          <span>Pág. {index + 1}</span>
          {annotationCount > 0 && (
            <span
              className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300"
              title={`${annotationCount} elemento(s) añadido(s)`}
            >
              {annotationCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onMove(index, index - 1);
            }}
            disabled={index === 0}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
            title="Subir página"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onMove(index, index + 1);
            }}
            disabled={index === total - 1}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
            title="Bajar página"
          >
            <ArrowDown className="w-3 h-3" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRotate(page.uid);
            }}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
            title="Rotar 90°"
          >
            <RotateCw className="w-3 h-3" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(page.uid);
            }}
            disabled={total <= 1}
            className="p-1 rounded text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-30"
            title="Eliminar página"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Canvas preview */}
      <div className="flex items-center justify-center bg-slate-200/70 dark:bg-slate-950/60 rounded-lg p-1.5 overflow-hidden min-h-[110px]">
        <canvas
          ref={canvasRef}
          className="max-w-full h-auto rounded shadow-sm bg-white"
        />
      </div>
    </div>
  );
}

export default function ThumbnailSidebar({
  pages,
  sourceFiles,
  annotations,
  currentPageIndex,
  onSelectPage,
  onRotatePage,
  onDeletePage,
  onReorderPages,
}) {
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  const handleDragStart = (e, index) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e, targetIndex) => {
    e.preventDefault();
    if (dragIndex !== null && dragIndex !== targetIndex) {
      onReorderPages(dragIndex, targetIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  return (
    <aside className="w-52 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full select-none">
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Páginas
        </span>
        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
          {pages.length}
        </span>
      </div>

      <div
        className="flex-1 overflow-y-auto p-2.5 space-y-2"
        onDragEnd={() => {
          setDragIndex(null);
          setDragOverIndex(null);
        }}
      >
        {pages.map((page, index) => {
          const annCount = annotations.filter((a) => a.pageUid === page.uid).length;
          return (
            <ThumbnailItem
              key={page.uid}
              page={page}
              index={index}
              total={pages.length}
              sourceFile={sourceFiles[page.fileId]}
              isSelected={index === currentPageIndex}
              annotationCount={annCount}
              onSelect={onSelectPage}
              onRotate={onRotatePage}
              onDelete={onDeletePage}
              onMove={onReorderPages}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              isDragOver={dragOverIndex === index && dragIndex !== index}
            />
          );
        })}
      </div>
    </aside>
  );
}
