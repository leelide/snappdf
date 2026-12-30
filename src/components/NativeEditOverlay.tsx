import { useRef } from 'react';
import { Image as ImageIcon, Trash2 } from 'lucide-react';
import type { NativeImageBlockItem, NativeTextBlockItem } from '../lib/pdfNativeEdit';

interface NativeEditOverlayProps {
  pageIndex: number;
  textBlocks: NativeTextBlockItem[];
  imageBlocks: NativeImageBlockItem[];
  selectedItemId: string | null;
  insertMode: 'select' | 'add-text' | 'add-image';
  onSelectItem: (id: string | null) => void;
  onAddNewTextAt: (pageIndex: number, nx: number, ny: number) => void;
  onRequestInsertImageAt: (pageIndex: number, nx: number, ny: number) => void;
}

export function NativeEditOverlay({
  pageIndex,
  textBlocks,
  imageBlocks,
  selectedItemId,
  insertMode,
  onSelectItem,
  onAddNewTextAt,
  onRequestInsertImageAt,
}: NativeEditOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageTexts = textBlocks.filter((t) => t.pageIndex === pageIndex);
  const pageImages = imageBlocks.filter((im) => im.pageIndex === pageIndex);

  const handleBackgroundClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const nx = Math.max(0.02, Math.min(0.85, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.02, Math.min(0.9, (e.clientY - rect.top) / rect.height));

    if (insertMode === 'add-text') {
      onAddNewTextAt(pageIndex, nx, ny);
    } else if (insertMode === 'add-image') {
      onRequestInsertImageAt(pageIndex, nx, ny);
    } else {
      onSelectItem(null);
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={handleBackgroundClick}
      className={`absolute inset-0 z-20 ${
        insertMode === 'select' ? 'cursor-default' : 'cursor-crosshair'
      }`}
    >
      {/* Image Blocks */}
      {pageImages.map((img) => {
        const isSelected = img.id === selectedItemId;
        const isModified = img.deleted || Boolean(img.replacementPreviewUrl);
        return (
          <div
            key={img.id}
            onClick={(e) => {
              e.stopPropagation();
              onSelectItem(img.id);
            }}
            style={{
              left: `${img.x * 100}%`,
              top: `${img.y * 100}%`,
              width: `${img.w * 100}%`,
              height: `${img.h * 100}%`,
            }}
            className={`absolute border transition-all cursor-pointer overflow-hidden ${
              isSelected
                ? 'border-2 border-[#C81432] ring-2 ring-[#C81432]/25 z-30'
                : isModified
                  ? 'border-emerald-500 border-dashed'
                  : 'border-dashed border-amber-500/70 hover:border-amber-600'
            }`}
          >
            {img.deleted ? (
              <div className="w-full h-full bg-rose-500/20 flex items-center justify-center text-[10px] font-semibold text-rose-700">
                <Trash2 className="h-3.5 w-3.5 mr-1" /> 已標記刪除圖片
              </div>
            ) : img.replacementPreviewUrl ? (
              <img
                src={img.replacementPreviewUrl}
                alt="Replacement"
                className="w-full h-full object-fill"
              />
            ) : (
              <span className="inline-flex items-center gap-1 px-1 py-0.5 bg-amber-500/85 text-white text-[9px] rounded-br-xs">
                <ImageIcon className="h-2.5 w-2.5" /> 圖片
              </span>
            )}
          </div>
        );
      })}

      {/* Native Text Blocks */}
      {pageTexts.map((blk) => {
        const isSelected = blk.id === selectedItemId;
        const isChanged = blk.isNew || blk.deleted || blk.editedText !== blk.originalText;
        return (
          <div
            key={blk.id}
            onClick={(e) => {
              e.stopPropagation();
              onSelectItem(blk.id);
            }}
            style={{
              left: `${blk.x * 100}%`,
              top: `${blk.y * 100}%`,
              width: `${blk.w * 100}%`,
              minHeight: `${blk.h * 100}%`,
            }}
            className={`absolute cursor-pointer transition-all ${
              isSelected
                ? 'border-2 border-[#C81432] bg-white/95 z-30 shadow-sm'
                : isChanged
                  ? 'border border-emerald-500 bg-white/90'
                  : 'border border-dashed border-sky-500/60 hover:bg-sky-50/35'
            }`}
          >
            {blk.deleted ? (
              <div className="w-full h-full bg-rose-500/15 text-[10px] text-rose-700 px-1 flex items-center">
                （已標記刪除文字）
              </div>
            ) : isChanged ? (
              <div
                style={{
                  color: blk.colorHex,
                  fontSize: `${Math.max(9, blk.fontSize * 0.85)}px`,
                }}
                className="whitespace-pre-wrap leading-snug px-0.5"
              >
                {blk.editedText}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
