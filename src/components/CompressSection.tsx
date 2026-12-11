import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Loader2,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import {
  QUALITY_PRESETS,
  type CompressionMode,
  type CompressionQuality,
  type PdfJob,
} from '../types/pdf';
import { compressWithGhostscript } from '../lib/smartCompress';
import { compressWithRaster } from '../lib/rasterCompress';
import {
  canShareFiles,
  formatBytes,
  getCompressedFilename,
  sharePdfFile,
  triggerDownload,
} from '../lib/format';

interface CompressSectionProps {
  externalFiles?: File[];
  onConsumeExternalFiles?: () => void;
}

export function CompressSection({
  externalFiles,
  onConsumeExternalFiles,
}: CompressSectionProps) {
  const [mode, setMode] = useState<CompressionMode>('smart');
  const [quality, setQuality] = useState<CompressionQuality>('medium');
  const [jobs, setJobs] = useState<PdfJob[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  const addFiles = useCallback((fileList: FileList | File[]) => {
    const pdfs = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length === 0) return;

    const newJobs: PdfJob[] = pdfs.map((file) => ({
      id: crypto.randomUUID(),
      file,
      originalSize: file.size,
      status: 'idle',
      progress: 0,
    }));

    setJobs((prev) => [...prev, ...newJobs]);
  }, []);

  useEffect(() => {
    if (externalFiles && externalFiles.length > 0) {
      addFiles(externalFiles);
      onConsumeExternalFiles?.();
    }
  }, [externalFiles, addFiles, onConsumeExternalFiles]);

  const updateJob = useCallback((id: string, patch: Partial<PdfJob>) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  }, []);

  const compressJob = useCallback(
    async (
      job: PdfJob,
      targetMode: CompressionMode,
      targetQuality: CompressionQuality
    ) => {
      abortControllersRef.current.get(job.id)?.abort();
      const controller = new AbortController();
      abortControllersRef.current.set(job.id, controller);

      const preset = QUALITY_PRESETS[targetQuality];

      updateJob(job.id, {
        status: 'compressing',
        progress: 5,
        statusText: '準備中...',
        errorMessage: undefined,
        compressedBlob: undefined,
        compressedSize: undefined,
      });

      try {
        const blob =
          targetMode === 'smart'
            ? await compressWithGhostscript({
                file: job.file,
                preset: preset.gsSetting,
                signal: controller.signal,
                onProgress: (progress, statusText) => {
                  updateJob(job.id, { progress, statusText });
                },
              })
            : await compressWithRaster({
                file: job.file,
                scale: preset.rasterScale,
                jpegQuality: preset.jpegQuality,
                signal: controller.signal,
                onProgress: (progress, statusText) => {
                  updateJob(job.id, { progress, statusText });
                },
              });

        updateJob(job.id, {
          status: 'done',
          progress: 100,
          statusText: '壓縮完成',
          compressedBlob: blob,
          compressedSize: blob.size,
          modeUsed: targetMode,
          qualityUsed: targetQuality,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          updateJob(job.id, {
            status: 'idle',
            progress: 0,
            statusText: undefined,
          });
          return;
        }
        const message = err instanceof Error ? err.message : '壓縮失敗';
        updateJob(job.id, {
          status: 'error',
          progress: 0,
          statusText: undefined,
          errorMessage: message,
        });
      } finally {
        abortControllersRef.current.delete(job.id);
      }
    },
    [updateJob]
  );

  const handleCompressAll = async () => {
    const targets = jobs.filter((j) => j.status === 'idle' || j.status === 'error');
    for (const job of targets) {
      await compressJob(job, mode, quality);
    }
  };

  const handleRemoveJob = (id: string) => {
    abortControllersRef.current.get(id)?.abort();
    abortControllersRef.current.delete(id);
    setJobs((prev) => prev.filter((j) => j.id !== id));
  };

  const handleClearAll = () => {
    abortControllersRef.current.forEach((ctrl) => ctrl.abort());
    abortControllersRef.current.clear();
    setJobs([]);
  };

  const hasPending = jobs.some((j) => j.status === 'idle' || j.status === 'error');
  const isAnyCompressing = jobs.some((j) => j.status === 'compressing');

  return (
    <div className="space-y-6">
      {/* Main Camera Body: Viewfinder Dropzone (Left) + Dials & Profile (Right) */}
      <div className="camera-chassis rounded-md p-4 sm:p-5 text-[#ECE5D8]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left: Viewfinder Dropzone */}
          <div className="lg:col-span-7 flex flex-col gap-2">
            <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.18em] uppercase text-[#9A9285]">
              <span>FRAMING &amp; DROPZONE</span>
              <span className="text-[#B69B66]">
                {mode === 'smart' ? 'GS-WASM · TEXT SAFE' : 'RASTER · MAX SHRINK'}
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) {
                  addFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files) {
                  addFiles(e.dataTransfer.files);
                }
              }}
              className={`lcd-screen relative flex-1 min-h-[240px] sm:min-h-[270px] rounded-sm p-5 flex flex-col items-center justify-center text-center overflow-hidden transition-all cursor-pointer ${
                isDragging ? 'ring-2 ring-[#C9AE74]' : 'hover:border-[#5C5548]'
              }`}
            >
              {/* Rule-of-thirds viewfinder grid */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-20">
                <div className="border-r border-b border-[#8C8477]" />
                <div className="border-r border-b border-[#8C8477]" />
                <div className="border-b border-[#8C8477]" />
                <div className="border-r border-b border-[#8C8477]" />
                <div className="border-r border-b border-[#8C8477]" />
                <div className="border-b border-[#8C8477]" />
                <div className="border-r border-[#8C8477]" />
                <div className="border-r border-[#8C8477]" />
                <div />
              </div>

              {/* Center focus brackets */}
              <div className="pointer-events-none absolute inset-8 sm:inset-12 flex items-center justify-center opacity-35">
                <div className="w-28 h-20 border-x-2 border-y-0 border-[#C9AE74]/70 relative">
                  <span className="absolute top-0 left-0 w-3 h-[2px] bg-[#C9AE74]" />
                  <span className="absolute top-0 right-0 w-3 h-[2px] bg-[#C9AE74]" />
                  <span className="absolute bottom-0 left-0 w-3 h-[2px] bg-[#C9AE74]" />
                  <span className="absolute bottom-0 right-0 w-3 h-[2px] bg-[#C9AE74]" />
                </div>
              </div>

              {/* Top & Bottom Viewfinder HUD */}
              <div className="pointer-events-none absolute top-2.5 inset-x-3.5 flex items-center justify-between font-mono text-[10px] text-[#9A9285]">
                <span>AF-S · PDF</span>
                <span>READY</span>
              </div>

              <div className="relative z-10 flex flex-col items-center">
                <div className="h-11 w-11 rounded-full border border-[#B69B66]/70 bg-[#1B1C1E]/80 flex items-center justify-center text-[#D8BE88]">
                  <Upload className="h-4.5 w-4.5" />
                </div>
                <p className="mt-4 text-base sm:text-lg font-medium tracking-wide text-[#F3EDE2]">
                  點擊選取 PDF，或拖放進觀景窗
                </p>
                <p className="mt-1.5 font-mono text-[10px] tracking-[0.16em] uppercase text-[#9A9285]">
                  DROP PDF FILES · MULTI-SELECT SUPPORTED
                </p>
              </div>

              <div className="pointer-events-none absolute bottom-2.5 inset-x-3.5 flex items-center justify-between font-mono text-[10px] text-[#9A9285]">
                <span>{QUALITY_PRESETS[quality].label}</span>
                <span className="text-[#B69B66]">
                  {mode === 'smart'
                    ? QUALITY_PRESETS[quality].smartDesc
                    : QUALITY_PRESETS[quality].rasterDesc}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Film Mode & Exposure Dial Controls */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            {/* Engine / Film Mode */}
            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.18em] uppercase text-[#9A9285]">
                <span>FILM MODE · 壓縮引擎</span>
                <span>01 / 02</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode('smart')}
                  className={`rounded-sm p-3 text-left transition-all cursor-pointer ${
                    mode === 'smart' ? 'key-cap-active' : 'key-cap hover:border-[#555148]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#B69B66]">
                    <span>CLASSIC</span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        mode === 'smart' ? 'bg-[#D2B67B]' : 'bg-[#3C3933]'
                      }`}
                    />
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-[#F3EDE2]">
                    智慧壓縮
                  </div>
                  <p className="mt-1 text-[11px] text-[#9A9285] leading-snug">
                    保留可選取文字與向量
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('raster')}
                  className={`rounded-sm p-3 text-left transition-all cursor-pointer ${
                    mode === 'raster' ? 'key-cap-active' : 'key-cap hover:border-[#555148]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#B69B66]">
                    <span>COMPACT</span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        mode === 'raster' ? 'bg-[#D2B67B]' : 'bg-[#3C3933]'
                      }`}
                    />
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-[#F3EDE2]">
                    極致轉圖
                  </div>
                  <p className="mt-1 text-[11px] text-[#9A9285] leading-snug">
                    逐頁重壓・掃描檔體積最小
                  </p>
                </button>
              </div>
            </div>

            {/* Resolution Dial */}
            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.18em] uppercase text-[#9A9285]">
                <span>EXPOSURE DIAL · 壓縮強度</span>
                <span>DPI</span>
              </div>

              <div className="lcd-screen rounded-sm p-2.5 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as const).map((qKey) => {
                    const preset = QUALITY_PRESETS[qKey];
                    const active = quality === qKey;
                    const dialCode =
                      qKey === 'low' ? '72' : qKey === 'medium' ? '150' : '300';
                    return (
                      <button
                        key={qKey}
                        type="button"
                        onClick={() => setQuality(qKey)}
                        className={`rounded-sm py-2.5 px-2 text-center transition-all cursor-pointer ${
                          active
                            ? 'bg-[#B69B66]/15 border border-[#B69B66] text-[#F3EDE2]'
                            : 'border border-[#2A2C32] text-[#8E877B] hover:border-[#4A463E]'
                        }`}
                      >
                        <div className="font-mono text-base font-semibold tracking-wider text-[#D8BE88]">
                          {dialCode}
                        </div>
                        <div className="mt-0.5 text-xs font-medium">{preset.label}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Exposure scale ticks */}
                <div className="flex items-center justify-between px-2 pt-1 font-mono text-[9px] text-[#78716C]">
                  <span>-3 · MIN</span>
                  <span className="text-[#B69B66]">
                    {mode === 'smart'
                      ? QUALITY_PRESETS[quality].smartDesc
                      : QUALITY_PRESETS[quality].rasterDesc}
                  </span>
                  <span>MAX · +3</span>
                </div>
              </div>
            </div>

            {/* Shutter Action Bar */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={!hasPending || isAnyCompressing}
                onClick={handleCompressAll}
                className="brass-button flex-1 rounded-sm py-2.5 px-4 font-mono text-xs font-semibold tracking-[0.14em] uppercase disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {isAnyCompressing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    PROCESSING...
                  </>
                ) : (
                  'SHUTTER · 開始全部壓縮'
                )}
              </button>

              {jobs.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="key-cap rounded-sm py-2.5 px-3.5 font-mono text-xs tracking-[0.12em] uppercase text-[#C7BFAE] hover:text-white cursor-pointer"
                >
                  CLEAR
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Playback Screen: Results Queue */}
      {jobs.length > 0 && (
        <section className="camera-chassis rounded-md p-4 sm:p-5 text-[#ECE5D8] space-y-4">
          <div className="flex items-center justify-between border-b border-[#2F2D28] pb-2.5 font-mono text-[11px] tracking-[0.18em] uppercase text-[#9A9285]">
            <span>PLAYBACK SCREEN · 輸出檢視</span>
            <span className="text-[#B69B66]">
              FILES: {String(jobs.length).padStart(2, '0')}
            </span>
          </div>

          <div className="space-y-3">
            {jobs.map((job, idx) => {
              const compressedFilename = getCompressedFilename(job.file.name);
              const savedBytes =
                job.compressedSize !== undefined
                  ? job.originalSize - job.compressedSize
                  : 0;
              const savedPercent =
                job.compressedSize !== undefined && job.originalSize > 0
                  ? Math.round((savedBytes / job.originalSize) * 100)
                  : 0;
              const isLarger =
                job.compressedSize !== undefined &&
                job.compressedSize >= job.originalSize;
              const shareSupported =
                job.compressedBlob !== undefined &&
                canShareFiles(job.compressedBlob, compressedFilename);

              return (
                <div
                  key={job.id}
                  className="lcd-screen rounded-sm p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tracking-[0.14em] text-[#9A9285]">
                        <span className="text-[#D8BE88]">
                          #{String(idx + 1).padStart(3, '0')}
                        </span>
                        <span>ORIG {formatBytes(job.originalSize)}</span>
                        {job.compressedSize !== undefined && (
                          <>
                            <span>→</span>
                            <span className="text-[#F3EDE2] font-semibold">
                              OUT {formatBytes(job.compressedSize)}
                            </span>
                            {!isLarger ? (
                              <span className="border border-[#B69B66]/60 bg-[#B69B66]/15 px-1.5 py-0.5 text-[#DFC794]">
                                -{savedPercent}%
                              </span>
                            ) : (
                              <span className="border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-amber-300">
                                MIN REACHED
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <p className="truncate text-sm sm:text-base font-medium text-[#F3EDE2]">
                        {job.file.name}
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label="移除檔案"
                      onClick={() => handleRemoveJob(job.id)}
                      className="p-1 text-[#8E877B] hover:text-[#F3EDE2] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {job.status === 'compressing' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between font-mono text-[11px] text-[#C7AD76]">
                        <span className="flex items-center gap-2">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          {job.statusText || 'PROCESSING...'}
                        </span>
                        <span>{job.progress}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-[#24262B] overflow-hidden">
                        <div
                          className="h-full bg-[#C9AE74] transition-all duration-300"
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {job.status === 'error' && (
                    <div className="flex items-start gap-2 border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{job.errorMessage}</span>
                    </div>
                  )}

                  {job.status === 'done' && isLarger && (
                    <div className="flex items-start gap-2 border border-amber-500/30 bg-amber-950/25 p-2.5 text-xs text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>此檔原本已高度壓縮，建議改用「72 DPI 極致最小」或「極致轉圖」。</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {(job.status === 'idle' || job.status === 'error') && (
                      <button
                        type="button"
                        onClick={() => compressJob(job, mode, quality)}
                        className="brass-button rounded-sm px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] cursor-pointer"
                      >
                        {job.status === 'error' ? 'RETRY' : 'COMPRESS'}
                      </button>
                    )}

                    {job.status === 'done' && job.compressedBlob && (
                      <>
                        <button
                          type="button"
                          onClick={() => compressJob(job, mode, quality)}
                          className="key-cap rounded-sm px-3 py-1.5 font-mono text-[11px] text-[#C7BFAE] hover:text-white cursor-pointer"
                        >
                          RE-RUN
                        </button>

                        {shareSupported && (
                          <button
                            type="button"
                            onClick={() =>
                              sharePdfFile(job.compressedBlob!, compressedFilename)
                            }
                            className="key-cap rounded-sm px-3 py-1.5 font-mono text-[11px] text-[#D8BE88] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            SHARE
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            triggerDownload(job.compressedBlob!, compressedFilename)
                          }
                          className="brass-button rounded-sm px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          SAVE PDF
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
