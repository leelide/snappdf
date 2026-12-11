import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Loader2,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import {
  exportOrganizedPdf,
  loadPdfPagesForOrganize,
  type OrganizedPageItem,
  type SourcePdfEntry,
} from '../lib/pdfOrganize';
import { triggerDownload } from '../lib/format';

export function OrganizeSection() {
  const [sources, setSources] = useState<Map<string, SourcePdfEntry>>(new Map());
  const [pages, setPages] = useState<OrganizedPageItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAddFiles = async (fileList: FileList | File[]) => {
    const pdfs = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length === 0) return;

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const nextSources = new Map(sources);
      const addedPages: OrganizedPageItem[] = [];
      for (const file of pdfs) {
        const { source, pages: filePages } = await loadPdfPagesForOrganize(file);
        nextSources.set(source.id, source);
        addedPages.push(...filePages);
      }
      setSources(nextSources);
      setPages((prev) => [...prev, ...addedPages]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '載入 PDF 失敗');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p))
    );
  };

  const rotatePage = (id: string, delta: number) => {
    setPages((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p
      )
    );
  };

  const movePage = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const removePage = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
  };

  const handleExport = async (onlySelected: boolean) => {
    const targetPages = onlySelected ? pages.filter((p) => p.selected) : pages;
    if (targetPages.length === 0) return;
    setIsExporting(true);
    setErrorMsg(null);
    try {
      const blob = await exportOrganizedPdf(sources, targetPages);
      const firstFileName = targetPages[0].sourceFileName.replace(/\.pdf$/i, '');
      const suffix = onlySelected ? '_extracted' : '_edited';
      triggerDownload(blob, `${firstFileName}${suffix}.pdf`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '匯出 PDF 失敗');
    } finally {
      setIsExporting(false);
    }
  };

  const selectedCount = pages.filter((p) => p.selected).length;

  return (
    <section className="camera-chassis rounded-md p-4 sm:p-5 text-[#ECE5D8] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2F2D28] pb-3">
        <div>
          <div className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#B69B66]">
            CONTACT SHEET · MERGE / SPLIT / ROTATE / REORDER
          </div>
          <p className="mt-1 text-xs text-[#A9A194]">
            可同時加入多份 PDF 合併，或調整頁序、旋轉角度與勾選分割擷取。
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              handleAddFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
            className="brass-button rounded-sm inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] cursor-pointer"
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            ADD PDF
          </button>

          {pages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPages([]);
                setSources(new Map());
              }}
              className="key-cap rounded-sm px-3 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[#C7BFAE] hover:text-white cursor-pointer"
            >
              CLEAR
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {pages.length === 0 ? (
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
          className="lcd-screen rounded-sm px-6 py-14 text-center hover:border-[#B69B66]/70 transition-colors cursor-pointer"
        >
          <p className="text-base sm:text-lg font-medium text-[#F3EDE2]">
            點擊加入一份或多份 PDF 開始編排
          </p>
          <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E877B]">
            LOAD FILM ROLL · MERGE · SPLIT · ROTATE
          </p>
        </div>
      ) : (
        <>
          <div className="lcd-screen rounded-sm px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#B6AEA0]">
              <span>
                FRAMES <strong className="text-[#F3EDE2]">{pages.length}</strong> · SELECTED{' '}
                <strong className="text-[#D8BE88]">{selectedCount}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  setPages((prev) => prev.map((p) => ({ ...p, selected: true })))
                }
                className="underline underline-offset-4 hover:text-white cursor-pointer"
              >
                ALL
              </button>
              <button
                type="button"
                onClick={() =>
                  setPages((prev) => prev.map((p) => ({ ...p, selected: false })))
                }
                className="underline underline-offset-4 hover:text-white cursor-pointer"
              >
                NONE
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedCount > 0 && selectedCount < pages.length && (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleExport(true)}
                  className="key-cap rounded-sm px-3 py-1.5 font-mono text-[11px] text-[#D8BE88] disabled:opacity-40 cursor-pointer"
                >
                  EXTRACT ({selectedCount})
                </button>
              )}

              <button
                type="button"
                disabled={isExporting}
                onClick={() => handleExport(false)}
                className="brass-button rounded-sm inline-flex items-center gap-1.5 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] disabled:opacity-40 cursor-pointer"
              >
                {isExporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                EXPORT PDF
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {pages.map((page, index) => (
              <div
                key={page.id}
                className={`rounded-sm p-2.5 flex flex-col gap-2 transition-all ${
                  page.selected
                    ? 'key-cap-active'
                    : 'key-cap opacity-65'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-[#D8BE88]">
                    F.{String(index + 1).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    aria-label="勾選頁面"
                    onClick={() => toggleSelect(page.id)}
                    className={`h-4 w-4 rounded-xs border flex items-center justify-center cursor-pointer ${
                      page.selected
                        ? 'bg-[#B69B66] border-[#D8BE88] text-[#141517]'
                        : 'border-[#524E46]'
                    }`}
                  >
                    {page.selected && <Check className="h-2.5 w-2.5" />}
                  </button>
                </div>

                <div
                  onClick={() => toggleSelect(page.id)}
                  className="aspect-[3/4] lcd-screen rounded-xs flex items-center justify-center overflow-hidden p-1.5 cursor-pointer"
                >
                  <img
                    src={page.thumbnailUrl}
                    alt={`Page ${index + 1}`}
                    className="max-h-full max-w-full object-contain transition-transform duration-300"
                    style={{ transform: `rotate(${page.rotation}deg)` }}
                  />
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-[#2E2D28]">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      title="往前移"
                      disabled={index === 0}
                      onClick={() => movePage(index, -1)}
                      className="p-1 text-[#A9A194] hover:text-white disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="往後移"
                      disabled={index === pages.length - 1}
                      onClick={() => movePage(index, 1)}
                      className="p-1 text-[#A9A194] hover:text-white disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      title="向左旋轉 90°"
                      onClick={() => rotatePage(page.id, -90)}
                      className="p-1 text-[#A9A194] hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="向右旋轉 90°"
                      onClick={() => rotatePage(page.id, 90)}
                      className="p-1 text-[#A9A194] hover:text-white cursor-pointer"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="刪除此頁"
                      onClick={() => removePage(page.id)}
                      className="p-1 text-[#8E877B] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
