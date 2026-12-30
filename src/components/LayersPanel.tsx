import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Cloud,
  Eye,
  EyeOff,
  Highlighter,
  Layers,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  PenTool,
  Pencil,
  Plus,
  Search,
  Stamp,
  Trash2,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import type { PdfAnnotation, PdfLayer } from '../lib/pdfAnnotate';
import type { PdfNativeLayer } from '../lib/pdfViewer';

interface LayersPanelProps {
  layers: PdfLayer[];
  activeLayerId: string;
  currentPageIndex: number;
  annotations: PdfAnnotation[];
  selectedAnnotationId: string | null;
  nativeLayers: PdfNativeLayer[];
  isUpdatingNativeLayers: boolean;
  onSelectActiveLayer: (id: string) => void;
  onAddLayer: (name: string) => void;
  onRenameLayer: (id: string, name: string) => void;
  onToggleLayerVisible: (id: string) => void;
  onSetAllLayersVisible: (visible: boolean) => void;
  onToggleLayerLocked: (id: string) => void;
  onChangeLayerOpacity: (id: string, opacity: number) => void;
  onMoveLayer: (id: string, direction: 'up' | 'down') => void;
  onDeleteLayer: (id: string) => void;
  onSelectAnnotationItem: (ann: PdfAnnotation) => void;
  onDeleteAnnotationItem: (id: string) => void;
  onToggleNativeLayer: (id: string) => void;
  onSetAllNativeLayersVisible: (visible: boolean) => void;
}

const KIND_LABELS: Record<PdfAnnotation['kind'], string> = {
  highlight: '螢光筆',
  text: '文字方塊',
  arrow: '箭頭',
  cloud: '雲朵框',
  stamp: '圖章',
  pen: '自由畫筆',
  note: '便利貼',
  link: '超連結',
};

function AnnotationKindIcon({ kind }: { kind: PdfAnnotation['kind'] }) {
  switch (kind) {
    case 'highlight':
      return <Highlighter className="h-3 w-3 shrink-0 text-[#6B7280]" />;
    case 'text':
      return <Type className="h-3 w-3 shrink-0 text-[#6B7280]" />;
    case 'arrow':
      return <ArrowUpRight className="h-3 w-3 shrink-0 text-[#6B7280]" />;
    case 'cloud':
      return <Cloud className="h-3 w-3 shrink-0 text-[#6B7280]" />;
    case 'stamp':
      return <Stamp className="h-3 w-3 shrink-0 text-[#6B7280]" />;
    case 'pen':
      return <PenTool className="h-3 w-3 shrink-0 text-[#6B7280]" />;
    case 'note':
      return <MessageSquare className="h-3 w-3 shrink-0 text-amber-600" />;
    case 'link':
      return <Link2 className="h-3 w-3 shrink-0 text-blue-600" />;
  }
}

