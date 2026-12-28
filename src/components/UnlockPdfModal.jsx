import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  LockOpen,
  Eye,
  EyeOff,
  Upload,
  Download,
  FileInput,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Terminal,
  ShieldCheck,
} from 'lucide-react';
import { requestLocalUnlock, base64ToUint8Array } from '../utils/pythonEngineClient';
import { downloadPdfBytes, formatFileSize } from '../utils/download';

export default function UnlockPdfModal({
  isOpen,
  onClose,
  initialFile = null, // { name: string, bytes: Uint8Array, replace?: boolean }
  pythonConnected,
  onRefreshHealth,
  onLoadUnlockedPdf,
}) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedFile(initialFile);
      setPassword('');
      setShowPassword(false);
      setError(null);
      setResult(null);
    }
  }, [isOpen, initialFile]);

  if (!isOpen) return null;

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    setSelectedFile({ name: file.name, bytes: new Uint8Array(buf), replace: true });
    setError(null);
    setResult(null);
    e.target.value = '';
  };

  const handleUnlock = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Selecciona primero un archivo PDF.');
      return;
    }
    setError(null);
    setResult(null);
    setIsBusy(true);

    try {
      const blob = new Blob([selectedFile.bytes], { type: 'application/pdf' });
      const data = await requestLocalUnlock(blob, selectedFile.name, { password });
      setResult(data);
    } catch (err) {
      setError(err.message || 'No se pudo desbloquear el PDF.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleOpenInEditor = async () => {
    if (!result) return;
    const unlockedBytes = base64ToUint8Array(result.pdf_base64);
    await onLoadUnlockedPdf(unlockedBytes, result.filename, {
      replace: selectedFile?.replace !== false,
    });
    onClose();
  };

  const handleDownloadUnlocked = () => {
    if (!result) return;
    const unlockedBytes = base64ToUint8Array(result.pdf_base64);
    downloadPdfBytes(unlockedBytes, result.filename);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400">
              <LockOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-none">
                Quitar contraseña / Desbloquear PDF
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Conserva el formato original 100% intacto sin convertir a Word.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleUnlock} className="p-5 space-y-4">
          {/* Legitimate use notice */}
          <div className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Uso exclusivo para <strong>archivos propios o autorizados</strong>. El proceso se
              ejecuta localmente en tu equipo y genera una copia desbloqueada sin modificar el
              archivo original.
            </span>
          </div>

          {/* Python offline warning */}
          {!pythonConnected && (
            <div className="p-3.5 rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Motor local Python desconectado
                </div>
                <button
                  type="button"
                  onClick={onRefreshHealth}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  <RefreshCw className="w-3 h-3" />
                  Reconectar
                </button>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Para quitar cifrado PDF sin pérdida de formato, inicia el servicio local en tu
                terminal:
              </p>
              <div className="rounded-lg bg-slate-900 text-slate-100 px-3 py-2 font-mono text-[11px] flex items-center gap-2 overflow-x-auto">
                <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>cd backend-pdf &amp;&amp; uvicorn main:app --host 127.0.0.1 --port 8765</span>
              </div>
            </div>
          )}

          {/* File selector */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Archivo PDF protegido
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={handleFilePick}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-brand-500 bg-slate-50 dark:bg-slate-800/60 text-xs transition-colors"
            >
              <span className="flex items-center gap-2 truncate text-slate-700 dark:text-slate-200 font-medium">
                <Upload className="w-4 h-4 text-brand-500 shrink-0" />
                <span className="truncate">
                  {selectedFile ? selectedFile.name : 'Seleccionar archivo PDF...'}
                </span>
              </span>
              {selectedFile && (
                <span className="text-[11px] text-slate-400 shrink-0">
                  {formatFileSize(selectedFile.bytes.length)}
                </span>
              )}
            </button>
          </div>

          {/* Password input */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Contraseña actual del PDF{' '}
              <span className="text-slate-400 font-normal">
                (déjala vacía si solo tiene restricciones de edición)
              </span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Ingresa la contraseña actual"
                autoComplete="off"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Error feedback */}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Success result card */}
          {result && (
            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 space-y-3">
              <div className="flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="font-semibold">
                    {result.was_encrypted
                      ? '¡PDF desbloqueado correctamente!'
                      : 'Este PDF no tenía cifrado; copia limpia generada.'}
                  </p>
                  <p className="text-[11px] opacity-85 mt-0.5">
                    {result.page_count} página(s) · {formatFileSize(result.unlocked_size)} · Listo
                    para editar o exportar sin alterar el archivo original.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleDownloadUnlocked}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar copia
                </button>
                <button
                  type="button"
                  onClick={handleOpenInEditor}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                >
                  <FileInput className="w-3.5 h-3.5" />
                  Abrir en el editor
                </button>
              </div>
            </div>
          )}

          {/* Footer actions */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cerrar
            </button>
            <button
              type="submit"
              disabled={!pythonConnected || !selectedFile || isBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
            >
              {isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LockOpen className="w-3.5 h-3.5" />
              )}
              Quitar contraseña
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
