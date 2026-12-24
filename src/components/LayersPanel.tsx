import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { PdfAnnotation, PdfLayer } from '../lib/pdfAnnotate';
import type { PdfNativeLayer } from '../lib/pdfViewer';

interface LayersPanelProps {
  layers: PdfLayer[];
  activeLayerId: string;
  annotations: PdfAnnotation[];
  selectedAnnotationId: string | null;
  nativeLayers: PdfNativeLayer[];
  isUpdatingNativeLayers: boolean;
  onSelectActiveLayer: (id: string) => void;
  onAddLayer: (name: string) => void;
  onRenameLayer: (id: string, name: string) => void;
  onToggleLayerVisible: (id: string) => void;
  onToggleLayerLocked: (id: string) => void;
  onChangeLayerOpacity: (id: string, opacity: number) => void;
  onMoveLayer: (id: string, direction: 'up' | 'down') => void;
  onDeleteLayer: (id: string) => void;
  onSelectAnnotationItem: (ann: PdfAnnotation) => void;
  onDeleteAnnotationItem: (id: string) => void;
  onToggleNativeLayer: (id: string) => void;
}

const KIND_LABELS: Record<PdfAnnotation['kind'], string> = {
  highlight: '螢光筆',
  text: '文字方塊',
  arrow: '箭頭',
  cloud: '雲朵框',
  stamp: '圖章',
};