export function LayersPanel({
  layers,
  activeLayerId,
  currentPageIndex,
  annotations,
  selectedAnnotationId,
  nativeLayers,
  isUpdatingNativeLayers,
  onSelectActiveLayer,
  onAddLayer,
  onRenameLayer,
  onToggleLayerVisible,
  onSetAllLayersVisible,
  onToggleLayerLocked,
  onChangeLayerOpacity,
  onMoveLayer,
  onDeleteLayer,
  onSelectAnnotationItem,
  onDeleteAnnotationItem,
  onToggleNativeLayer,
  onSetAllNativeLayersVisible,
}: LayersPanelProps) {
  const [newLayerName, setNewLayerName] = useState('');
  const [expandedLayerIds, setExpandedLayerIds] = useState<Set<string>>(
    () => new Set(['default-layer'])
  );
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingLayerName, setEditingLayerName] = useState('');
  const [objectScope, setObjectScope] = useState<'page' | 'all'>('all');
  const [nativeQuery, setNativeQuery] = useState('');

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

  const filteredNativeLayers = nativeQuery.trim()
    ? nativeLayers.filter((nl) =>
        nl.name.toLowerCase().includes(nativeQuery.trim().toLowerCase())
      )
    : nativeLayers;

  return (
    <div className="space-y-4 text-xs">
      {/* Annotation Layers Section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#C81432] font-semibold inline-flex items-center gap-1">
            <Layers className="h-3 w-3" />
            標註圖層 ({layers.length})
          </span>
          <div className="flex items-center gap-1.5 text-[10px] text-[#6B7280]">
            <button
              type="button"
              onClick={() => onSetAllLayersVisible(true)}
              className="hover:text-[#A80F28] cursor-pointer"
            >
              全顯
            </button>
            <span className="text-[#CBD5E1]">|</span>
            <button
              type="button"
              onClick={() => onSetAllLayersVisible(false)}
              className="hover:text-[#A80F28] cursor-pointer"
            >
              全隱
            </button>
          </div>
        </div>

        {/* Add Layer Form */}
        <div className="flex gap-1.5">
          <input
            type="text"
            value={newLayerName}
            onChange={(e) => setNewLayerName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAdd();
            }}
            placeholder="輸入新圖層名稱..."
            className="flex-1 min-w-0 rounded-xs bg-white border border-[#CBD5E1] px-2.5 py-1 text-[11px] focus:outline-none focus:border-[#C81432]"
          />
          <button
            type="button"
            onClick={handleAdd}
            title="新增圖層"
            className="shrink-0 rounded-xs bg-[#C81432] hover:bg-[#A80F28] text-white px-2.5 py-1 inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            新增
          </button>
        </div>

        {/* Scope filter when annotations exist */}
        {annotations.length > 0 && (
          <div className="flex items-center justify-between text-[10.5px] text-[#6B7280]">
            <span>物件顯示範圍：</span>
            <div className="inline-flex rounded-xs border border-[#CBD5E1] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setObjectScope('all')}
                className={`px-2 py-0.5 rounded-xs text-[10px] cursor-pointer ${
                  objectScope === 'all'
                    ? 'bg-[#FDF2F4] text-[#A80F28] font-semibold'
                    : 'text-[#6B7280]'
                }`}
              >
                全部 ({annotations.length})
              </button>
              <button
                type="button"
                onClick={() => setObjectScope('page')}
                className={`px-2 py-0.5 rounded-xs text-[10px] cursor-pointer ${
                  objectScope === 'page'
                    ? 'bg-[#FDF2F4] text-[#A80F28] font-semibold'
                    : 'text-[#6B7280]'
                }`}
              >
                僅第 {currentPageIndex + 1} 頁
              </button>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          {layers.map((layer, idx) => {
            const isActive = layer.id === activeLayerId;
            const isExpanded = expandedLayerIds.has(layer.id);
            const allItems = annotations.filter(
              (a) => (a.layerId ?? 'default-layer') === layer.id
            );
            const items =
              objectScope === 'page'
                ? allItems.filter((a) => a.pageIndex === currentPageIndex)
                : allItems;

            return (
              <div
                key={layer.id}
                className={`rounded-sm border transition-colors ${
                  isActive
                    ? 'border-[#C81432] bg-[#FDF2F4]/70 shadow-2xs'
                    : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                }`}
              >
                <div
                  onClick={() => onSelectActiveLayer(layer.id)}
                  className="px-2 py-1.5 flex items-center gap-1.5 cursor-pointer"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleExpand(layer.id);
                    }}
                    className="p-0.5 text-[#6B7280] hover:text-[#111827] cursor-pointer shrink-0"
                    title="展開圖層設定與物件"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <span
                    title={isActive ? '目前繪製圖層' : '點擊設為繪製圖層'}
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      isActive ? 'bg-[#C81432]' : 'bg-[#CBD5E1]'
                    }`}
                  />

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
                          className={`truncate text-xs ${
                            isActive
                              ? 'font-semibold text-[#A80F28]'
                              : 'font-medium text-[#1F2937]'
                          }`}
                        >
                          {layer.name}
                        </span>
                        <span className="font-mono text-[10px] px-1.5 py-0 rounded-full bg-[#F1F5F9] text-[#6B7280] shrink-0">
                          {allItems.length}
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    title={layer.visible ? '隱藏圖層' : '顯示圖層'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLayerVisible(layer.id);
                    }}
                    className={`p-1 rounded-xs cursor-pointer shrink-0 ${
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
                    className={`p-1 rounded-xs cursor-pointer shrink-0 ${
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
                  <div className="px-2.5 pb-2.5 pt-2 border-t border-[#E5E7EB]/80 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-[#6B7280] shrink-0">
                        透明度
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
                        className="flex-1 min-w-0 accent-[#C81432]"
                      />
                      <span className="font-mono text-[10px] text-[#A80F28] w-8 text-right shrink-0">
                        {Math.round(layer.opacity * 100)}%
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10.5px]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLayerId(layer.id);
                            setEditingLayerName(layer.name);
                          }}
                          className="px-2 py-0.5 rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#E2E8F0] inline-flex items-center gap-1 text-[#374151] cursor-pointer"
                        >
                          <Pencil className="h-2.5 w-2.5" />
                          改名
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveLayer(layer.id, 'up')}
                          className="p-1 rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] disabled:opacity-30 cursor-pointer"
                          title="上移圖層"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === layers.length - 1}
                          onClick={() => onMoveLayer(layer.id, 'down')}
                          className="p-1 rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] disabled:opacity-30 cursor-pointer"
                          title="下移圖層"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>

                      {layers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteLayer(layer.id)}
                          className="px-2 py-0.5 rounded-xs text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                          title="刪除此圖層"
                        >
                          <Trash2 className="h-3 w-3" />
                          刪除
                        </button>
                      )}
                    </div>

                    {items.length > 0 ? (
                      <div className="space-y-1 max-h-40 overflow-y-auto pt-1">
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
                                <AnnotationKindIcon kind={ann.kind} />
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
                        {objectScope === 'page' && allItems.length > 0
                          ? `本頁無物件（其他頁有 ${allItems.length} 個）`
                          : '此圖層尚無標註物件'}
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
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#374151] font-semibold">
            PDF 原生圖層 ({nativeLayers.length})
          </span>
          <div className="flex items-center gap-1.5">
            {isUpdatingNativeLayers && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C81432]" />
            )}
            {nativeLayers.length > 0 && (
              <div className="flex items-center gap-1 text-[10px] text-[#6B7280]">
                <button
                  type="button"
                  onClick={() => onSetAllNativeLayersVisible(true)}
                  className="hover:text-[#A80F28] cursor-pointer"
                >
                  全開
                </button>
                <span className="text-[#CBD5E1]">|</span>
                <button
                  type="button"
                  onClick={() => onSetAllNativeLayersVisible(false)}
                  className="hover:text-[#A80F28] cursor-pointer"
                >
                  全關
                </button>
              </div>
            )}
          </div>
        </div>

        {nativeLayers.length === 0 ? (
          <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
            此 PDF 未內嵌 CAD / OCG 圖層資訊；若為 AutoCAD 匯出且含圖層的圖面，將在此自動列出開關。
          </p>
        ) : (
          <>
            {nativeLayers.length > 5 && (
              <div className="relative flex items-center">
                <Search className="h-3 w-3 text-[#9CA3AF] absolute left-2 pointer-events-none" />
                <input
                  type="text"
                  value={nativeQuery}
                  onChange={(e) => setNativeQuery(e.target.value)}
                  placeholder="搜尋 CAD 圖層..."
                  className="w-full rounded-xs bg-white border border-[#CBD5E1] pl-6 pr-5 py-1 text-[11px]"
                />
                {nativeQuery && (
                  <button
                    type="button"
                    onClick={() => setNativeQuery('')}
                    className="absolute right-1.5 text-[#9CA3AF] hover:text-[#374151] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
            <div className="space-y-1 max-h-60 overflow-y-auto">
              {filteredNativeLayers.map((nl) => (
                <button
                  key={nl.id}
                  type="button"
                  onClick={() => onToggleNativeLayer(nl.id)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xs border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-left cursor-pointer"
                >
                  <span
                    className={`truncate text-[11px] ${
                      nl.visible ? 'text-[#1F2937] font-medium' : 'text-[#9CA3AF] line-through'
                    }`}
                  >
                    {nl.name}
                  </span>
                  <span
                    className={`p-1 rounded-xs shrink-0 ${
                      nl.visible ? 'text-[#C81432] bg-[#FDF2F4]' : 'text-[#9CA3AF] bg-[#F1F5F9]'
                    }`}
                  >
                    {nl.visible ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
