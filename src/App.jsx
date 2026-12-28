import React, { useState, useEffect, useCallback, useRef } from 'react';
import { loadPdfForViewing, isPdfPasswordError } from './engine/pdfRenderer';
import {
  buildExportPdf,
  createSamplePdfBytes,
  readPdfMetadata,
} from './engine/pdfProcessor';
import { downloadPdfBytes, printPdfBytes, sharePdfBytes } from './utils/download';
import {
  checkPythonEngineHealth,
  requestDetectElements,
  requestApplyEdits,
  requestConvertToPdf,
  isConvertibleToPdfFile,
  base64ToUint8Array,
} from './utils/pythonEngineClient';

import DropzoneEmptyState from './components/DropzoneEmptyState';
import ViewerToolbar from './components/ViewerToolbar';
import TopToolbar from './components/TopToolbar';
import ThumbnailSidebar from './components/ThumbnailSidebar';
import PdfCanvasViewer from './components/PdfCanvasViewer';
import PropertiesPanel from './components/PropertiesPanel';
import SignatureModal from './components/SignatureModal';
import SplitExtractModal from './components/SplitExtractModal';
import PageOrganizerModal from './components/PageOrganizerModal';
import StampModal from './components/StampModal';
import HeaderFooterModal from './components/HeaderFooterModal';
import MetadataModal from './components/MetadataModal';
import PythonEngineModal from './components/PythonEngineModal';
import UnlockPdfModal from './components/UnlockPdfModal';
import ToastNotification from './components/ToastNotification';

