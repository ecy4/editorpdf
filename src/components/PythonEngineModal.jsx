import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Cpu,
  RefreshCw,
  ScanText,
  Minimize2,
  SearchCode,
  Download,
  Upload,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  FileInput,
  Terminal,
  ArrowLeftRight,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  FileCode2,
} from 'lucide-react';
import {
  requestLocalOcr,
  requestLocalCompress,
  requestLocalInspect,
  requestConvertToPdf,
  requestConvertFromPdf,
  CONVERTIBLE_TO_PDF_EXTENSIONS,
  base64ToUint8Array,
} from '../utils/pythonEngineClient';
import { downloadPdfBytes, downloadBinaryFile, formatFileSize } from '../utils/download';

export default function PythonEngineModal({
  isOpen,
  onClose,
  initialTab = 'convert',
  pythonStatus,
  onRefreshHealth,
  onGetCurrentPdfBytes,
  documentName,
  hasOpenDocument = true,
  onLoadResultPdfIntoEditor,
}) {
  const [tab, setTab] = useState(initialTab); // 'convert' | 'ocr' | 'compress' | 'inspect'

  useEffect(() => {
    if (isOpen && initialTab) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  // OCR state
  const [ocrLang, setOcrLang] = useState('spa+eng');
  const [ocrDpi, setOcrDpi] = useState(200);
  const [ocrCustomFile, setOcrCustomFile] = useState(null);
  const [ocrResult, setOcrResult] = useState(null);
  const ocrFileInputRef = useRef(null);

  // Compress state
  const [compressQuality, setCompressQuality] = useState('medium');
  const [compressResult, setCompressResult] = useState(null);

  // Inspect state
  const [inspectResult, setInspectResult] = useState(null);

  // Convert state
  const [convertInputFile, setConvertInputFile] = useState(null);
  const [convertOrientation, setConvertOrientation] = useState('auto');
  const [convertToPdfResult, setConvertToPdfResult] = useState(null);
  const [exportFormat, setExportFormat] = useState('xlsx');
  const [exportDpi, setExportDpi] = useState(200);
  const [convertFromPdfResult, setConvertFromPdfResult] = useState(null);
  const convertFileInputRef = useRef(null);

  if (!isOpen) return null;

  const runConvertToPdf = async () => {
    if (!convertInputFile) return;
    setError(null);
    setIsBusy(true);
    try {
      const res = await requestConvertToPdf(convertInputFile, convertInputFile.name, {
        orientation: convertOrientation,
      });
      setConvertToPdfResult(res);
    } catch (err) {
      setError(err.message || 'No se pudo convertir el archivo a PDF.');
    } finally {
      setIsBusy(false);
    }
  };

  const runConvertFromPdf = async () => {
    if (!hasOpenDocument) return;
    setError(null);
    setIsBusy(true);
    try {
      const bytes = await onGetCurrentPdfBytes();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const res = await requestConvertFromPdf(blob, documentName, {
        targetFormat: exportFormat,
        dpi: exportDpi,
      });
      setConvertFromPdfResult(res);
      const outBytes = base64ToUint8Array(res.file_base64);
      downloadBinaryFile(outBytes, res.filename, res.mime_type);
    } catch (err) {
      setError(err.message || 'No se pudo exportar el PDF al formato seleccionado.');
    } finally {
      setIsBusy(false);
    }
  };

  const runOcr = async () => {
    setError(null);
    setIsBusy(true);
    try {
      let blob;
      let fname;
      if (ocrCustomFile) {
        blob = ocrCustomFile;
        fname = ocrCustomFile.name;
      } else {
        const bytes = await onGetCurrentPdfBytes();
        blob = new Blob([bytes], { type: 'application/pdf' });
        fname = documentName;
      }
      const res = await requestLocalOcr(blob, fname, { lang: ocrLang, dpi: ocrDpi });
      setOcrResult(res);
    } catch (err) {
      setError(err.message || 'No se pudo completar el OCR local.');
    } finally {
      setIsBusy(false);
    }
  };

  const runCompress = async () => {
    setError(null);
    setIsBusy(true);
    try {
      const bytes = await onGetCurrentPdfBytes();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const res = await requestLocalCompress(blob, documentName, { quality: compressQuality });
      setCompressResult(res);
    } catch (err) {
      setError(err.message || 'No se pudo comprimir el PDF.');
    } finally {
      setIsBusy(false);
    }
  };

  const runInspect = async () => {
    setError(null);
    setIsBusy(true);
    try {
      const bytes = await onGetCurrentPdfBytes();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const res = await requestLocalInspect(blob, documentName);
      setInspectResult(res);
    } catch (err) {
      setError(err.message || 'No se pudo inspeccionar el PDF.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleLoadBase64Pdf = async (base64, filename) => {
    const bytes = base64ToUint8Array(base64);
    await onLoadResultPdfIntoEditor(bytes, filename);
    onClose();
  };

  const handleDownloadBase64Pdf = (base64, filename) => {
    const bytes = base64ToUint8Array(base64);
    downloadPdfBytes(bytes, filename);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[88vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-none">
                Motor Local Python (Convertir · OCR · Compresión · Inspección)
              </h2>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                    pythonStatus.connected
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      pythonStatus.connected ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  {pythonStatus.connected ? 'Conectado (127.0.0.1:8765)' : 'Desconectado'}
                </span>
                {pythonStatus.connected && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tesseract OCR:{' '}
                    {pythonStatus.tesseract
                      ? `OK (${pythonStatus.tesseractVersion || 'detectado'})`
                      : 'No detectado en PATH'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefreshHealth}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Volver a comprobar conexión"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reconectar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Disconnected helper banner */}
        {!pythonStatus.connected && (
          <div className="m-5 p-4 rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
                <p className="font-semibold text-amber-800 dark:text-amber-300">
                  El servicio local de Python no está en ejecución.
                </p>
                <p>
                  FolioPDF Studio sigue funcionando al 100% para editar, organizar y exportar sin
                  Python. Para activar OCR, compresión avanzada e inspección profunda, inicia el
                  servicio local en tu terminal:
                </p>
              </div>
            </div>
            <div className="rounded-lg bg-slate-900 text-slate-100 p-3 font-mono text-[11px] flex items-start gap-2 overflow-x-auto">
              <Terminal className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div>cd backend-pdf</div>
                <div>pip install -r requirements.txt</div>
                <div>uvicorn main:app --host 127.0.0.1 --port 8765</div>
              </div>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="px-5 pt-3 flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          {[
            { id: 'convert', label: 'Convertir (Office / Más)', icon: ArrowLeftRight },
            { id: 'ocr', label: 'OCR Local', icon: ScanText },
            { id: 'compress', label: 'Comprimir PDF', icon: Minimize2 },
            { id: 'inspect', label: 'Inspeccionar PDF', icon: SearchCode },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  tab === item.id
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* TAB 0: CONVERSOR UNIVERSAL */}
          {tab === 'convert' && (
            <div className="space-y-5">
              {/* Sección A: Office / Imágenes / Texto -> PDF */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    1. Convertir archivo a PDF (Excel, Word, PowerPoint, Imágenes, CSV, TXT/MD/HTML)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Convierte archivos locales a PDF vectorial listo para abrir, firmar o modificar
                    celdas directamente en FolioPDF Studio.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <input
                      ref={convertFileInputRef}
                      type="file"
                      accept={CONVERTIBLE_TO_PDF_EXTENSIONS.join(',')}
                      className="hidden"
                      onChange={(e) => {
                        setConvertInputFile(e.target.files?.[0] || null);
                        setConvertToPdfResult(null);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => convertFileInputRef.current?.click()}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-brand-500 text-xs font-medium truncate"
                    >
                      <Upload className="w-4 h-4 text-brand-500 shrink-0" />
                      <span className="truncate">
                        {convertInputFile
                          ? convertInputFile.name
                          : 'Seleccionar Excel (.xlsx/.csv), Word (.docx), PPTX, imagen o TXT...'}
                      </span>
                    </button>
                  </div>

                  <select
                    value={convertOrientation}
                    onChange={(e) => setConvertOrientation(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    title="Orientación de página"
                  >
                    <option value="auto">Orientación automática</option>
                    <option value="portrait">Vertical (A4)</option>
                    <option value="landscape">Horizontal (ideal Excel)</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={!pythonStatus.connected || !convertInputFile || isBusy}
                  onClick={runConvertToPdf}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-40"
                >
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowLeftRight className="w-4 h-4" />
                  )}
                  Convertir a PDF
                </button>

                {convertToPdfResult && (
                  <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {convertToPdfResult.filename} ({convertToPdfResult.page_count} pág.)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleLoadBase64Pdf(
                            convertToPdfResult.pdf_base64,
                            convertToPdfResult.filename
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                      >
                        <FileInput className="w-3.5 h-3.5" />
                        Abrir en FolioPDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadBase64Pdf(
                            convertToPdfResult.pdf_base64,
                            convertToPdfResult.filename
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Descargar PDF
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Sección B: PDF actual -> Excel / Word / Imágenes / Texto / Markdown */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    2. Convertir PDF actual a Excel, Word, Imágenes o Texto
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {hasOpenDocument
                      ? `Documento activo: ${documentName}`
                      : 'Abre o convierte un PDF primero para exportarlo a otros formatos.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'xlsx', label: 'Excel (.xlsx)', desc: 'Tablas y filas', icon: FileSpreadsheet },
                    { id: 'docx', label: 'Word (.docx)', desc: 'Texto y tablas', icon: FileText },
                    { id: 'png', label: 'Imágenes PNG', desc: 'Alta nitidez', icon: ImageIcon },
                    { id: 'jpg', label: 'Imágenes JPG', desc: 'Menor peso', icon: ImageIcon },
                    { id: 'txt', label: 'Texto (.txt)', desc: 'Texto plano', icon: FileCode2 },
                    { id: 'md', label: 'Markdown (.md)', desc: 'Estructura', icon: FileCode2 },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!hasOpenDocument}
                        onClick={() => setExportFormat(item.id)}
                        className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors disabled:opacity-40 ${
                          exportFormat === item.id
                            ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-4 h-4 text-brand-500 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                            {item.label}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {item.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {(exportFormat === 'png' || exportFormat === 'jpg') && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600 dark:text-slate-300">Resolución:</span>
                    <select
                      value={exportDpi}
                      onChange={(e) => setExportDpi(Number(e.target.value))}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs"
                    >
                      <option value={150}>150 DPI</option>
                      <option value={200}>200 DPI (Recomendado)</option>
                      <option value={300}>300 DPI (Impresión)</option>
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!pythonStatus.connected || !hasOpenDocument || isBusy}
                  onClick={runConvertFromPdf}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40"
                >
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  Convertir y descargar {exportFormat.toUpperCase()}
                </button>

                {convertFromPdfResult && (
                  <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10 flex items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                    <div className="flex items-center gap-2 font-medium">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        <strong>{convertFromPdfResult.filename}</strong> — {convertFromPdfResult.summary}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 1: OCR */}
          {tab === 'ocr' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Convierte un PDF escaneado o una imagen (PNG/JPG) en un PDF con capa de texto
                buscable usando PyMuPDF + Tesseract OCR en tu equipo.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Idioma OCR
                  </label>
                  <select
                    value={ocrLang}
                    onChange={(e) => setOcrLang(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
                  >
                    <option value="spa+eng">Español + Inglés (spa+eng)</option>
                    <option value="spa">Solo Español (spa)</option>
                    <option value="eng">Solo Inglés (eng)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Resolución (DPI)
                  </label>
                  <select
                    value={ocrDpi}
                    onChange={(e) => setOcrDpi(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
                  >
                    <option value={150}>150 DPI (Rápido)</option>
                    <option value={200}>200 DPI (Recomendado)</option>
                    <option value={300}>300 DPI (Alta precisión)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Fuente (opcional)
                  </label>
                  <input
                    ref={ocrFileInputRef}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp,image/tiff"
                    className="hidden"
                    onChange={(e) => setOcrCustomFile(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    onClick={() => ocrFileInputRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 truncate"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {ocrCustomFile ? ocrCustomFile.name : 'Usar PDF actual'}
                    </span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={!pythonStatus.connected || isBusy}
                onClick={runOcr}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-40"
              >
                {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanText className="w-4 h-4" />}
                Ejecutar OCR local
              </button>

              {ocrResult && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-500/5 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      OCR completado ({ocrResult.page_count} pág.)
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleLoadBase64Pdf(ocrResult.pdf_base64, ocrResult.filename)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                      >
                        <FileInput className="w-3.5 h-3.5" />
                        Cargar en editor
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadBase64Pdf(ocrResult.pdf_base64, ocrResult.filename)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Descargar PDF
                      </button>
                    </div>
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-2">
                    {ocrResult.pages.map((p) => (
                      <div
                        key={p.page}
                        className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Página {p.page} ({p.char_count} caracteres)
                        </p>
                        <p className="text-slate-600 dark:text-slate-400 whitespace-pre-wrap line-clamp-4">
                          {p.text || '(Sin texto detectado en esta página)'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: COMPRESS */}
          {tab === 'compress' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Optimiza flujos PDF y recomprime imágenes embebidas localmente con PyMuPDF.
              </p>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'low', title: 'Baja', desc: 'Máxima compresión' },
                  { id: 'medium', title: 'Media', desc: 'Equilibrada' },
                  { id: 'high', title: 'Alta', desc: 'Mejor calidad visual' },
                ].map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCompressQuality(q.id)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      compressQuality === q.id
                        ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{q.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {q.desc}
                    </p>
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!pythonStatus.connected || isBusy}
                onClick={runCompress}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-40"
              >
                {isBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Minimize2 className="w-4 h-4" />
                )}
                Comprimir PDF actual
              </button>

              {compressResult && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-500/5 p-4 space-y-3">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500">Original</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {formatFileSize(compressResult.original_size)}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500">Comprimido</p>
                      <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        {formatFileSize(compressResult.compressed_size)}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500">Ahorro</p>
                      <p className="text-sm font-bold text-brand-600 dark:text-brand-400">
                        -{compressResult.reduction_percent}%
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleLoadBase64Pdf(compressResult.pdf_base64, compressResult.filename)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                    >
                      <FileInput className="w-3.5 h-3.5" />
                      Cargar en editor
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadBase64Pdf(compressResult.pdf_base64, compressResult.filename)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Descargar comprimido
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: INSPECT */}
          {tab === 'inspect' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Analiza la estructura interna del PDF actual: palabras, fuentes embebidas, imágenes
                y elementos vectoriales por página.
              </p>

              <button
                type="button"
                disabled={!pythonStatus.connected || isBusy}
                onClick={runInspect}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-40"
              >
                {isBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <SearchCode className="w-4 h-4" />
                )}
                Analizar documento actual
              </button>

              {inspectResult && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                      <p className="text-[11px] text-slate-500">Palabras</p>
                      <p className="text-base font-bold">{inspectResult.total_words}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                      <p className="text-[11px] text-slate-500">Fuentes únicas</p>
                      <p className="text-base font-bold">{inspectResult.unique_fonts.length}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                      <p className="text-[11px] text-slate-500">Imágenes</p>
                      <p className="text-base font-bold">{inspectResult.total_images}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                      <p className="text-[11px] text-slate-500">Trazos vectoriales</p>
                      <p className="text-base font-bold">{inspectResult.total_drawings}</p>
                    </div>
                  </div>

                  {inspectResult.unique_fonts.length > 0 && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                      <p className="text-xs font-semibold mb-1.5">Fuentes detectadas:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {inspectResult.unique_fonts.map((f) => (
                          <span
                            key={f}
                            className="px-2 py-0.5 rounded-md text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="px-3 py-2">Pág.</th>
                          <th className="px-3 py-2">Tamaño (pt)</th>
                          <th className="px-3 py-2">Palabras</th>
                          <th className="px-3 py-2">Fuentes</th>
                          <th className="px-3 py-2">Imágenes</th>
                          <th className="px-3 py-2">Vectores</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {inspectResult.pages.map((p) => (
                          <tr key={p.page}>
                            <td className="px-3 py-2 font-semibold">{p.page}</td>
                            <td className="px-3 py-2 tabular-nums">
                              {p.width_pt} × {p.height_pt}
                            </td>
                            <td className="px-3 py-2">{p.word_count}</td>
                            <td className="px-3 py-2">{p.font_count}</td>
                            <td className="px-3 py-2">{p.image_count}</td>
                            <td className="px-3 py-2">{p.drawing_count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
