import { Check, CheckSquare, Download, Loader2, Plus, RefreshCw, Trash2, Type } from 'lucide-react';
import type { FormFieldKind, PdfFormFieldItem } from '../lib/pdfForms';

const FORM_TOOL_OPTIONS: Array<{
  kind: FormFieldKind;
  label: string;
  icon: typeof Type;
}> = [
  { kind: 'text', label: '新增文字欄', icon: Type },
  { kind: 'checkbox', label: '新增核取方塊', icon: CheckSquare },
  { kind: 'dropdown', label: '新增下拉選單', icon: Plus },
];

interface FormInspectorProps {
  hasFile: boolean;
  isLoading: boolean;
  isExporting: boolean;
  fields: PdfFormFieldItem[];
  createKind: FormFieldKind | null;
  selectedFieldId: string | null;
  flattenOnExport: boolean;
  onSetCreateKind: (kind: FormFieldKind | null) => void;
  onReloadFields: () => void;
  onSelectField: (id: string | null) => void;
  onUpdateFieldMeta: (id: string, patch: Partial<PdfFormFieldItem>) => void;
  onDeleteField: (id: string) => void;
  onSetFlattenOnExport: (val: boolean) => void;
  onExportForm: (applyToDoc: boolean) => void;
}

export function FormInspector({
  hasFile,
  isLoading,
  isExporting,
  fields,
  createKind,
  selectedFieldId,
  flattenOnExport,
  onSetCreateKind,
  onReloadFields,
  onSelectField,
  onUpdateFieldMeta,
  onDeleteField,
  onSetFlattenOnExport,
  onExportForm,
}: FormInspectorProps) {
  const selectedField = fields.find((f) => f.id === selectedFieldId) ?? null;

  return (
    <div className="space-y-4">
      <p className="text-xs text-[#6B7280]">
        可直接填寫 PDF 既有的互動式表單欄位（AcroForm），或點選下方工具並在左側文件點擊新增自訂表單欄位。
      </p>

      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] text-[#6B7280]">
          偵測到 {fields.length} 個欄位
        </span>
        <button
          type="button"
          disabled={!hasFile || isLoading}
          onClick={onReloadFields}
          className="text-[11px] text-[#A80F28] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} />
          重新掃描欄位
        </button>
      </div>

      {/* Create Form Field Buttons */}
      <div className="space-y-1.5">
        <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6B7280]">
          建立新表單欄位（點選後點擊頁面放置）
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {FORM_TOOL_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = createKind === opt.kind;
            return (
              <button
                key={opt.kind}
                type="button"
                disabled={!hasFile}
                onClick={() => onSetCreateKind(active ? null : opt.kind)}
                className={`py-2 px-2.5 rounded-sm border text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-35 ${
                  active
                    ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28] font-semibold'
                    : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#374151] hover:border-[#94A3B8]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {opt.label}
                {active && <span className="ml-auto text-[10px]">點擊頁面放置</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Field Inspector */}
      {selectedField && (
        <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-sm p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#111827]">
              欄位設定（P.{selectedField.pageIndex + 1}）
            </span>
            {selectedField.isNew && (
              <button
                type="button"
                onClick={() => onDeleteField(selectedField.id)}
                className="text-[11px] text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                刪除
              </button>
            )}
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-[10px] text-[#6B7280]">欄位名稱</label>
            <input
              type="text"
              disabled={!selectedField.isNew}
              value={selectedField.name}
              onChange={(e) =>
                onUpdateFieldMeta(selectedField.id, { name: e.target.value })
              }
              className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2 py-1 text-xs disabled:bg-[#F1F5F9]"
            />
          </div>

          {selectedField.kind === 'checkbox' ? (
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(selectedField.value)}
                onChange={(e) =>
                  onUpdateFieldValueHelper(selectedField, e.target.checked, onUpdateFieldMeta)
                }
                className="accent-[#C81432]"
              />
              預設勾選
            </label>
          ) : selectedField.kind === 'dropdown' ? (
            <div className="space-y-1.5">
              <label className="block font-mono text-[10px] text-[#6B7280]">
                選項（以逗號分隔）
              </label>
              <input
                type="text"
                disabled={!selectedField.isNew}
                value={(selectedField.options ?? []).join(', ')}
                onChange={(e) =>
                  onUpdateFieldMeta(selectedField.id, {
                    options: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2 py-1 text-xs disabled:bg-[#F1F5F9]"
              />
            </div>
          ) : (
            <div className="space-y-1">
              <label className="block font-mono text-[10px] text-[#6B7280]">填入內容</label>
              <input
                type="text"
                value={typeof selectedField.value === 'string' ? selectedField.value : ''}
                onChange={(e) =>
                  onUpdateFieldMeta(selectedField.id, { value: e.target.value })
                }
                className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2 py-1 text-xs"
              />
            </div>
          )}

          {selectedField.isNew && (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block font-mono text-[10px] text-[#6B7280]">
                  寬度比例 ({Math.round(selectedField.w * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.04}
                  max={0.6}
                  step={0.02}
                  value={selectedField.w}
                  onChange={(e) =>
                    onUpdateFieldMeta(selectedField.id, { w: Number(e.target.value) })
                  }
                  className="w-full accent-[#C81432]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-mono text-[10px] text-[#6B7280]">
                  高度比例 ({Math.round(selectedField.h * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.02}
                  max={0.15}
                  step={0.005}
                  value={selectedField.h}
                  onChange={(e) =>
                    onUpdateFieldMeta(selectedField.id, { h: Number(e.target.value) })
                  }
                  className="w-full accent-[#C81432]"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Field Quick List */}
      {fields.length > 0 && (
        <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
          {fields.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onSelectField(f.id)}
              className={`w-full text-left px-2.5 py-1.5 rounded-xs border text-xs flex items-center justify-between gap-2 cursor-pointer ${
                f.id === selectedFieldId
                  ? 'border-[#C81432] bg-[#FDF2F4] text-[#A80F28]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#374151]'
              }`}
            >
              <span className="truncate">{f.name}</span>
              <span className="font-mono text-[10px] text-[#6B7280] shrink-0">
                P.{f.pageIndex + 1} · {f.kind}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Export Options */}
      <div className="pt-2 border-t border-[#E2E8F0] space-y-2.5">
        <label className="flex items-center gap-2 text-xs text-[#374151] cursor-pointer">
          <input
            type="checkbox"
            checked={flattenOnExport}
            onChange={(e) => onSetFlattenOnExport(e.target.checked)}
            className="accent-[#C81432]"
          />
          匯出時扁平化鎖定表單（防止後續竄改）
        </label>

        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            disabled={!hasFile || isExporting || fields.length === 0}
            onClick={() => onExportForm(true)}
            className="rounded-sm border border-[#C81432] bg-[#FDF2F4] hover:bg-[#FCE7EB] text-[#A80F28] py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            套用至目前文件
          </button>
          <button
            type="button"
            disabled={!hasFile || isExporting || fields.length === 0}
            onClick={() => onExportForm(false)}
            className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            匯出表單 PDF
          </button>
        </div>
      </div>
    </div>
  );
}

function onUpdateFieldValueHelper(
  field: PdfFormFieldItem,
  val: boolean,
  onUpdate: (id: string, patch: Partial<PdfFormFieldItem>) => void
) {
  onUpdate(field.id, { value: val });
}