function uid(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const MAX_HISTORY = 50;

const DEFAULT_WATERMARK = {
  enabled: false,
  text: 'CONFIDENCIAL',
  opacity: 0.2,
  fontSize: 52,
  angle: -45,
  color: '#64748b',
  mode: 'center',
};

const DEFAULT_HEADER_FOOTER = {
  enabled: false,
  headerText: '',
  footerText: 'Página {n} de {total}',
  position: 'bottom',
  align: 'center',
  fontSize: 10,
  margin: 28,
  color: '#475569',
  startNumber: 1,
};

const DEFAULT_METADATA = {
  title: '',
  author: '',
  subject: '',
  keywords: '',
  creator: 'FolioPDF Studio',
};

function createInitialDocState() {
  return {
    pages: [],
    annotations: [],
    watermark: DEFAULT_WATERMARK,
    headerFooter: DEFAULT_HEADER_FOOTER,
    metadata: DEFAULT_METADATA,
  };
}

/**
 * Calcula la caja envolvente normalizada (0..1) de cualquier anotación.
 */
function getAnnotationBounds(ann) {
  if (ann.type === 'line' || ann.type === 'arrow') {
    const minX = Math.min(ann.x1, ann.x2);
    const maxX = Math.max(ann.x1, ann.x2);
    const minY = Math.min(ann.y1, ann.y2);
    const maxY = Math.max(ann.y1, ann.y2);
    return { x: minX, y: minY, w: Math.max(0.005, maxX - minX), h: Math.max(0.005, maxY - minY) };
  }
  if (ann.type === 'freehand' && Array.isArray(ann.points) && ann.points.length > 0) {
    const xs = ann.points.map((p) => p.x);
    const ys = ann.points.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return { x: minX, y: minY, w: Math.max(0.005, maxX - minX), h: Math.max(0.005, maxY - minY) };
  }
  return {
    x: ann.x ?? 0,
    y: ann.y ?? 0,
    w: ann.width ?? 0.25,
    h: ann.height ?? (ann.type === 'text' ? 0.05 : 0.1),
  };
}

/**
 * Desplaza cualquier anotación por (dx, dy) en coordenadas normalizadas.
 */
function translateAnnotation(ann, dx, dy) {
  const clamp = (v) => Math.min(0.99, Math.max(0.01, v));
  if (ann.type === 'line' || ann.type === 'arrow') {
    return {
      ...ann,
      x1: clamp(ann.x1 + dx),
      y1: clamp(ann.y1 + dy),
      x2: clamp(ann.x2 + dx),
      y2: clamp(ann.y2 + dy),
    };
  }
  if (ann.type === 'freehand' && Array.isArray(ann.points)) {
    return {
      ...ann,
      points: ann.points.map((p) => ({ x: clamp(p.x + dx), y: clamp(p.y + dy) })),
    };
  }
  return {
    ...ann,
    x: Math.min(Math.max(0, (ann.x ?? 0) + dx), 1 - (ann.width ?? 0.05)),
    y: Math.min(Math.max(0, (ann.y ?? 0) + dy), 1 - (ann.height ?? 0.04)),
  };
}

export default function App() {
  // Theme & view mode state ('viewer' | 'editor')
  const [darkMode, setDarkMode] = useState(true);
  const [viewMode, setViewMode] = useState('viewer');

  // Source binary files (immutable per fileId)
  const [sourceFiles, setSourceFiles] = useState({});
  const [documentName, setDocumentName] = useState('documento-editado.pdf');
  const [currentPageIndex, setCurrentPageIndex] = useState(0);

  // Undoable virtual document state + history stacks
  const [docState, setDocState] = useState(createInitialDocState);
  const [history, setHistory] = useState({ past: [], future: [] });
  const docStateRef = useRef(docState);
  docStateRef.current = docState;

  const { pages, annotations, watermark, headerFooter, metadata } = docState;

  // Editing & viewer state
  const [zoom, setZoom] = useState(1.15);
  const [fitWidthTrigger, setFitWidthTrigger] = useState(0);
  const [activeTool, setActiveTool] = useState('select');
  const [selectedAnnotationIds, setSelectedAnnotationIds] = useState([]);
  const [clipboardAnnotations, setClipboardAnnotations] = useState([]);
  const [savedSignatures, setSavedSignatures] = useState([]);

  // Python local engine status
  const [pythonStatus, setPythonStatus] = useState({
    connected: false,
    tesseract: false,
    tesseractVersion: null,
  });

  // UI Panels & Modals
  const [showSidebar, setShowSidebar] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1200 : true
  );
  const [showWatermarkPanel, setShowWatermarkPanel] = useState(false);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [isOrganizerModalOpen, setIsOrganizerModalOpen] = useState(false);
  const [isStampModalOpen, setIsStampModalOpen] = useState(false);
  const [isHeaderFooterModalOpen, setIsHeaderFooterModalOpen] = useState(false);
  const [isMetadataModalOpen, setIsMetadataModalOpen] = useState(false);
  const [isPythonModalOpen, setIsPythonModalOpen] = useState(false);
  const [pythonModalTab, setPythonModalTab] = useState('ocr');
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);
  const [lockedFileCandidate, setLockedFileCandidate] = useState(null);

  // Edit Existing PDF Content state (via local Python PyMuPDF engine)
  const [editExistingMode, setEditExistingMode] = useState(false);
  const [isDetectingElements, setIsDetectingElements] = useState(false);
  const [isApplyingEdits, setIsApplyingEdits] = useState(false);
  const [detectedElements, setDetectedElements] = useState([]);
  const [pendingEdits, setPendingEdits] = useState({});
  const [selectedDetectedId, setSelectedDetectedId] = useState(null);
  const [replacingDetectedImage, setReplacingDetectedImage] = useState(null);

  // Async flags & toast
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(timer);
  }, [toast]);

  // Check local Python engine health on mount & periodically
  const refreshPythonHealth = useCallback(async () => {
    const status = await checkPythonEngineHealth();
    setPythonStatus(status);
  }, []);

  useEffect(() => {
    refreshPythonHealth();
    const interval = setInterval(refreshPythonHealth, 15000);
    return () => clearInterval(interval);
  }, [refreshPythonHealth]);

  // History helpers
  const pushCurrentToHistory = useCallback(() => {
    const snapshot = docStateRef.current;
    setHistory((h) => ({
      past: [...h.past.slice(-(MAX_HISTORY - 1)), snapshot],
      future: [],
    }));
  }, []);

  const commitDocChange = useCallback(
    (updater, { recordHistory = true } = {}) => {
      if (recordHistory) pushCurrentToHistory();
      setDocState((prev) => (typeof updater === 'function' ? updater(prev) : updater));
    },
    [pushCurrentToHistory]
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      const current = docStateRef.current;
      setDocState(previous);
      setCurrentPageIndex((idx) => Math.min(idx, Math.max(0, previous.pages.length - 1)));
      setSelectedAnnotationIds([]);
      return {
        past: h.past.slice(0, -1),
        future: [current, ...h.future.slice(0, MAX_HISTORY - 1)],
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      const current = docStateRef.current;
      setDocState(next);
      setCurrentPageIndex((idx) => Math.min(idx, Math.max(0, next.pages.length - 1)));
      setSelectedAnnotationIds([]);
      return {
        past: [...h.past.slice(-(MAX_HISTORY - 1)), current],
        future: h.future.slice(1),
      };
    });
  }, []);

  // Cut / Copy / Paste / Duplicate selected annotations
  const handleCopySelected = useCallback(() => {
    if (selectedAnnotationIds.length === 0) return;
    const idSet = new Set(selectedAnnotationIds);
    const items = docStateRef.current.annotations.filter((a) => idSet.has(a.id));
    if (items.length > 0) {
      setClipboardAnnotations(items);
      showToast(`${items.length} objeto(s) copiado(s).`, 'info');
    }
  }, [selectedAnnotationIds, showToast]);

  const handleCutSelected = useCallback(() => {
    if (selectedAnnotationIds.length === 0) return;
    const idSet = new Set(selectedAnnotationIds);
    const items = docStateRef.current.annotations.filter((a) => idSet.has(a.id));
    if (items.length === 0) return;
    setClipboardAnnotations(items);
    commitDocChange((prev) => ({
      ...prev,
      annotations: prev.annotations.filter((a) => !idSet.has(a.id)),
    }));
    setSelectedAnnotationIds([]);
    showToast(`${items.length} objeto(s) cortado(s).`, 'info');
  }, [selectedAnnotationIds, commitDocChange, showToast]);

  const handlePasteClipboard = useCallback(() => {
    const activePage = docStateRef.current.pages[currentPageIndex];
    if (!activePage || clipboardAnnotations.length === 0) return;
    const pasted = clipboardAnnotations.map((item) => ({
      ...translateAnnotation(item, 0.03, 0.03),
      id: uid(item.type),
      pageUid: activePage.uid,
    }));
    commitDocChange((prev) => ({
      ...prev,
      annotations: [...prev.annotations, ...pasted],
    }));
    setSelectedAnnotationIds(pasted.map((p) => p.id));
    setShowRightPanel(true);
  }, [clipboardAnnotations, currentPageIndex, commitDocChange]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectedAnnotationIds.length === 0) return;
    const idSet = new Set(selectedAnnotationIds);
    const items = docStateRef.current.annotations.filter((a) => idSet.has(a.id));
    if (items.length === 0) return;
    const copies = items.map((item) => ({
      ...translateAnnotation(item, 0.03, 0.03),
      id: uid(item.type),
    }));
    commitDocChange((prev) => ({
      ...prev,
      annotations: [...prev.annotations, ...copies],
    }));
    setSelectedAnnotationIds(copies.map((c) => c.id));
  }, [selectedAnnotationIds, commitDocChange]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = e.target?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && !isTyping) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          handleRedo();
          return;
        }
        if (key === 'c' && selectedAnnotationIds.length > 0) {
          e.preventDefault();
          handleCopySelected();
          return;
        }
        if (key === 'x' && selectedAnnotationIds.length > 0) {
          e.preventDefault();
          handleCutSelected();
          return;
        }
        if (key === 'v' && clipboardAnnotations.length > 0) {
          e.preventDefault();
          handlePasteClipboard();
          return;
        }
      }

      if (isTyping) return;

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAnnotationIds.length > 0) {
        const idSet = new Set(selectedAnnotationIds);
        commitDocChange((prev) => ({
          ...prev,
          annotations: prev.annotations.filter((a) => !idSet.has(a.id)),
        }));
        setSelectedAnnotationIds([]);
      } else if (e.key === 'ArrowRight' && pages.length > 0) {
        setCurrentPageIndex((idx) => Math.min(pages.length - 1, idx + 1));
      } else if (e.key === 'ArrowLeft' && pages.length > 0) {
        setCurrentPageIndex((idx) => Math.max(0, idx - 1));
      } else if (e.key === 'Escape') {
        setActiveTool('select');
        setSelectedAnnotationIds([]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedAnnotationIds,
    clipboardAnnotations.length,
    pages.length,
    handleUndo,
    handleRedo,
    handleCopySelected,
    handleCutSelected,
    handlePasteClipboard,
    commitDocChange,
  ]);

  // Load files helper
  const ingestPdfBuffers = async (items, { replace = false, preserveViewMode = false } = {}) => {
    setIsLoading(true);
    try {
      const nextSources = replace ? {} : { ...sourceFiles };
      const newPages = [];

      for (const item of items) {
        let pdfJsDoc;
        try {
          pdfJsDoc = await loadPdfForViewing(item.bytes);
        } catch (loadErr) {
          if (isPdfPasswordError(loadErr)) {
            setLockedFileCandidate({
              name: item.name,
              bytes: item.bytes,
              replace,
            });
            refreshPythonHealth();
            setIsUnlockModalOpen(true);
            showToast(
              `"${item.name}" está protegido con contraseña. Ingrésala para desbloquearlo.`,
              'info'
            );
            return;
          }
          throw loadErr;
        }
        const fileId = uid('file');
        nextSources[fileId] = {
          id: fileId,
          name: item.name,
          bytes: item.bytes,
          pdfJsDoc,
        };

        for (let i = 0; i < pdfJsDoc.numPages; i++) {
          newPages.push({
            uid: uid('page'),
            fileId,
            sourcePageIndex: i,
            rotation: 0,
          });
        }
      }

      if (replace) {
        const loadedMeta = await readPdfMetadata(items[0].bytes);
        setSourceFiles(nextSources);
        setDocState({
          pages: newPages,
          annotations: [],
          watermark: DEFAULT_WATERMARK,
          headerFooter: DEFAULT_HEADER_FOOTER,
          metadata: loadedMeta,
        });
        setHistory({ past: [], future: [] });
        setSelectedAnnotationIds([]);
        setCurrentPageIndex(0);
        if (!preserveViewMode) {
          setViewMode('viewer');
        }
        const baseName = items[0].name.replace(/\.pdf$/i, '');
        setDocumentName(`${baseName}-editado.pdf`);
        showToast(
          `Cargado${items.length > 1 ? 's' : ''} ${items.length} PDF (${newPages.length} páginas).`,
          'success'
        );
      } else {
        setSourceFiles(nextSources);
        commitDocChange((prev) => ({
          ...prev,
          pages: [...prev.pages, ...newPages],
        }));
        showToast(`Se unieron ${newPages.length} página(s) al documento actual.`, 'success');
      }
    } catch (err) {
      console.error(err);
      showToast('No se pudo leer el archivo PDF. Verifica que no esté dañado.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenFiles = useCallback(async (fileList, { replace = true } = {}) => {
    const items = [];
    let convertedCount = 0;

    for (const file of fileList) {
      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        const buf = await file.arrayBuffer();
        items.push({ name: file.name, bytes: new Uint8Array(buf) });
      } else if (isConvertibleToPdfFile(file)) {
        setIsLoading(true);
        try {
          const res = await requestConvertToPdf(file, file.name, { orientation: 'auto' });
          items.push({
            name: res.filename || `${file.name}.pdf`,
            bytes: base64ToUint8Array(res.pdf_base64),
          });
          convertedCount += 1;
        } catch (err) {
          console.error(err);
          showToast(
            err.message || `No se pudo convertir "${file.name}" a PDF.`,
            'error'
          );
        }
      }
    }

    if (items.length > 0) {
      await ingestPdfBuffers(items, { replace });
      if (convertedCount > 0) {
        showToast(
          `Se convirtieron ${convertedCount} archivo(s) a PDF localmente.`,
          'success'
        );
      }
    } else {
      setIsLoading(false);
    }
  }, [sourceFiles, commitDocChange, refreshPythonHealth, showToast]);

  // Protección global: evita que soltar un PDF/Office fuera del dropzone redirija el navegador
  useEffect(() => {
    const onWindowDragOver = (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
      }
    };
    const onWindowDrop = (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      const acceptedFiles = Array.from(e.dataTransfer.files || []).filter(
        (f) =>
          f.type === 'application/pdf' ||
          f.name.toLowerCase().endsWith('.pdf') ||
          isConvertibleToPdfFile(f)
      );
      if (acceptedFiles.length > 0) {
        handleOpenFiles(acceptedFiles, { replace: true });
      }
    };

    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('drop', onWindowDrop);
    return () => {
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('drop', onWindowDrop);
    };
  }, [handleOpenFiles]);

  // Preparación para apertura directa de archivos (File Handling API / futuro empaquetado PWA o escritorio)
  useEffect(() => {
    if (typeof window === 'undefined' || !('launchQueue' in window)) return;
    window.launchQueue.setConsumer(async (launchParams) => {
      if (!launchParams?.files?.length) return;
      const files = [];
      for (const handle of launchParams.files) {
        try {
          const file = await handle.getFile();
          if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
            files.push(file);
          }
        } catch {
          // Ignorar handles inaccesibles
        }
      }
      if (files.length > 0) {
        handleOpenFiles(files, { replace: true });
      }
    });
  }, [handleOpenFiles]);

  const handleCreateSamplePdf = async () => {
    setIsLoading(true);
    try {
      const bytes = await createSamplePdfBytes();
      await ingestPdfBuffers([{ name: 'ejemplo-foliopdf.pdf', bytes }], { replace: true });
    } catch (err) {
      console.error(err);
      showToast('Error al generar el PDF de ejemplo.', 'error');
      setIsLoading(false);
    }
  };

  // Page operations
  const handleRotatePages = (uids) => {
    const uidSet = new Set(uids);
    commitDocChange((prev) => ({
      ...prev,
      pages: prev.pages.map((p) =>
        uidSet.has(p.uid) ? { ...p, rotation: (p.rotation + 90) % 360 } : p
      ),
    }));
  };

  const handleDeletePages = (uids) => {
    const uidSet = new Set(uids);
    if (pages.length - uidSet.size < 1) return;
    commitDocChange((prev) => {
      const remaining = prev.pages.filter((p) => !uidSet.has(p.uid));
      setCurrentPageIndex((curr) => Math.min(curr, remaining.length - 1));
      return {
        ...prev,
        pages: remaining,
        annotations: prev.annotations.filter((a) => !uidSet.has(a.pageUid)),
      };
    });
    showToast('Página(s) eliminada(s).', 'info');
  };

  const handleReorderPages = (fromIndex, toIndex) => {
    if (toIndex < 0 || toIndex >= pages.length || fromIndex === toIndex) return;
    commitDocChange((prev) => {
      const copy = [...prev.pages];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return { ...prev, pages: copy };
    });
    if (currentPageIndex === fromIndex) setCurrentPageIndex(toIndex);
  };

  // Selection handler (single or Shift+Click multi-select)
  const handleSelectAnnotation = (id, isShift = false) => {
    if (!id) {
      setSelectedAnnotationIds([]);
      return;
    }
    setShowWatermarkPanel(false);
    setShowRightPanel(true);
    if (isShift) {
      setSelectedAnnotationIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      );
    } else {
      setSelectedAnnotationIds([id]);
    }
  };

  // Annotation creation
  const handleAddTextAnnotation = (pageUid, nx, ny) => {
    const newAnn = {
      id: uid('txt'),
      type: 'text',
      pageUid,
      x: nx,
      y: ny,
      width: 0.3,
      text: 'Texto nuevo',
      fontSize: 16,
      fontFamily: 'Helvetica',
      bold: false,
      color: '#111827',
      backgroundColor: 'transparent',
    };
    commitDocChange((prev) => ({ ...prev, annotations: [...prev.annotations, newAnn] }));
    setShowWatermarkPanel(false);
    setShowRightPanel(true);
    setSelectedAnnotationIds([newAnn.id]);
    setActiveTool('select');
  };

  const handleAddShapeAnnotation = (pageUid, shapeType, geom) => {
    let newAnn;
    if (shapeType === 'highlight') {
      newAnn = { id: uid('hl'), type: 'highlight', pageUid, ...geom, color: '#fde047', opacity: 0.4 };
    } else if (shapeType === 'rect') {
      newAnn = {
        id: uid('rect'),
        type: 'rect',
        pageUid,
        ...geom,
        strokeColor: '#ef4444',
        fillColor: 'transparent',
        strokeWidth: 2,
        opacity: 1,
        rotation: 0,
      };
    } else if (shapeType === 'ellipse') {
      newAnn = {
        id: uid('ell'),
        type: 'ellipse',
        pageUid,
        ...geom,
        strokeColor: '#2563eb',
        fillColor: 'transparent',
        strokeWidth: 2,
        opacity: 1,
      };
    } else if (shapeType === 'line' || shapeType === 'arrow') {
      newAnn = {
        id: uid(shapeType),
        type: shapeType,
        pageUid,
        ...geom,
        strokeColor: '#dc2626',
        strokeWidth: 2.5,
        opacity: 1,
      };
    } else if (shapeType === 'freehand') {
      newAnn = {
        id: uid('draw'),
        type: 'freehand',
        pageUid,
        points: geom.points,
        strokeColor: '#1d4ed8',
        strokeWidth: 2.5,
        opacity: 1,
      };
    }

    if (!newAnn) return;
    commitDocChange((prev) => ({ ...prev, annotations: [...prev.annotations, newAnn] }));
    setShowWatermarkPanel(false);
    setShowRightPanel(true);
    setSelectedAnnotationIds([newAnn.id]);
    if (shapeType !== 'freehand') setActiveTool('select');
  };

  const handleInsertStamp = ({ label, subtext, color, rotation, opacity }) => {
    const activePage = pages[currentPageIndex];
    if (!activePage) return;

    const newStamp = {
      id: uid('stp'),
      type: 'stamp',
      pageUid: activePage.uid,
      x: 0.36,
      y: 0.14,
      width: 0.28,
      height: 0.09,
      label,
      subtext,
      color,
      rotation,
      opacity,
    };

    commitDocChange((prev) => ({ ...prev, annotations: [...prev.annotations, newStamp] }));
    setShowWatermarkPanel(false);
    setShowRightPanel(true);
    setSelectedAnnotationIds([newStamp.id]);
    setActiveTool('select');
    showToast(`Sello "${label}" insertado.`, 'success');
  };

  const handleInsertSignature = (dataUrl, aspectRatio = 0.4) => {
    const activePage = pages[currentPageIndex];
    if (!activePage) return;

    const width = 0.26;
    const height = Math.min(0.28, Math.max(0.05, width * aspectRatio * 0.72));

    const newSig = {
      id: uid('sig'),
      type: 'signature',
      pageUid: activePage.uid,
      x: 0.37,
      y: 0.65,
      width,
      height,
      rotation: 0,
      dataUrl,
    };

    commitDocChange((prev) => ({ ...prev, annotations: [...prev.annotations, newSig] }));
    setShowWatermarkPanel(false);
    setShowRightPanel(true);
    setSelectedAnnotationIds([newSig.id]);
    setActiveTool('select');

    setSavedSignatures((prev) => {
      if (prev.some((s) => s.dataUrl === dataUrl)) return prev;
      return [{ dataUrl, aspectRatio }, ...prev].slice(0, 5);
    });
    showToast('Firma insertada. Arrástrala para ubicarla.', 'success');
  };

  const handleUpdateAnnotation = (id, patch, options = { recordHistory: true }) => {
    commitDocChange(
      (prev) => ({
        ...prev,
        annotations: prev.annotations.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }),
      options
    );
  };

  const handleDeleteAnnotation = (id) => {
    commitDocChange((prev) => ({
      ...prev,
      annotations: prev.annotations.filter((a) => a.id !== id),
    }));
    setSelectedAnnotationIds((prev) => prev.filter((item) => item !== id));
  };

  const handleDeleteSelected = () => {
    if (selectedAnnotationIds.length === 0) return;
    const idSet = new Set(selectedAnnotationIds);
    commitDocChange((prev) => ({
      ...prev,
      annotations: prev.annotations.filter((a) => !idSet.has(a.id)),
    }));
    setSelectedAnnotationIds([]);
  };

  const handleDuplicateAnnotation = (id) => {
    const target = annotations.find((a) => a.id === id);
    if (!target) return;
    const copy = { ...translateAnnotation(target, 0.03, 0.03), id: uid(target.type) };
    commitDocChange((prev) => ({ ...prev, annotations: [...prev.annotations, copy] }));
    setSelectedAnnotationIds([copy.id]);
  };

  // Layer ordering (Illustrator-style z-order)
  const handleReorderLayer = (id, direction) => {
    commitDocChange((prev) => {
      const idx = prev.annotations.findIndex((a) => a.id === id);
      if (idx === -1) return prev;
      const target = prev.annotations[idx];
      const pageIndices = prev.annotations
        .map((a, i) => (a.pageUid === target.pageUid ? i : -1))
        .filter((i) => i !== -1);
      const posInPage = pageIndices.indexOf(idx);
      if (posInPage === -1) return prev;

      const next = [...prev.annotations];
      if (direction === 'forward' && posInPage < pageIndices.length - 1) {
        const swapIdx = pageIndices[posInPage + 1];
        [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
      } else if (direction === 'backward' && posInPage > 0) {
        const swapIdx = pageIndices[posInPage - 1];
        [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
      } else if (direction === 'front') {
        next.splice(idx, 1);
        next.push(target);
      } else if (direction === 'back') {
        next.splice(idx, 1);
        next.unshift(target);
      }
      return { ...prev, annotations: next };
    });
  };

  // Alignment & Distribution (page-relative for 1 item, mutual for 2+ items)
  const handleAlignSelected = (mode) => {
    if (selectedAnnotationIds.length === 0) return;
    const idSet = new Set(selectedAnnotationIds);

    commitDocChange((prev) => {
      const targets = prev.annotations.filter((a) => idSet.has(a.id));
      if (targets.length === 0) return prev;

      const boundsList = targets.map((a) => ({ ann: a, b: getAnnotationBounds(a) }));
      const margin = 0.04;

      // Bounding box of selection (or page if single)
      const refLeft =
        targets.length === 1 ? margin : Math.min(...boundsList.map((i) => i.b.x));
      const refRight =
        targets.length === 1 ? 1 - margin : Math.max(...boundsList.map((i) => i.b.x + i.b.w));
      const refTop =
        targets.length === 1 ? margin : Math.min(...boundsList.map((i) => i.b.y));
      const refBottom =
        targets.length === 1 ? 1 - margin : Math.max(...boundsList.map((i) => i.b.y + i.b.h));
      const refCenterX = (refLeft + refRight) / 2;
      const refCenterY = (refTop + refBottom) / 2;

      const updatedMap = new Map();

      if (mode === 'distributeH' && boundsList.length >= 3) {
        const sorted = [...boundsList].sort((a, b) => a.b.x - b.b.x);
        const firstCenter = sorted[0].b.x + sorted[0].b.w / 2;
        const lastCenter =
          sorted[sorted.length - 1].b.x + sorted[sorted.length - 1].b.w / 2;
        const step = (lastCenter - firstCenter) / (sorted.length - 1);
        sorted.forEach((item, idx) => {
          const targetCenter = firstCenter + step * idx;
          const dx = targetCenter - (item.b.x + item.b.w / 2);
          updatedMap.set(item.ann.id, translateAnnotation(item.ann, dx, 0));
        });
      } else if (mode === 'distributeV' && boundsList.length >= 3) {
        const sorted = [...boundsList].sort((a, b) => a.b.y - b.b.y);
        const firstCenter = sorted[0].b.y + sorted[0].b.h / 2;
        const lastCenter =
          sorted[sorted.length - 1].b.y + sorted[sorted.length - 1].b.h / 2;
        const step = (lastCenter - firstCenter) / (sorted.length - 1);
        sorted.forEach((item, idx) => {
          const targetCenter = firstCenter + step * idx;
          const dy = targetCenter - (item.b.y + item.b.h / 2);
          updatedMap.set(item.ann.id, translateAnnotation(item.ann, 0, dy));
        });
      } else {
        boundsList.forEach(({ ann, b }) => {
          let dx = 0;
          let dy = 0;
          if (mode === 'left') dx = refLeft - b.x;
          else if (mode === 'centerH') dx = refCenterX - (b.x + b.w / 2);
          else if (mode === 'right') dx = refRight - (b.x + b.w);
          else if (mode === 'top') dy = refTop - b.y;
          else if (mode === 'centerV') dy = refCenterY - (b.y + b.h / 2);
          else if (mode === 'bottom') dy = refBottom - (b.y + b.h);
          updatedMap.set(ann.id, translateAnnotation(ann, dx, dy));
        });
      }

      return {
        ...prev,
        annotations: prev.annotations.map((a) => updatedMap.get(a.id) || a),
      };
    });
  };

  // Build current PDF bytes helper (used by Export and Python Engine Modal)
  const buildCurrentPdfBytes = useCallback(async () => {
    return buildExportPdf({
      pages,
      sourceFiles,
      annotations,
      watermark,
      headerFooter,
      metadata,
    });
  }, [pages, sourceFiles, annotations, watermark, headerFooter, metadata]);

  // Build final PDF bytes including any pending existing-content edits
  const buildFinalPdfBytesWithPendingEdits = useCallback(async () => {
    let pdfBytes = await buildCurrentPdfBytes();
    const pendingList = Object.values(pendingEdits);
    if (pendingList.length > 0 && pythonStatus.connected) {
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const applied = await requestApplyEdits(blob, documentName, pendingList);
      pdfBytes = base64ToUint8Array(applied.pdf_base64);
    }
    return pdfBytes;
  }, [buildCurrentPdfBytes, pendingEdits, pythonStatus.connected, documentName]);

  // Export / Download full PDF
  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      const pdfBytes = await buildFinalPdfBytesWithPendingEdits();
      downloadPdfBytes(pdfBytes, documentName);
      showToast('PDF descargado correctamente sin alterar el archivo original.', 'success');
    } catch (err) {
      console.error(err);
      showToast('Ocurrió un error al descargar el PDF.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // Print current PDF cleanly via hidden local iframe
  const handlePrintPdf = async () => {
    setIsExporting(true);
    try {
      const pdfBytes = await buildFinalPdfBytesWithPendingEdits();
      await printPdfBytes(pdfBytes);
    } catch (err) {
      console.error(err);
      showToast('No se pudo abrir el diálogo de impresión. Prueba descargando el PDF.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // Share current PDF via Web Share API (with graceful desktop fallback)
  const handleSharePdf = async () => {
    setIsExporting(true);
    try {
      const pdfBytes = await buildFinalPdfBytesWithPendingEdits();
      const res = await sharePdfBytes(pdfBytes, documentName);
      if (res.status === 'shared') {
        showToast('Documento compartido correctamente.', 'success');
      } else if (res.status === 'cancelled') {
        showToast('Compartición cancelada.', 'info');
      } else {
        downloadPdfBytes(pdfBytes, documentName);
        showToast(
          'Tu navegador no soporta compartir archivos directamente; se descargó una copia lista para enviar.',
          'info'
        );
      }
    } catch (err) {
      console.error(err);
      showToast('No se pudo compartir el documento.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // Detect existing text & images on a given page via local Python engine
  const runDetectElementsForPage = useCallback(
    async (targetPageIdx) => {
      setIsDetectingElements(true);
      try {
        const currentBytes = await buildCurrentPdfBytes();
        const blob = new Blob([currentBytes], { type: 'application/pdf' });
        const data = await requestDetectElements(blob, documentName, targetPageIdx);
        const combined = [...(data.text_elements || []), ...(data.image_elements || [])];
        setDetectedElements(combined);
        setSelectedDetectedId(null);
        setEditExistingMode(true);
        setSelectedAnnotationIds([]);
        setShowWatermarkPanel(false);
        setActiveTool('select');
        const tableNote =
          data.table_cell_count > 0
            ? ` (${data.table_cell_count} en celdas de tabla/Excel)`
            : '';
        showToast(
          `Detectados ${data.text_elements?.length || 0} texto(s)${tableNote} y ${data.image_elements?.length || 0} imagen(es)/firma(s) en la página ${targetPageIdx + 1}.`,
          'success'
        );
      } catch (err) {
        console.error(err);
        showToast(err.message || 'No se pudo detectar el contenido existente.', 'error');
        setEditExistingMode(false);
      } finally {
        setIsDetectingElements(false);
      }
    },
    [buildCurrentPdfBytes, documentName, showToast]
  );

  const handleToggleEditExisting = async () => {
    if (editExistingMode) {
      setEditExistingMode(false);
      setDetectedElements([]);
      setSelectedDetectedId(null);
      return;
    }
    if (!pythonStatus.connected) {
      await refreshPythonHealth();
    }
    await runDetectElementsForPage(currentPageIndex);
  };

  const handleUpdateDetectedEdit = (el, patch) => {
    setPendingEdits((prev) => {
      const existing = prev[el.id] || {
        page_index: el.page_index,
        kind: el.kind,
        xref: el.xref,
        bbox: { x: el.x, y: el.y, width: el.width, height: el.height },
        is_table_cell: Boolean(el.is_table_cell),
        cell_bbox: el.cell_bbox || null,
        align: el.align || 'left',
        preserve_bg: el.kind === 'text',
        new_text: el.text || '',
        font_size: el.font_size || 11,
        font_family: el.font_family || 'Helvetica',
        bold: Boolean(el.bold),
        color: el.color || '#111827',
        bg_color: el.bg_color || '#ffffff',
      };
      return {
        ...prev,
        [el.id]: { ...existing, ...patch },
      };
    });
  };

  const handleResetDetectedEdit = (elId) => {
    setPendingEdits((prev) => {
      const copy = { ...prev };
      delete copy[elId];
      return copy;
    });
  };

  const handleApplyPendingEdits = async () => {
    const editsList = Object.values(pendingEdits);
    if (editsList.length === 0) return;

    setIsApplyingEdits(true);
    try {
      const currentBytes = await buildCurrentPdfBytes();
      const blob = new Blob([currentBytes], { type: 'application/pdf' });
      const res = await requestApplyEdits(blob, documentName, editsList);
      const updatedBytes = base64ToUint8Array(res.pdf_base64);

      const keepPageIdx = currentPageIndex;
      await ingestPdfBuffers([{ name: documentName, bytes: updatedBytes }], {
        replace: true,
        preserveViewMode: true,
      });
      setCurrentPageIndex(keepPageIdx);
      setPendingEdits({});
      setDetectedElements([]);
      setSelectedDetectedId(null);
      setEditExistingMode(false);
      showToast(
        `Se aplicaron ${res.applied_count} cambio(s) directamente sobre el PDF.`,
        'success'
      );
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Error al aplicar las ediciones al PDF.', 'error');
    } finally {
      setIsApplyingEdits(false);
    }
  };

  // Extract subset of pages
  const handleExtractPages = async (indices, outFilename) => {
    try {
      const subsetPages = indices.map((i) => pages[i]).filter(Boolean);
      const pdfBytes = await buildExportPdf({
        pages: subsetPages,
        sourceFiles,
        annotations,
        watermark,
        headerFooter,
        metadata,
      });
      downloadPdfBytes(pdfBytes, outFilename);
      showToast(`Extraídas ${subsetPages.length} página(s) en "${outFilename}".`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Error al extraer las páginas seleccionadas.', 'error');
    }
  };

  const currentPage = pages[currentPageIndex] || null;
  const activeSelectedIds = selectedAnnotationIds.filter((id) =>
    annotations.some((a) => a.id === id && a.pageUid === currentPage?.uid)
  );
  const singleSelectedAnnotation =
    activeSelectedIds.length === 1
      ? annotations.find((a) => a.id === activeSelectedIds[0]) || null
      : null;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {pages.length === 0 ? (
        <DropzoneEmptyState
          onFilesSelected={(files) => handleOpenFiles(files, { replace: true })}
          onCreateSamplePdf={handleCreateSamplePdf}
          onOpenUnlockModal={() => {
            setLockedFileCandidate(null);
            refreshPythonHealth();
            setIsUnlockModalOpen(true);
          }}
          onOpenConvertModal={() => {
            setPythonModalTab('convert');
            refreshPythonHealth();
            setIsPythonModalOpen(true);
          }}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          isLoading={isLoading}
        />
      ) : (
        <>
          {viewMode === 'viewer' ? (
            <ViewerToolbar
              documentName={documentName}
              onOpenNewFiles={(files) => handleOpenFiles(files, { replace: true })}
              currentPageIndex={currentPageIndex}
              totalPages={pages.length}
              onPageChange={setCurrentPageIndex}
              zoom={zoom}
              onZoomChange={setZoom}
              onFitToWidth={() => setFitWidthTrigger((t) => t + 1)}
              showSidebar={showSidebar}
              onToggleSidebar={() => setShowSidebar((v) => !v)}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              onEnterEditor={() => setViewMode('editor')}
              onSharePdf={handleSharePdf}
              onDownloadPdf={handleExportPdf}
              onPrintPdf={handlePrintPdf}
              isBusyAction={isExporting}
            />
          ) : (
            <TopToolbar
              documentName={documentName}
              onDocumentNameChange={setDocumentName}
              onOpenNewFiles={(files) => handleOpenFiles(files, { replace: true })}
              onAppendFiles={(files) => handleOpenFiles(files, { replace: false })}
              onExportPdf={handleExportPdf}
              isExporting={isExporting}
              canUndo={history.past.length > 0}
              canRedo={history.future.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              currentPageIndex={currentPageIndex}
              totalPages={pages.length}
              onPageChange={(idx) => {
                setCurrentPageIndex(idx);
                setSelectedAnnotationIds([]);
                if (editExistingMode) runDetectElementsForPage(idx);
              }}
              zoom={zoom}
              onZoomChange={setZoom}
              onFitToWidth={() => setFitWidthTrigger((t) => t + 1)}
              onRotateCurrentPage={() => currentPage && handleRotatePages([currentPage.uid])}
              onOpenOrganizer={() => setIsOrganizerModalOpen(true)}
              onOpenSplitModal={() => setIsSplitModalOpen(true)}
              activeTool={activeTool}
              onSelectTool={(tool) => {
                setActiveTool(tool);
                if (tool !== 'select') setSelectedAnnotationIds([]);
              }}
              onOpenStampModal={() => setIsStampModalOpen(true)}
              onOpenSignatureModal={() => setIsSignatureModalOpen(true)}
              onOpenHeaderFooterModal={() => setIsHeaderFooterModalOpen(true)}
              headerFooterEnabled={headerFooter.enabled}
              onOpenPythonModal={() => {
                setPythonModalTab('convert');
                refreshPythonHealth();
                setIsPythonModalOpen(true);
              }}
              pythonConnected={pythonStatus.connected}
              showWatermarkPanel={showWatermarkPanel}
              onToggleWatermarkPanel={() => {
                setSelectedAnnotationIds([]);
                setShowWatermarkPanel((v) => {
                  const next = !v;
                  if (next) setShowRightPanel(true);
                  return next;
                });
              }}
              watermarkEnabled={watermark.enabled}
              hasSelectedObject={activeSelectedIds.length > 0}
              hasClipboard={clipboardAnnotations.length > 0}
              onCutSelected={handleCutSelected}
              onCopySelected={handleCopySelected}
              onPasteClipboard={handlePasteClipboard}
              onDuplicateSelected={handleDuplicateSelected}
              onDeleteSelected={handleDeleteSelected}
              showSidebar={showSidebar}
              onToggleSidebar={() => setShowSidebar((v) => !v)}
              showRightPanel={showRightPanel}
              onToggleRightPanel={() => setShowRightPanel((v) => !v)}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              editExistingMode={editExistingMode}
              isDetectingElements={isDetectingElements}
              onToggleEditExisting={handleToggleEditExisting}
              pendingEditsCount={Object.keys(pendingEdits).length}
              isApplyingEdits={isApplyingEdits}
              onApplyPendingEdits={handleApplyPendingEdits}
              onReturnToViewer={() => {
                setEditExistingMode(false);
                setSelectedAnnotationIds([]);
                setSelectedDetectedId(null);
                setActiveTool('select');
                setViewMode('viewer');
              }}
            />
          )}

          <div className="flex-1 flex min-h-0 overflow-hidden">
            {showSidebar && (
              <ThumbnailSidebar
                pages={pages}
                sourceFiles={sourceFiles}
                annotations={annotations}
                currentPageIndex={currentPageIndex}
                onSelectPage={(idx) => {
                  setCurrentPageIndex(idx);
                  setSelectedAnnotationIds([]);
                  if (editExistingMode) runDetectElementsForPage(idx);
                }}
                onRotatePage={(pageUid) => handleRotatePages([pageUid])}
                onDeletePage={(pageUid) => handleDeletePages([pageUid])}
                onReorderPages={handleReorderPages}
              />
            )}

            <PdfCanvasViewer
              page={currentPage}
              pageIndex={currentPageIndex}
              totalPages={pages.length}
              sourceFile={currentPage ? sourceFiles[currentPage.fileId] : null}
              zoom={zoom}
              fitWidthTrigger={fitWidthTrigger}
              onComputedFitZoom={setZoom}
              activeTool={activeTool}
              annotations={annotations}
              selectedAnnotationIds={activeSelectedIds}
              onSelectAnnotation={handleSelectAnnotation}
              onAddTextAnnotation={handleAddTextAnnotation}
              onAddShapeAnnotation={handleAddShapeAnnotation}
              onBeginTransaction={pushCurrentToHistory}
              onUpdateAnnotation={handleUpdateAnnotation}
              onDeleteAnnotation={handleDeleteAnnotation}
              watermark={watermark}
              headerFooter={headerFooter}
              onDropFiles={(files) =>
                handleOpenFiles(files, { replace: viewMode === 'viewer' })
              }
              editExistingMode={editExistingMode}
              detectedElements={detectedElements}
              pendingEdits={pendingEdits}
              selectedDetectedId={selectedDetectedId}
              readOnly={viewMode === 'viewer'}
              onSelectDetectedElement={(id) => {
                setSelectedDetectedId(id);
                if (id) {
                  setSelectedAnnotationIds([]);
                  setShowWatermarkPanel(false);
                  setShowRightPanel(true);
                }
              }}
            />

            <PropertiesPanel
              isOpen={viewMode === 'editor' && showRightPanel}
              selectedAnnotation={singleSelectedAnnotation}
              selectedCount={activeSelectedIds.length}
              onUpdateAnnotation={handleUpdateAnnotation}
              onDeleteAnnotation={handleDeleteAnnotation}
              onDeleteSelected={handleDeleteSelected}
              onDuplicateAnnotation={handleDuplicateAnnotation}
              onReorderLayer={handleReorderLayer}
              onAlignSelected={handleAlignSelected}
              showWatermarkPanel={showWatermarkPanel}
              onClosePanel={() => {
                if (selectedDetectedId) {
                  setSelectedDetectedId(null);
                } else if (activeSelectedIds.length > 0 || showWatermarkPanel) {
                  setSelectedAnnotationIds([]);
                  setShowWatermarkPanel(false);
                } else {
                  setShowRightPanel(false);
                }
              }}
              watermark={watermark}
              onUpdateWatermark={(patch) =>
                commitDocChange((prev) => ({
                  ...prev,
                  watermark: { ...prev.watermark, ...patch },
                }))
              }
              pythonConnected={pythonStatus.connected}
              onOpenPythonTab={(tabId) => {
                setPythonModalTab(tabId);
                refreshPythonHealth();
                setIsPythonModalOpen(true);
              }}
              onOpenUnlockModal={() => {
                setLockedFileCandidate(null);
                refreshPythonHealth();
                setIsUnlockModalOpen(true);
              }}
              onOpenMetadataModal={() => setIsMetadataModalOpen(true)}
              totalPages={pages.length}
              totalAnnotations={annotations.length}
              selectedDetectedElement={
                detectedElements.find((e) => e.id === selectedDetectedId) || null
              }
              selectedDetectedEdit={selectedDetectedId ? pendingEdits[selectedDetectedId] : null}
              pendingEditsCount={Object.keys(pendingEdits).length}
              isApplyingEdits={isApplyingEdits}
              onUpdateDetectedEdit={handleUpdateDetectedEdit}
              onResetDetectedEdit={handleResetDetectedEdit}
              onReplaceDetectedWithSignature={(el) => {
                setReplacingDetectedImage(el);
                setIsSignatureModalOpen(true);
              }}
              onApplyPendingEdits={handleApplyPendingEdits}
            />
          </div>

          {/* Modals */}
          <SignatureModal
            isOpen={isSignatureModalOpen}
            onClose={() => {
              setIsSignatureModalOpen(false);
              setReplacingDetectedImage(null);
            }}
            onInsertSignature={(dataUrl, aspectRatio) => {
              if (replacingDetectedImage) {
                handleUpdateDetectedEdit(replacingDetectedImage, {
                  action: 'replace',
                  image_base64: dataUrl,
                });
                setReplacingDetectedImage(null);
                showToast('Firma de reemplazo lista. Pulsa "Aplicar" para guardar en el PDF.', 'info');
              } else {
                handleInsertSignature(dataUrl, aspectRatio);
              }
            }}
            savedSignatures={savedSignatures}
          />

          <StampModal
            isOpen={isStampModalOpen}
            onClose={() => setIsStampModalOpen(false)}
            onInsertStamp={handleInsertStamp}
          />

          <HeaderFooterModal
            isOpen={isHeaderFooterModalOpen}
            onClose={() => setIsHeaderFooterModalOpen(false)}
            headerFooter={headerFooter}
            totalPages={pages.length}
            onSave={(nextHf) => {
              commitDocChange((prev) => ({ ...prev, headerFooter: nextHf }));
              showToast('Encabezado/pie de página actualizado.', 'success');
            }}
          />

          <MetadataModal
            isOpen={isMetadataModalOpen}
            onClose={() => setIsMetadataModalOpen(false)}
            metadata={metadata}
            onSave={(nextMeta) => {
              commitDocChange((prev) => ({ ...prev, metadata: nextMeta }));
              showToast('Metadatos del PDF actualizados.', 'success');
            }}
          />

          <SplitExtractModal
            isOpen={isSplitModalOpen}
            onClose={() => setIsSplitModalOpen(false)}
            totalPages={pages.length}
            currentPageIndex={currentPageIndex}
            defaultName={documentName}
            onExtractPages={handleExtractPages}
          />

          <PageOrganizerModal
            isOpen={isOrganizerModalOpen}
            onClose={() => setIsOrganizerModalOpen(false)}
            pages={pages}
            sourceFiles={sourceFiles}
            onRotatePages={handleRotatePages}
            onDeletePages={handleDeletePages}
            onReorderPages={handleReorderPages}
            onExtractSelection={handleExtractPages}
            onAppendFiles={(files) => handleOpenFiles(files, { replace: false })}
          />
        </>
      )}

      <PythonEngineModal
        isOpen={isPythonModalOpen}
        onClose={() => setIsPythonModalOpen(false)}
        initialTab={pythonModalTab}
        pythonStatus={pythonStatus}
        onRefreshHealth={refreshPythonHealth}
        onGetCurrentPdfBytes={buildCurrentPdfBytes}
        documentName={documentName}
        hasOpenDocument={pages.length > 0}
        onLoadResultPdfIntoEditor={(bytes, filename) =>
          ingestPdfBuffers([{ name: filename, bytes }], { replace: true })
        }
      />

      <UnlockPdfModal
        isOpen={isUnlockModalOpen}
        onClose={() => {
          setIsUnlockModalOpen(false);
          setLockedFileCandidate(null);
        }}
        initialFile={lockedFileCandidate}
        pythonConnected={pythonStatus.connected}
        onRefreshHealth={refreshPythonHealth}
        onLoadUnlockedPdf={(bytes, filename, opts) =>
          ingestPdfBuffers([{ name: filename, bytes }], opts)
        }
      />

      <ToastNotification toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
