import { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Search,
  X,
} from 'lucide-react';
import type { PdfOutlineItem } from '../lib/pdfViewer';

interface BookmarksPanelProps {
  outline: PdfOutlineItem[];
  activePageIndex: number;
  onJumpToPage: (pageIndex: number) => void;
}

export function BookmarksPanel({
  outline,
  activePageIndex,
  onJumpToPage,
}: BookmarksPanelProps) {
  const [query, setQuery] = useState('');
  const [collapsedIndices, setCollapsedIndices] = useState<Set<number>>(() => new Set());

  const hasChildrenMap = useMemo(() => {
    const map = new Map<number, boolean>();
    for (let i = 0; i < outline.length; i++) {
      const next = outline[i + 1];
      map.set(i, Boolean(next && next.level > outline[i].level));
    }
    return map;
  }, [outline]);

  const hasAnyHierarchy = useMemo(
    () => outline.some((item) => item.level > 0),
    [outline]
  );

  // Determine the current reading chapter based on activePageIndex
  const activeChapterIdx = useMemo(() => {
    let best = -1;
    for (let i = 0; i < outline.length; i++) {
      if (outline[i].pageIndex <= activePageIndex) {
        best = i;
      }
    }
    return best;
  }, [outline, activePageIndex]);

  const trimmedQuery = query.trim().toLowerCase();

  const visibleEntries = useMemo(() => {
    if (trimmedQuery) {
      return outline
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => item.title.toLowerCase().includes(trimmedQuery));
    }

    const result: Array<{ item: PdfOutlineItem; idx: number }> = [];
    let skipBelowLevel: number | null = null;

    for (let i = 0; i < outline.length; i++) {
      const item = outline[i];
      if (skipBelowLevel !== null) {
        if (item.level > skipBelowLevel) {
          continue;
        }
        skipBelowLevel = null;
      }
      result.push({ item, idx: i });
      if (collapsedIndices.has(i) && hasChildrenMap.get(i)) {
        skipBelowLevel = item.level;
      }
    }
    return result;
  }, [outline, trimmedQuery, collapsedIndices, hasChildrenMap]);

  const toggleCollapse = (idx: number) => {
    setCollapsedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const collapseAll = () => {
    const parents = new Set<number>();
    hasChildrenMap.forEach((hasKids, idx) => {
      if (hasKids) parents.add(idx);
    });
    setCollapsedIndices(parents);
  };

  if (outline.length === 0) {
    return (
      <div className="py-10 px-3 text-center space-y-2">
        <div className="mx-auto h-9 w-9 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#9CA3AF]">
          <BookOpen className="h-4 w-4" />
        </div>
        <p className="text-xs font-medium text-[#6B7280]">此文件無內建書籤目錄</p>
        <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
          可使用上方搜尋（Ctrl+F）快速查找內文關鍵字。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5 text-xs">
      {/* Search & Expand/Collapse bar */}
      <div className="space-y-1.5">
        <div className="relative flex items-center">
          <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="篩選書籤章節..."
            className="w-full rounded-xs bg-white border border-[#CBD5E1] pl-7 pr-6 py-1 text-[11px] text-[#111827] focus:outline-none focus:border-[#C81432]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-1.5 text-[#9CA3AF] hover:text-[#374151] cursor-pointer"
              aria-label="清除搜尋"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {hasAnyHierarchy && !trimmedQuery && (
          <div className="flex items-center justify-between text-[10.5px] text-[#6B7280]">
            <span>共 {outline.length} 個章節</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCollapsedIndices(new Set())}
                className="hover:text-[#A80F28] cursor-pointer"
              >
                全部展開
              </button>
              <span className="text-[#CBD5E1]">|</span>
              <button
                type="button"
                onClick={collapseAll}
                className="hover:text-[#A80F28] cursor-pointer"
              >
                全部收合
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tree List */}
      {visibleEntries.length === 0 ? (
        <p className="text-center text-[11px] text-[#9CA3AF] py-6">
          找不到符合「{query}」的書籤
        </p>
      ) : (
        <div className="space-y-0.5">
          {visibleEntries.map(({ item, idx }) => {
            const hasChildren = hasChildrenMap.get(idx) ?? false;
            const isCollapsed = collapsedIndices.has(idx);
            const isCurrent = idx === activeChapterIdx;

            return (
              <div
                key={idx}
                style={{ paddingLeft: `${trimmedQuery ? 4 : item.level * 12}px` }}
                className="relative"
              >
                {!trimmedQuery && item.level > 0 && (
                  <span
                    style={{ left: `${item.level * 12 - 5}px` }}
                    className="absolute top-0 bottom-0 w-px bg-[#E2E8F0]"
                  />
                )}
                <div
                  onClick={() => onJumpToPage(item.pageIndex)}
                  className={`group flex items-center gap-1 py-1.5 px-1.5 rounded-xs cursor-pointer transition-colors ${
                    isCurrent
                      ? 'bg-[#FDF2F4] text-[#A80F28] font-semibold border-l-2 border-[#C81432]'
                      : 'text-[#374151] hover:bg-[#E5E7EB]/70 hover:text-[#111827]'
                  }`}
                >
                  {!trimmedQuery && hasChildren ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCollapse(idx);
                      }}
                      className="p-0.5 text-[#6B7280] hover:text-[#111827] shrink-0 cursor-pointer"
                      aria-label={isCollapsed ? '展開子章節' : '收合子章節'}
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  ) : (
                    <span className="w-4 shrink-0 inline-flex justify-center">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isCurrent ? 'bg-[#C81432]' : 'bg-[#CBD5E1]'
                        }`}
                      />
                    </span>
                  )}

                  <span
                    title={item.title}
                    className="flex-1 min-w-0 truncate text-[11.5px] leading-snug"
                  >
                    {item.title}
                  </span>

                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded-xs shrink-0 ${
                      isCurrent
                        ? 'bg-white text-[#A80F28] border border-[#FBCFE8]'
                        : 'text-[#6B7280] group-hover:bg-white/80'
                    }`}
                  >
                    P.{item.pageIndex + 1}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
