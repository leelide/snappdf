import { useRef } from 'react';
import { Check, Download, ImagePlus, Loader2, RefreshCw, RotateCcw, Trash2, Type } from 'lucide-react';
import type { NativeImageBlockItem, NativeTextBlockItem } from '../lib/pdfNativeEdit';

interface NativeEditInspectorProps {
  hasFile: boolean;
  activePageNumber: number;
  isScanning: boolean;
  isExporting: boolean;
  exportProgress: string;
  textBlocks: NativeTextBlockItem[];
  imageBlocks: NativeImageBlockItem[];
  selectedItemId: string | null;
  insertMode: 'select' | 'add-text' | 'add-image';
  onSetInsertMode: (mode: 'select' | 'add-text' | 'add-image') => void;
  onRescanPage: () => void;
  onUpdateTextBlock: (id: string, patch: Partial<NativeTextBlockItem>) => void;
  onReplaceImage: (id: string, file: File) => void;
  onUpdateImageBlock: (id: string, patch: Partial<NativeImageBlockItem>) => void;
  onExportEdited: (applyToDoc: boolean) => void;
}

export function NativeEditInspector({
  hasFile,
  activePageNumber,
  isScanning,
  isExporting,
  exportProgress,
  textBlocks,
  imageBlocks,
  selectedItemId,
  insertMode,
  onSetInsertMode,
  onRescanPage,
  onUpdateTextBlock,
  onReplaceImage,
  onUpdateImageBlock,
  onExportEdited,
}: NativeEditInspectorProps) {
  const replaceImgRef = useRef<HTMLInputElement>(null);
  const selectedText = textBlocks.find((t) => t.id === selectedItemId) ?? null;
  const selectedImage = imageBlocks.find((im) => im.id === selectedItemId) ?? null;

  const modifiedCount =
    textBlocks.filter((t) => (t.isNew ? !t.deleted && t.editedText.trim() : t.deleted || t.editedText !== t.originalText)).length +
    imageBlocks.filter((im) => (im.isNew ? !im.deleted && Boolean(im.replacementBytes) : im.deleted || Boolean(im.replacementBytes))).length;

  return (
    <div className="space-y-4">
      <input
        ref={replaceImgRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && selectedImage) {
            onReplaceImage(selectedImage.id, file);
          }
          e.target.value = '';
        }}
      />

      <p className="text-xs text-[#6B7280]">
        使用 MuPDF 原生內容流編修：直接點選左側第 {activePageNumber} 頁的藍框文字或黃框圖片進行修改、刪除或替換。
      </p>

      <div className="flex items-center justify-between text-xs">
        <span className="font-mono text-[10.5px] text-[#6B7280]">
          已偵測 {textBlocks.filter((t) => t.pageIndex === activePageNumber - 1).length} 文字塊 ·{' '}
          {imageBlocks.filter((im) => im.pageIndex === activePageNumber - 1).length} 張圖片
        </span>
        <button
          type="button"
          disabled={!hasFile || isScanning}
          onClick={onRescanPage}
          className="text-[11px] text-[#A80F28] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className={`h-3 w-3 ${isScanning ? 'animate-spin' : ''}`} />
          掃描本頁
        </button>
      </div>

      {/* Mode Switch */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onSetInsertMode('select')}
          className={`py-1.5 px-2 rounded-sm border text-[11px] cursor-pointer ${
            insertMode === 'select'
              ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28] font-semibold'
              : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
          }`}
        >
          點選改原內容
        </button>
        <button
          type="button"
          onClick={() => onSetInsertMode('add-text')}
          className={`py-1.5 px-2 rounded-sm border text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer ${
            insertMode === 'add-text'
              ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28] font-semibold'
              : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
          }`}
        >
          <Type className="h-3 w-3" />
          插入文字
        </button>
        <button
          type="button"
          onClick={() => onSetInsertMode('add-image')}
          className={`py-1.5 px-2 rounded-sm border text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer ${
            insertMode === 'add-image'
              ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28] font-semibold'
              : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
          }`}
        >
          <ImagePlus className="h-3 w-3" />
          插入圖片
        </button>
      </div>

      {/* Selected Text Block Editor */}
      {selectedText && (
        <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-sm p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#111827]">
              編輯文字區塊（P.{selectedText.pageIndex + 1}）
            </span>
            <div className="flex items-center gap-1.5">
              {!selectedText.isNew && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTextBlock(selectedText.id, {
                      editedText: selectedText.originalText,
                      deleted: false,
                    })
                  }
                  className="text-[11px] text-[#6B7280] hover:text-[#111827] inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  還原
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onUpdateTextBlock(selectedText.id, { deleted: !selectedText.deleted })
                }
                className="text-[11px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                {selectedText.deleted ? '取消刪除' : '刪除'}
              </button>
            </div>
          </div>

          <textarea
            rows={4}
            disabled={selectedText.deleted}
            value={selectedText.editedText}
            onChange={(e) =>
              onUpdateTextBlock(selectedText.id, { editedText: e.target.value })
            }
            className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2.5 py-1.5 text-xs resize-y disabled:bg-[#F1F5F9]"
          />

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="block font-mono text-[10px] text-[#6B7280]">
                字體大小 ({selectedText.fontSize} pt)
              </label>
              <input
                type="range"
                min={7}
                max={48}
                value={selectedText.fontSize}
                onChange={(e) =>
                  onUpdateTextBlock(selectedText.id, { fontSize: Number(e.target.value) })
                }
                className="w-full accent-[#C81432]"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] text-[#6B7280]">文字顏色</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={selectedText.colorHex}
                  onChange={(e) =>
                    onUpdateTextBlock(selectedText.id, { colorHex: e.target.value })
                  }
                  className="h-7 w-10 rounded-xs border border-[#CBD5E1] cursor-pointer"
                />
                <span className="font-mono text-[11px] text-[#6B7280]">
                  {selectedText.colorHex}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Selected Image Block Editor */}
      {selectedImage && (
        <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-sm p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#111827]">
              編輯圖片（P.{selectedImage.pageIndex + 1} · {selectedImage.pixelWidth}×{selectedImage.pixelHeight}）
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateImageBlock(selectedImage.id, { deleted: !selectedImage.deleted })
              }
              className="text-[11px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              {selectedImage.deleted ? '取消刪除' : '刪除圖片'}
            </button>
          </div>

          <button
            type="button"
            disabled={selectedImage.deleted}
            onClick={() => replaceImgRef.current?.click()}
            className="w-full rounded-sm border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] py-2 text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <ImagePlus className="h-3.5 w-3.5 text-[#C81432]" />
            {selectedImage.replacementName
              ? `已替換：${selectedImage.replacementName}`
              : '選擇 PNG / JPG 圖片替換'}
          </button>

          {selectedImage.isNew && (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block font-mono text-[10px] text-[#6B7280]">
                  寬度 ({Math.round(selectedImage.w * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.05}
                  max={0.9}
                  step={0.02}
                  value={selectedImage.w}
                  onChange={(e) =>
                    onUpdateImageBlock(selectedImage.id, { w: Number(e.target.value) })
                  }
                  className="w-full accent-[#C81432]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-mono text-[10px] text-[#6B7280]">
                  高度 ({Math.round(selectedImage.h * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.05}
                  max={0.9}
                  step={0.02}
                  value={selectedImage.h}
                  onChange={(e) =>
                    onUpdateImageBlock(selectedImage.id, { h: Number(e.target.value) })
                  }
                  className="w-full accent-[#C81432]"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {!selectedText && !selectedImage && (
        <div className="rounded-sm border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 text-[11.5px] text-[#6B7280]">
          請在左側頁面點擊要編修的文字塊或圖片，或切換上方「插入文字／插入圖片」。
        </div>
      )}

      <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
        <div className="font-mono text-[10.5px] text-[#6B7280]">
          待寫入變更：{modifiedCount} 項
        </div>

        {isExporting && exportProgress && (
          <div className="text-[11px] text-[#A80F28] font-mono">{exportProgress}</div>
        )}

        <button
          type="button"
          disabled={!hasFile || isExporting || modifiedCount === 0}
          onClick={() => onExportEdited(true)}
          className="w-full rounded-sm border border-[#C81432] bg-[#FDF2F4] hover:bg-[#FCE7EB] text-[#A80F28] py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
        >
          <Check className="h-3.5 w-3.5" />
          套用變更回目前文件
        </button>

        <button
          type="button"
          disabled={!hasFile || isExporting || modifiedCount === 0}
          onClick={() => onExportEdited(false)}
          className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
        >
          {isExporting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          匯出編修後 PDF
        </button>
      </div>
    </div>
  );
}
