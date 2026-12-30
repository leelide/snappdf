import { useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import type { FormFieldKind, PdfFormFieldItem } from '../lib/pdfForms';

interface FormPageOverlayProps {
  pageIndex: number;
  fields: PdfFormFieldItem[];
  createKind: FormFieldKind | null;
  selectedFieldId: string | null;
  onSelectField: (id: string | null) => void;
  onUpdateFieldValue: (id: string, value: string | boolean) => void;
  onCreateFieldAt: (pageIndex: number, nx: number, ny: number, kind: FormFieldKind) => void;
}

export function FormPageOverlay({
  pageIndex,
  fields,
  createKind,
  selectedFieldId,
  onSelectField,
  onUpdateFieldValue,
  onCreateFieldAt,
}: FormPageOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageFields = fields.filter((f) => f.pageIndex === pageIndex);

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!createKind) {
      onSelectField(null);
      return;
    }
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const nx = Math.max(0.02, Math.min(0.85, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.02, Math.min(0.92, (e.clientY - rect.top) / rect.height));
    onCreateFieldAt(pageIndex, nx, ny, createKind);
  };

  return (
    <div
      ref={containerRef}
      onClick={handleContainerClick}
      className={`absolute inset-0 z-20 ${createKind ? 'cursor-crosshair' : ''}`}
    >
      {pageFields.map((field) => {
        const isSelected = field.id === selectedFieldId;
        const style: React.CSSProperties = {
          left: `${field.x * 100}%`,
          top: `${field.y * 100}%`,
          width: `${field.w * 100}%`,
          height: `${field.h * 100}%`,
        };

        return (
          <div
            key={field.id}
            style={style}
            onClick={(e) => {
              e.stopPropagation();
              onSelectField(field.id);
            }}
            className={`absolute flex items-center transition-all ${
              isSelected
                ? 'ring-2 ring-[#C81432] z-30'
                : 'ring-1 ring-blue-500/75 hover:ring-blue-600'
            } bg-[#EFF6FF] rounded-[2px]`}
          >
            {field.kind === 'checkbox' ? (
              <label className="w-full h-full flex items-center justify-center cursor-pointer">
                <input
                  type="checkbox"
                  disabled={field.readOnly}
                  checked={Boolean(field.value)}
                  onChange={(e) => onUpdateFieldValue(field.id, e.target.checked)}
                  className="w-4 h-4 accent-[#C81432] cursor-pointer"
                />
              </label>
            ) : field.kind === 'dropdown' ? (
              <div className="relative w-full h-full flex items-center">
                <select
                  disabled={field.readOnly}
                  value={typeof field.value === 'string' ? field.value : ''}
                  onChange={(e) => onUpdateFieldValue(field.id, e.target.value)}
                  className="w-full h-full bg-transparent text-[11px] text-[#111827] px-1 outline-none appearance-none cursor-pointer"
                >
                  <option value="">（選擇）</option>
                  {(field.options ?? []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <ChevronDown className="h-3 w-3 text-[#6B7280] absolute right-1 pointer-events-none" />
              </div>
            ) : (
              <input
                type="text"
                disabled={field.readOnly}
                value={typeof field.value === 'string' ? field.value : ''}
                placeholder={field.name}
                onChange={(e) => onUpdateFieldValue(field.id, e.target.value)}
                className="w-full h-full bg-transparent text-[11px] text-[#111827] px-1.5 outline-none"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
