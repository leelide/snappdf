import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { OptionalContentConfig } from 'pdfjs-dist/types/src/display/optional_content_config';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Download,
  Eye,
  FilePlus2,
  FileUp,
  GripVertical,
  Loader2,
  Redo2,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { createBlankOrganizedPage, type OrganizedPageItem } from '../lib/pdfOrganize';
import { VirtualThumbnail } from './VirtualThumbnail';

interface OrganizeGridCanvasProps {
  pages: OrganizedPageItem[];
  activePageIndex: number;
  baseOrgSourceId: string | null;
  activePdfDoc: PDFDocumentProxy | null;
  ocgConfig: OptionalContentConfig | null;
  ocgRevision: number;
  zoom: number;
  isExporting: boolean;
  onSetPages: (updater: (prev: OrganizedPageItem[]) => OrganizedPageItem[]) => void;
  onSelectActiveIndex: (index: number) => void;
  onAddMorePdfs: () => void;
  onExportPdf: (onlySelected: boolean) => void;
  onApplyToCurrentDoc: () => Promise<void>;
  onThumbnailReady: (pageNum: number, url: string) => void;
}

export function OrganizeGridCanvas({
  pages,
  activePageIndex,
  baseOrgSourceId,
  activePdfDoc,
  ocgConfig,
  ocgRevision,
  zoom,
  isExporting,
  onSetPages,
  onSelectActiveIndex,
  onAddMorePdfs,
  onExportPdf,
  onApplyToCurrentDoc,
  onThumbnailReady,
}: OrganizeGridCanvasProps) {
  const [undoStack, setUndoStack] = useState<OrganizedPageItem[][]>([]);
  const [redoStack, setRedoStack] = useState<OrganizedPageItem[][]>([]);
  const [draggedIds, setDraggedIds] = useState<string[]>([]);
  const [dropTarget, setDropTarget] = useState<{
    index: number;
    position: 'before' | 'after';
  } | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const lastClickedIdxRef = useRef<number | null>(null);

  const commitChange = useCallback(
    (updater: (prev: OrganizedPageItem[]) => OrganizedPageItem[]) => {
      const next = updater(pages);
      if (next === pages) return;
      setUndoStack((u) => [...u.slice(-24), pages]);
      setRedoStack([]);
      onSetPages(() => next);
      setLocalError(null);
    },
    [pages, onSetPages]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, pages]);
    onSetPages(() => previous);
    setLocalError(null);
  }, [undoStack, pages, onSetPages]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, pages]);
    onSetPages(() => next);
    setLocalError(null);
  }, [redoStack, pages, onSetPages]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape' && previewIndex !== null) {
        setPreviewIndex(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, previewIndex]);

  const selectedCount = pages.filter((p) => p.selected).length;

  const toggleSelect = (index: number, id: string, shiftKey: boolean) => {
    onSetPages((prev) => {
      if (shiftKey && lastClickedIdxRef.current !== null) {
        const start = Math.min(lastClickedIdxRef.current, index);
        const end = Math.max(lastClickedIdxRef.current, index);
        return prev.map((p, idx) =>
          idx >= start && idx <= end ? { ...p, selected: true } : p
        );
      }
      return prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p));
    });
    lastClickedIdxRef.current = index;
    onSelectActiveIndex(index);
  };

  const handleDeleteSingle = (index: number, id: string) => {
    if (pages.length <= 1) {
      setLocalError('PDF 至少必須保留 1 個頁面，無法全部刪除。');
      return;
    }
    commitChange((prev) => prev.filter((p) => p.id !== id));
    if (activePageIndex >= pages.length - 1) {
      onSelectActiveIndex(Math.max(0, pages.length - 2));
    } else if (index < activePageIndex) {
      onSelectActiveIndex(Math.max(0, activePageIndex - 1));
    }
    if (previewIndex === index) setPreviewIndex(null);
  };

  const handleDeleteSelected = () => {
    if (selectedCount === 0) return;
    if (pages.length - selectedCount < 1) {
      setLocalError('無法刪除所有已選頁面，PDF 至少必須保留 1 頁。');
      return;
    }
    commitChange((prev) => prev.filter((p) => !p.selected));
    onSelectActiveIndex(0);
  };

  const handleRotateSelected = (delta: number) => {
    if (selectedCount === 0) return;
    commitChange((prev) =>
      prev.map((p) =>
        p.selected ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p
      )
    );
  };

  const handleMoveSingle = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    commitChange((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    onSelectActiveIndex(target);
  };

  const handleDuplicate = (index: number) => {
    commitChange((prev) => {
      const src = prev[index];
      if (!src) return prev;
      const copy: OrganizedPageItem = {
        ...src,
        id: crypto.randomUUID(),
      };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const handleInsertBlank = () => {
    commitChange((prev) => {
      const blank = createBlankOrganizedPage();
      const insertAt =
        activePageIndex >= 0 && activePageIndex < prev.length
          ? activePageIndex + 1
          : prev.length;
      const next = [...prev];
      next.splice(insertAt, 0, blank);
      return next;
    });
  };

  const handleReverse = () => {
    if (pages.length < 2) return;
    commitChange((prev) => [...prev].reverse());
  };

  const handleDragStart = (e: React.DragEvent, page: OrganizedPageItem) => {
    const ids =
      page.selected && selectedCount > 1
        ? pages.filter((p) => p.selected).map((p) => p.id)
        : [page.id];
    setDraggedIds(ids);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', ids.join(','));
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIds.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const isAfter = e.clientX > rect.left + rect.width / 2;
    setDropTarget({ index, position: isAfter ? 'after' : 'before' });
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIds.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const isAfter = e.clientX > rect.left + rect.width / 2;
    const draggedSet = new Set(draggedIds);

    commitChange((prev) => {
      const moving = prev.filter((p) => draggedSet.has(p.id));
      if (moving.length === 0) return prev;
      const anchor = prev[targetIndex];
      const remaining = prev.filter((p) => !draggedSet.has(p.id));
      if (!anchor || draggedSet.has(anchor.id)) {
        const clamped = Math.min(remaining.length, Math.max(0, targetIndex));
        const next = [...remaining];
        next.splice(clamped, 0, ...moving);
        return next;
      }
      const anchorIdx = remaining.findIndex((p) => p.id === anchor.id);
      const insertAt = isAfter ? anchorIdx + 1 : anchorIdx;
      const next = [...remaining];
      next.splice(insertAt, 0, ...moving);
      return next;
    });

    setDraggedIds([]);
    setDropTarget(null);
  };

  const cardMinWidth = Math.max(138, Math.min(240, Math.round(168 * (zoom / 100))));
  const previewPage =
    previewIndex !== null && pages[previewIndex] ? pages[previewIndex] : null;

  return (
    <div className="p-4 sm:p-6 space-y-4">
      {/* Top Action Bar */}
      <div className="sticky top-2 z-20 rounded-md border border-[#CBD5E1] bg-white/95 backdrop-blur-md px-3.5 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onAddMorePdfs}
            className="rounded-sm border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileUp className="h-3.5 w-3.5 text-[#C81432]" />
            加入／合併 PDF
          </button>

          <button
            type="button"
            onClick={handleInsertBlank}
            className="rounded-sm border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-[#C81432]" />
            + 空白頁
          </button>

          <button
            type="button"
            disabled={pages.length < 2}
            onClick={handleReverse}
            className="rounded-sm border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-35 cursor-pointer"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            反轉頁序
          </button>

          <div className="h-4 w-px bg-[#E2E8F0] mx-0.5" />

          <button
            type="button"
            onClick={() =>
              onSetPages((prev) => prev.map((p) => ({ ...p, selected: true })))
            }
            className="rounded-sm border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] px-2 py-1 text-[11px] cursor-pointer"
          >
            全選
          </button>
          <button
            type="button"
            onClick={() =>
              onSetPages((prev) => prev.map((p) => ({ ...p, selected: false })))
            }
            className="rounded-sm border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] px-2 py-1 text-[11px] cursor-pointer"
          >
            全不選
          </button>

          {selectedCount > 0 && (
            <>
              <button
                type="button"
                onClick={() => handleRotateSelected(-90)}
                title="勾選頁面左轉 90°"
                className="rounded-sm border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-2 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                左轉
              </button>
              <button
                type="button"
                onClick={() => handleRotateSelected(90)}
                title="勾選頁面右轉 90°"
                className="rounded-sm border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-2 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className="h-3 w-3" />
                右轉
              </button>
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="rounded-sm border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                刪除已選 ({selectedCount})
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            title="復原 (Ctrl+Z)"
            className="rounded-sm border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] p-1.5 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            title="重做 (Ctrl+Y)"
            className="rounded-sm border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] p-1.5 disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          {selectedCount > 0 && selectedCount < pages.length && (
            <button
              type="button"
              disabled={isExporting || isApplying}
              onClick={() => onExportPdf(true)}
              className="rounded-sm border border-[#C81432] bg-[#FDF2F4] hover:bg-[#FCE7EB] text-[#A80F28] px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-40"
            >
              僅匯出已選 ({selectedCount})
            </button>
          )}

          <button
            type="button"
            disabled={isExporting || isApplying}
            onClick={() => onExportPdf(false)}
            className="rounded-sm border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            匯出 PDF
          </button>

          <button
            type="button"
            disabled={isExporting || isApplying}
            onClick={() => {
              setIsApplying(true);
              void onApplyToCurrentDoc().finally(() => setIsApplying(false));
            }}
            className="brass-btn rounded-sm px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            {isApplying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            套用至目前文件
          </button>
        </div>
      </div>

      {localError && (
        <div className="rounded-sm border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 flex items-center justify-between">
          <span>{localError}</span>
          <button
            type="button"
            onClick={() => setLocalError(null)}
            className="p-0.5 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <p className="text-[11.5px] text-[#6B7280]">
        直接<strong>拖曳頁面卡片</strong>即可調整順序，勾選多頁（支援 <kbd className="px-1 py-0.5 bg-white border border-[#CBD5E1] rounded-xs text-[10px]">Shift</kbd> 連選）可批次刪除或旋轉；完成後點擊「套用至目前文件」即可帶著新頁序繼續閱讀、標註、簽名或翻譯。
      </p>

      {/* Responsive Thumbnail Grid */}
      <div
        className="grid gap-4"
        style={{
          gridTemplateColumns: `repeat(auto-fill, minmax(${cardMinWidth}px, 1fr))`,
        }}
      >
        {pages.map((page, index) => {
          const isActive = index === activePageIndex;
          const isDragging = draggedIds.includes(page.id);
          const isDropBefore =
            dropTarget?.index === index && dropTarget.position === 'before';
          const isDropAfter =
            dropTarget?.index === index && dropTarget.position === 'after';

          return (
            <div
              key={page.id}
              draggable
              onDragStart={(e) => handleDragStart(e, page)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDrop={(e) => handleDrop(e, index)}
              onDragEnd={() => {
                setDraggedIds([]);
                setDropTarget(null);
              }}
              className={`group rounded-md border bg-white p-2.5 shadow-xs transition-all flex flex-col gap-2 select-none ${
                isActive
                  ? 'border-[#C81432] ring-2 ring-[#C81432]/20'
                  : page.selected
                    ? 'border-[#94A3B8]'
                    : 'border-[#E2E8F0] opacity-75'
              } ${isDragging ? 'opacity-40 scale-95' : ''} ${
                isDropBefore ? 'border-l-4 border-l-[#C81432]' : ''
              } ${isDropAfter ? 'border-r-4 border-r-[#C81432]' : ''}`}
            >
              {/* Card Top Controls */}
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={(e) => toggleSelect(index, page.id, e.shiftKey)}
                  title="勾選頁面（Shift 可連選）"
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-[#6B7280] cursor-pointer"
                >
                  <span
                    className={`h-4 w-4 rounded-xs border flex items-center justify-center ${
                      page.selected
                        ? 'bg-[#C81432] border-[#C81432] text-white'
                        : 'border-[#CBD5E1] bg-white'
                    }`}
                  >
                    {page.selected && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <GripVertical className="h-3.5 w-3.5 text-[#9CA3AF] cursor-grab" />
                </button>

                <div className="flex items-center gap-0.5">
                  {page.kind !== 'blank' && (
                    <button
                      type="button"
                      title="放大預覽"
                      onClick={() => setPreviewIndex(index)}
                      className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#111827] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    title="順時針旋轉 90°"
                    onClick={() =>
                      commitChange((prev) =>
                        prev.map((p) =>
                          p.id === page.id
                            ? { ...p, rotation: (p.rotation + 90) % 360 }
                            : p
                        )
                      )
                    }
                    className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#111827] cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="複製此頁"
                    onClick={() => handleDuplicate(index)}
                    className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#111827] cursor-pointer"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="刪除此頁"
                    disabled={pages.length <= 1}
                    onClick={() => handleDeleteSingle(index, page.id)}
                    className="p-1 rounded-xs text-[#6B7280] hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Thumbnail */}
              <div
                onClick={(e) => toggleSelect(index, page.id, e.shiftKey)}
                className="aspect-[3/4] rounded-xs bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center overflow-hidden p-1.5 cursor-pointer"
              >
                {page.kind === 'blank' ? (
                  <div className="w-[78%] h-[92%] bg-white border border-dashed border-[#94A3B8] flex items-center justify-center text-[11px] text-[#64748B]">
                    空白 A4 頁
                  </div>
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center transition-transform duration-200"
                    style={{ transform: `rotate(${page.rotation}deg)` }}
                  >
                    <VirtualThumbnail
                      pdfDoc={
                        page.sourceFileId === baseOrgSourceId ? activePdfDoc : null
                      }
                      pageNumber={page.sourcePageIndex + 1}
                      cachedUrl={page.thumbnailUrl}
                      ocgConfig={ocgConfig}
                      ocgRevision={ocgRevision}
                      alt={`Page ${index + 1}`}
                      onThumbnailReady={onThumbnailReady}
                    />
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between pt-1 border-t border-[#F1F5F9]">
                <button
                  type="button"
                  disabled={index === 0}
                  title="往前移一頁"
                  onClick={() => handleMoveSingle(index, -1)}
                  className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] disabled:opacity-25 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>

                <div className="text-center min-w-0 px-1">
                  <div className="font-mono text-[11px] font-semibold text-[#111827]">
                    第 {index + 1} 頁
                  </div>
                  <div className="text-[9.5px] text-[#6B7280] truncate">
                    {page.kind === 'blank'
                      ? '新增空白頁'
                      : `原 P.${page.sourcePageIndex + 1}${page.rotation ? ` · +${page.rotation}°` : ''}`}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={index === pages.length - 1}
                  title="往後移一頁"
                  onClick={() => handleMoveSingle(index, 1)}
                  className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] disabled:opacity-25 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* High-Res Preview Modal */}
      {previewPage && previewIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewIndex(null)}
        >
          <div
            className="bg-white rounded-md border border-[#CBD5E1] shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2 bg-[#F8FAFC]">
              <div className="text-xs font-semibold text-[#111827]">
                第 {previewIndex + 1} 頁 / 共 {pages.length} 頁
                <span className="ml-2 font-normal text-[#6B7280]">
                  ({previewPage.sourceFileName} · P.{previewPage.sourcePageIndex + 1})
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={previewIndex <= 0}
                  onClick={() => setPreviewIndex((i) => (i !== null ? i - 1 : null))}
                  className="px-2 py-1 rounded-xs border border-[#CBD5E1] bg-white text-xs inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                  上一頁
                </button>
                <button
                  type="button"
                  disabled={previewIndex >= pages.length - 1}
                  onClick={() => setPreviewIndex((i) => (i !== null ? i + 1 : null))}
                  className="px-2 py-1 rounded-xs border border-[#CBD5E1] bg-white text-xs inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer"
                >
                  下一頁
                  <ArrowRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={pages.length <= 1}
                  onClick={() => handleDeleteSingle(previewIndex, previewPage.id)}
                  className="px-2 py-1 rounded-xs border border-rose-300 bg-rose-50 text-rose-700 text-xs inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  刪除
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewIndex(null)}
                  className="p-1 rounded-xs hover:bg-[#E2E8F0] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-6 bg-[#E5E7EB] flex items-center justify-center">
              <div
                className="bg-white shadow-lg p-2 max-w-md w-full"
                style={{ transform: `rotate(${previewPage.rotation}deg)` }}
              >
                <VirtualThumbnail
                  pdfDoc={
                    previewPage.sourceFileId === baseOrgSourceId ? activePdfDoc : null
                  }
                  pageNumber={previewPage.sourcePageIndex + 1}
                  cachedUrl={previewPage.thumbnailUrl}
                  ocgConfig={ocgConfig}
                  ocgRevision={ocgRevision}
                  alt={`Preview Page ${previewIndex + 1}`}
                  className="w-full h-auto"
                  onThumbnailReady={onThumbnailReady}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