export function LayersPanel({
  layers,
  activeLayerId,
  annotations,
  selectedAnnotationId,
  nativeLayers,
  isUpdatingNativeLayers,
  onSelectActiveLayer,
  onAddLayer,
  onRenameLayer,
  onToggleLayerVisible,
  onToggleLayerLocked,
  onChangeLayerOpacity,
  onMoveLayer,
  onDeleteLayer,
  onSelectAnnotationItem,
  onDeleteAnnotationItem,
  onToggleNativeLayer,
}: LayersPanelProps) {
  const [newLayerName, setNewLayerName] = useState('');
  const [expandedLayerIds, setExpandedLayerIds] = useState<Set<string>>(
    () => new Set(['default-layer'])
  );
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingLayerName, setEditingLayerName] = useState('');

  const toggleExpand = (id: string) => {
    setExpandedLayerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAdd = () => {
    const trimmed = newLayerName.trim() || `圖層 ${layers.length + 1}`;
    onAddLayer(trimmed);
    setNewLayerName('');
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Annotation Layers Section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#C81432] font-semibold inline-flex items-center gap-1">
            <Layers className="h-3 w-3" />
            標註圖層 ({layers.length})
          </span>
        </div>

        {/* Add Layer Form */}
        <div className="flex gap-1">
          <input
            type="text"
            value={newLayerName}
            onChange={(e) => setNewLayerName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAdd();
            }}
            placeholder="新增圖層名稱..."
            className="flex-1 min-w-0 rounded-xs bg-white border border-[#CBD5E1] px-2 py-1 text-[11px]"
          />
          <button
            type="button"
            onClick={handleAdd}
            title="新增圖層"
            className="shrink-0 rounded-xs bg-[#C81432] hover:bg-[#A80F28] text-white px-2 py-1 inline-flex items-center gap-0.5 text-[11px] font-medium cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            新增
          </button>
        </div>

        <div className="space-y-1.5">
          {layers.map((layer, idx) => {
            const isActive = layer.id === activeLayerId;
            const isExpanded = expandedLayerIds.has(layer.id);
            const items = annotations.filter(
              (a) => (a.layerId ?? 'default-layer') === layer.id
            );

            return (
              <div
                key={layer.id}
                className={`rounded-sm border transition-colors ${
                  isActive
                    ? 'border-[#C81432] bg-[#FDF2F4]/70'
                    : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <div
                  onClick={() => onSelectActiveLayer(layer.id)}
                  className="p-2 flex items-center gap-1.5 cursor-pointer"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleExpand(layer.id);
                    }}
                    className="p-0.5 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                    title="展開圖層物件"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    {editingLayerId === layer.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingLayerName}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEditingLayerName(e.target.value)}
                        onBlur={() => {
                          if (editingLayerName.trim()) {
                            onRenameLayer(layer.id, editingLayerName.trim());
                          }
                          setEditingLayerId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            if (editingLayerName.trim()) {
                              onRenameLayer(layer.id, editingLayerName.trim());
                            }
                            setEditingLayerId(null);
                          } else if (e.key === 'Escape') {
                            setEditingLayerId(null);
                          }
                        }}
                        className="w-full bg-white border border-[#CBD5E1] rounded-xs px-1.5 py-0.5 text-[11px]"
                      />
                    ) : (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`truncate text-[11.5px] ${
                            isActive
                              ? 'font-semibold text-[#A80F28]'
                              : 'font-medium text-[#1F2937]'
                          }`}
                        >
                          {layer.name}
                        </span>
                        <span className="font-mono text-[9.5px] text-[#6B7280] shrink-0">
                          ({items.length})
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Layer quick controls */}
                  <button
                    type="button"
                    title={layer.visible ? '隱藏圖層' : '顯示圖層'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLayerVisible(layer.id);
                    }}
                    className={`p-1 rounded-xs cursor-pointer ${
                      layer.visible
                        ? 'text-[#374151] hover:bg-[#E5E7EB]'
                        : 'text-[#9CA3AF] bg-[#F1F5F9]'
                    }`}
                  >
                    {layer.visible ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    title={layer.locked ? '解鎖圖層' : '鎖定圖層（防止誤移動）'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLayerLocked(layer.id);
                    }}
                    className={`p-1 rounded-xs cursor-pointer ${
                      layer.locked
                        ? 'text-amber-600 bg-amber-50'
                        : 'text-[#6B7280] hover:bg-[#E5E7EB]'
                    }`}
                  >
                    {layer.locked ? (
                      <Lock className="h-3.5 w-3.5" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {/* Expanded Layer Controls & Object List */}
                {isExpanded && (
                  <div className="px-2 pb-2 pt-1 border-t border-[#E5E7EB]/80 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-[#6B7280]">
                        不透明度 {Math.round(layer.opacity * 100)}%
                      </span>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={layer.opacity}
                        onChange={(e) =>
                          onChangeLayerOpacity(layer.id, Number(e.target.value))
                        }
                        className="w-24 accent-[#C81432]"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLayerId(layer.id);
                            setEditingLayerName(layer.name);
                          }}
                          className="px-1.5 py-0.5 rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#E2E8F0] inline-flex items-center gap-0.5 text-[#374151] cursor-pointer"
                        >
                          <Pencil className="h-2.5 w-2.5" />
                          改名
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveLayer(layer.id, 'up')}
                          className="p-0.5 rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] disabled:opacity-30 cursor-pointer"
                          title="上移圖層"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === layers.length - 1}
                          onClick={() => onMoveLayer(layer.id, 'down')}
                          className="p-0.5 rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] disabled:opacity-30 cursor-pointer"
                          title="下移圖層"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>

                      {layers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteLayer(layer.id)}
                          className="px-1.5 py-0.5 rounded-xs text-rose-600 hover:bg-rose-50 inline-flex items-center gap-0.5 cursor-pointer"
                          title="刪除此圖層"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                          刪除
                        </button>
                      )}
                    </div>

                    {items.length > 0 ? (
                      <div className="space-y-1 max-h-36 overflow-y-auto pt-1">
                        {items.map((ann) => {
                          const isSel = ann.id === selectedAnnotationId;
                          return (
                            <div
                              key={ann.id}
                              onClick={() => onSelectAnnotationItem(ann)}
                              className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-xs border text-[11px] cursor-pointer ${
                                isSel
                                  ? 'border-[#2563EB] bg-blue-50 text-blue-900'
                                  : 'border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#374151]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/15"
                                  style={{ backgroundColor: ann.color }}
                                />
                                <span className="truncate">
                                  {KIND_LABELS[ann.kind]}
                                  {ann.text ? `「${ann.text}」` : ''}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="font-mono text-[9.5px] text-[#6B7280]">
                                  P.{ann.pageIndex + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteAnnotationItem(ann.id);
                                  }}
                                  className="p-0.5 text-[#9CA3AF] hover:text-rose-600 cursor-pointer"
                                  title="刪除此標註"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-[10.5px] text-[#9CA3AF] italic">
                        此圖層尚無標註物件
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Native PDF OCG / CAD Layers Section */}
      <div className="space-y-2 pt-3 border-t border-[#E5E7EB]">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#374151] font-semibold">
            PDF 原生圖層 (CAD/OCG)
          </span>
          {isUpdatingNativeLayers && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C81432]" />
          )}
        </div>

        {nativeLayers.length === 0 ? (
          <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
            此 PDF 未內嵌 CAD / OCG 圖層資訊。您仍可使用上方「標註圖層」分層管理所有標註。
          </p>
        ) : (
          <div className="space-y-1 max-h-56 overflow-y-auto">
            {nativeLayers.map((nl) => (
              <label
                key={nl.id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xs border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] cursor-pointer"
              >
                <span className="truncate text-[11px] text-[#1F2937]">{nl.name}</span>
                <input
                  type="checkbox"
                  checked={nl.visible}
                  onChange={() => onToggleNativeLayer(nl.id)}
                  className="accent-[#C81432]"
                />
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
