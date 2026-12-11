import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  imagesToPdf,
  pdfToImages,
  type ImageMarginMode,
  type RenderedPdfPageImage,
} from '../lib/pdfConvert';
import { triggerDownload } from '../lib/format';

type ConvertTab = 'img-to-pdf' | 'pdf-to-img';

interface ImageEntry {
  id: string;
  file: File;
  previewUrl: string;
}

export function ConvertSection() {
  const [tab, setTab] = useState<ConvertTab>('img-to-pdf');

  const [images, setImages] = useState<ImageEntry[]>([]);
  const [marginMode, setMarginMode] = useState<ImageMarginMode>('editorial');
  const [isBuildingPdf, setIsBuildingPdf] = useState(false);
  const imgInputRef = useRef<HTMLInputElement>(null);

  const [imgFormat, setImgFormat] = useState<'png' | 'jpeg'>('jpeg');
  const [renderedPages, setRenderedPages] = useState<RenderedPdfPageImage[]>([]);
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState('');
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAddImages = (fileList: FileList | File[]) => {
    const valid = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) return;
    const entries = valid.map((file) => ({
      id: crypto.randomUUID(),
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setImages((prev) => [...prev, ...entries]);
    setErrorMsg(null);
  };

  const moveImage = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleExportPdfFromImages = async () => {
    if (images.length === 0) return;
    setIsBuildingPdf(true);
    setErrorMsg(null);
    try {
      const blob = await imagesToPdf(
        images.map((i) => i.file),
        marginMode
      );
      triggerDownload(blob, 'retro_studio_images.pdf');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '圖片轉 PDF 失敗');
    } finally {
      setIsBuildingPdf(false);
    }
  };

  const handleSelectPdfToConvert = async (file: File) => {
    renderedPages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setRenderedPages([]);
    setIsRendering(true);
    setErrorMsg(null);
    try {
      const results = await pdfToImages(file, imgFormat, 2.0, (curr, total) => {
        setRenderProgress(`RENDERING FRAME ${curr} / ${total}...`);
      });
      setRenderedPages(results);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF 轉圖片失敗');
    } finally {
      setIsRendering(false);
      setRenderProgress('');
    }
  };

  return (
    <section className="camera-chassis rounded-md p-4 sm:p-5 text-[#ECE5D8] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2F2D28] pb-3">
        <div>
          <div className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#B69B66]">
            DARKROOM LAB · IMAGE &amp; PDF CONVERTER
          </div>
          <p className="mt-1 text-xs text-[#A9A194]">
            將多張相片裝訂成 PDF，或將 PDF 沖洗匯出為高解析 JPEG / PNG。
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setTab('img-to-pdf')}
            className={`rounded-sm px-3.5 py-1.5 font-mono text-[11px] tracking-[0.08em] cursor-pointer ${
              tab === 'img-to-pdf'
                ? 'key-cap-active text-[#D8BE88]'
                : 'key-cap text-[#A9A194]'
            }`}
          >
            IMG → PDF
          </button>
          <button
            type="button"
            onClick={() => setTab('pdf-to-img')}
            className={`rounded-sm px-3.5 py-1.5 font-mono text-[11px] tracking-[0.08em] cursor-pointer ${
              tab === 'pdf-to-img'
                ? 'key-cap-active text-[#D8BE88]'
                : 'key-cap text-[#A9A194]'
            }`}
          >
            PDF → IMG
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {tab === 'img-to-pdf' ? (
        <div className="space-y-4">
          <input
            ref={imgInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleAddImages(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A9285]">
                FRAME:
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMarginMode('editorial')}
                  className={`rounded-sm px-3 py-1.5 text-xs cursor-pointer ${
                    marginMode === 'editorial'
                      ? 'key-cap-active text-[#D8BE88]'
                      : 'key-cap text-[#A9A194]'
                  }`}
                >
                  A4 留白
                </button>
                <button
                  type="button"
                  onClick={() => setMarginMode('none')}
                  className={`rounded-sm px-3 py-1.5 text-xs cursor-pointer ${
                    marginMode === 'none'
                      ? 'key-cap-active text-[#D8BE88]'
                      : 'key-cap text-[#A9A194]'
                  }`}
                >
                  原圖滿版
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="key-cap rounded-sm inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F3EDE2] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#B69B66]" />
                ADD IMAGES
              </button>

              {images.length > 0 && (
                <button
                  type="button"
                  disabled={isBuildingPdf}
                  onClick={handleExportPdfFromImages}
                  className="brass-button rounded-sm inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] disabled:opacity-40 cursor-pointer"
                >
                  {isBuildingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  BUILD PDF ({images.length})
                </button>
              )}
            </div>
          </div>

          {images.length === 0 ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => imgInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  imgInputRef.current?.click();
                }
              }}
              className="lcd-screen rounded-sm px-6 py-14 text-center hover:border-[#B69B66]/70 transition-colors cursor-pointer"
            >
              <p className="text-base sm:text-lg font-medium text-[#F3EDE2]">
                點擊選取 JPG / PNG 圖片
              </p>
              <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E877B]">
                SELECT PHOTOS TO BIND INTO PDF
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {images.map((item, idx) => (
                <div
                  key={item.id}
                  className="key-cap rounded-sm p-2.5 space-y-2"
                >
                  <div className="font-mono text-[10px] text-[#D8BE88]">
                    EXP.{String(idx + 1).padStart(2, '0')}
                  </div>
                  <div className="aspect-[3/4] lcd-screen rounded-xs flex items-center justify-center overflow-hidden p-1.5">
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between border-t border-[#2E2D28] pt-1">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveImage(idx, -1)}
                        className="p-1 text-[#A9A194] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === images.length - 1}
                        onClick={() => moveImage(idx, 1)}
                        className="p-1 text-[#A9A194] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeImage(item.id)}
                      className="p-1 text-[#8E877B] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <input
            ref={pdfInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleSelectPdfToConvert(f);
              e.target.value = '';
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A9285]">
                FORMAT:
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setImgFormat('jpeg')}
                  className={`rounded-sm px-3 py-1.5 font-mono text-xs cursor-pointer ${
                    imgFormat === 'jpeg'
                      ? 'key-cap-active text-[#D8BE88]'
                      : 'key-cap text-[#A9A194]'
                  }`}
                >
                  JPG
                </button>
                <button
                  type="button"
                  onClick={() => setImgFormat('png')}
                  className={`rounded-sm px-3 py-1.5 font-mono text-xs cursor-pointer ${
                    imgFormat === 'png'
                      ? 'key-cap-active text-[#D8BE88]'
                      : 'key-cap text-[#A9A194]'
                  }`}
                >
                  PNG
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={isRendering}
              onClick={() => pdfInputRef.current?.click()}
              className="brass-button rounded-sm inline-flex items-center gap-2 px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] disabled:opacity-40 cursor-pointer"
            >
              {isRendering ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              SELECT PDF
            </button>
          </div>

          {isRendering && (
            <div className="lcd-screen rounded-sm p-8 text-center font-mono text-xs text-[#D8BE88]">
              <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />
              {renderProgress || 'RENDERING...'}
            </div>
          )}

          {!isRendering && renderedPages.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {renderedPages.map((page) => (
                <div
                  key={page.pageNumber}
                  className="key-cap rounded-sm p-2.5 space-y-2"
                >
                  <div className="font-mono text-[10px] text-[#D8BE88]">
                    P.{String(page.pageNumber).padStart(2, '0')}
                  </div>
                  <div className="aspect-[3/4] lcd-screen rounded-xs flex items-center justify-center overflow-hidden p-1.5">
                    <img
                      src={page.previewUrl}
                      alt={page.filename}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => triggerDownload(page.blob, page.filename)}
                    className="brass-button w-full rounded-sm inline-flex items-center justify-center gap-1.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    SAVE
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
