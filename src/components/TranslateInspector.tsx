import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Gauge,
  Languages,
  Loader2,
  Play,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  isChromeTranslatorSupported,
  isValidEmail,
  SOURCE_LANGUAGES,
  TARGET_LANGUAGES,
  type QuotaStatus,
  type TranslationProvider,
  type TranslationSettings,
} from '../lib/pdfTranslate';

export interface SelectionTranslationState {
  sourceText: string;
  translatedText: string;
  loading: boolean;
  error: string | null;
}

interface TranslateInspectorProps {
  hasActiveFile: boolean;
  currentPageNumber: number;
  numPages: number;
  paragraphs: string[];
  untranslatedPageChars: number;
  untranslatedDocChars: number;
  usingOcrFallback: boolean;
  sourceLang: string;
  targetLang: string;
  autoTranslateSelection: boolean;
  settings: TranslationSettings;
  quotaStatus: QuotaStatus;
  onSourceLangChange: (lang: string) => void;
  onTargetLangChange: (lang: string) => void;
  onToggleAutoTranslate: (enabled: boolean) => void;
  onUpdateSettings: (next: TranslationSettings) => void;
  getParagraphTranslation: (pageNumber: number, idx: number) => string | undefined;
  translatingKey: string | null;
  batchProgress: {
    active: boolean;
    scope: 'page' | 'document';
    done: number;
    total: number;
    currentPageNum: number;
  } | null;
  apiError: string | null;
  selectionState: SelectionTranslationState | null;
  onClearSelection: () => void;
  onTranslateParagraph: (pageNumber: number, idx: number, text: string) => void;
  onTranslatePage: () => void;
  onTranslateDocument: () => void;
  onStopTranslation: () => void;
  onDismissError: () => void;
  onClearCache: () => void;
  onCopyCurrentPage: () => Promise<boolean>;
  onCopyCurrentPageSource: () => Promise<boolean>;
  onExportMarkdown: () => void;
  onExportDocx: (includeSource: boolean) => void;
}

export function TranslateInspector({
  hasActiveFile,
  currentPageNumber,
  numPages,
  paragraphs,
  untranslatedPageChars,
  untranslatedDocChars,
  usingOcrFallback,
  sourceLang,
  targetLang,
  autoTranslateSelection,
  settings,
  quotaStatus,
  onSourceLangChange,
  onTargetLangChange,
  onToggleAutoTranslate,
  onUpdateSettings,
  getParagraphTranslation,
  translatingKey,
  batchProgress,
  apiError,
  selectionState,
  onClearSelection,
  onTranslateParagraph,
  onTranslatePage,
  onTranslateDocument,
  onStopTranslation,
  onDismissError,
  onClearCache,
  onCopyCurrentPage,
  onCopyCurrentPageSource,
  onExportMarkdown,
  onExportDocx,
}: TranslateInspectorProps) {
  const [viewMode, setViewMode] = useState<'bilingual' | 'translation'>('bilingual');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const chromeSupported = isChromeTranslatorSupported();
  const isMyMemory = settings.provider === 'mymemory';
  const isLowOrExhausted =
    isMyMemory && (quotaStatus.exhausted || quotaStatus.remainingChars < 500);
  const settingsExpanded = showSettings || isLowOrExhausted;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1400);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCopyPage = async () => {
    const ok = await onCopyCurrentPage();
    if (ok) {
      setCopiedId('page-all');
      setTimeout(() => {
        setCopiedId((prev) => (prev === 'page-all' ? null : prev));
      }, 1400);
    }
  };

  const handleCopyPageSource = async () => {
    const ok = await onCopyCurrentPageSource();
    if (ok) {
      setCopiedId('page-src');
      setTimeout(() => {
        setCopiedId((prev) => (prev === 'page-src' ? null : prev));
      }, 1400);
    }
  };

  const isBusy = Boolean(batchProgress?.active);
  const translatedCountOnPage = paragraphs.reduce(
    (acc, _, idx) => acc + (getParagraphTranslation(currentPageNumber, idx) ? 1 : 0),
    0
  );

  const usedPercent = Math.min(
    100,
    Math.round((quotaStatus.usedChars / Math.max(1, quotaStatus.dailyLimit)) * 100)
  );

  return (
    <div className="space-y-3.5">
      <p className="text-xs text-[#6B7280] leading-relaxed">
        在左側 PDF 頁面反白選取段落即可即時翻譯，或一鍵進行逐頁／整份雙語對照與匯出。
      </p>

      {/* Remaining Quota Meter Card */}
      <div
        className={`rounded-sm border p-2.5 space-y-1.5 ${
          isMyMemory && quotaStatus.exhausted
            ? 'bg-rose-50 border-rose-300'
            : isLowOrExhausted
              ? 'bg-amber-50 border-amber-300'
              : 'bg-[#F8FAFC] border-[#E2E8F0]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1F2937]">
            <Gauge className="h-3.5 w-3.5 text-[#C81432]" />
            {isMyMemory
              ? '今日剩餘可翻譯字數'
              : settings.provider === 'chrome-ai'
                ? 'Chrome 離線翻譯（無上限）'
                : '自訂 AI 端點（無字數上限）'}
          </span>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-[#A80F28] hover:underline cursor-pointer"
          >
            <Settings2 className="h-3 w-3" />
            額度／備援設定
            {settingsExpanded ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>

        {isMyMemory ? (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <span
                className={`font-mono text-sm font-bold ${
                  quotaStatus.exhausted
                    ? 'text-rose-700'
                    : quotaStatus.remainingChars < 500
                      ? 'text-amber-700'
                      : 'text-[#111827]'
                }`}
              >
                {quotaStatus.exhausted
                  ? '0 字元（今日額度已滿）'
                  : `約 ${quotaStatus.remainingChars.toLocaleString()} 字`}
              </span>
              <span className="font-mono text-[10px] text-[#6B7280]">
                已用 {quotaStatus.usedChars.toLocaleString()} /{' '}
                {quotaStatus.dailyLimit.toLocaleString()} 字
                {quotaStatus.hasEmailBoost ? '（已啟用 Email 5萬字）' : '（匿名 5千字）'}
              </span>
            </div>
            <div className="h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  quotaStatus.exhausted
                    ? 'bg-rose-600'
                    : usedPercent >= 85
                      ? 'bg-amber-500'
                      : 'bg-[#C81432]'
                }`}
                style={{ width: `${quotaStatus.exhausted ? 100 : usedPercent}%` }}
              />
            </div>
          </>
        ) : (
          <div className="text-[11px] text-[#4B5563]">
            目前使用「
            {settings.provider === 'chrome-ai'
              ? 'Chrome 內建本機模型'
              : settings.apiModel || 'OpenAI 相容端點'}
            」，不受 MyMemory 每日 5,000 字元限制。
          </div>
        )}

        {hasActiveFile && (
          <div className="flex items-center justify-between text-[10px] text-[#6B7280] pt-0.5">
            <span>
              本頁未譯約 <strong className="text-[#111827]">{untranslatedPageChars.toLocaleString()}</strong> 字 · 全份未譯約{' '}
              <strong className="text-[#111827]">{untranslatedDocChars.toLocaleString()}</strong> 字
            </span>
            <span>同段重譯走快取不扣額度</span>
          </div>
        )}
      </div>

      {/* Expandable Quota Boost & Out-of-Quota Solutions Panel */}
      {settingsExpanded && (
        <div className="bg-white border border-[#CBD5E1] rounded-sm p-3 space-y-3 text-xs shadow-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[#A80F28]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>沒額度了或字數不夠怎麼辦？</span>
          </div>

          {/* Provider selector */}
          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] text-[#6B7280]">
              選擇翻譯引擎
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  {
                    id: 'mymemory',
                    title: '1. MyMemory 免費端點（預設）',
                    desc: '匿名每日 5,000 字；下方填入任一 Email 立即免費升至每日 50,000 字',
                  },
                  {
                    id: 'chrome-ai',
                    title: `2. Chrome 內建離線翻譯 ${chromeSupported ? '（本機支援）' : '（目前瀏覽器未啟用）'}`,
                    desc: 'Chrome 138+ 本機端離線翻譯，免金鑰、不上傳、無每日字數限制',
                  },
                  {
                    id: 'openai-compat',
                    title: '3. 自訂 API / 本機 Ollama（無字數上限）',
                    desc: '適合翻譯整本長 PDF，支援 OpenAI / Gemini OpenAI端點 / 本機 Ollama',
                  },
                ] as Array<{ id: TranslationProvider; title: string; desc: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={opt.id === 'chrome-ai' && !chromeSupported}
                  onClick={() => onUpdateSettings({ ...settings, provider: opt.id })}
                  className={`text-left rounded-xs border p-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    settings.provider === opt.id
                      ? 'border-[#C81432] bg-[#FDF2F4]'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#94A3B8]'
                  }`}
                >
                  <div className="font-semibold text-[11px] text-[#111827]">
                    {opt.title}
                  </div>
                  <div className="text-[10.5px] text-[#6B7280] mt-0.5 leading-snug">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Option 1 detail: Email boost for MyMemory */}
          {settings.provider === 'mymemory' && (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xs p-2.5 space-y-1.5">
              <label className="block text-[11px] font-medium text-[#1F2937]">
                免費擴充至每日 50,000 字（填入聯絡 Email，僅存於本機）：
              </label>
              <input
                type="email"
                value={settings.myMemoryEmail}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, myMemoryEmail: e.target.value })
                }
                placeholder="name@example.com"
                className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#111827]"
              />
              <div className="text-[10px] text-[#6B7280]">
                {settings.myMemoryEmail.trim()
                  ? isValidEmail(settings.myMemoryEmail)
                    ? '✓ 格式正確，已套用 MyMemory 每日 50,000 字元額度！'
                    : '請輸入有效 Email 格式（如 name@gmail.com）以啟用 50,000 字額度。'
                  : '免註冊帳號密碼，MyMemory 官方僅作為開發者聯絡識別 (`de` 參數)。'}
              </div>
            </div>
          )}

          {/* Option 3 detail: Custom API / Ollama */}
          {settings.provider === 'openai-compat' && (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xs p-2.5 space-y-2">
              <div>
                <label className="block font-mono text-[10px] text-[#6B7280] mb-1">
                  API Base URL（Ollama 填 http://localhost:11434/v1）
                </label>
                <input
                  type="text"
                  value={settings.apiBaseUrl}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, apiBaseUrl: e.target.value })
                  }
                  placeholder="https://api.openai.com/v1"
                  className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2 py-1 text-xs font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block font-mono text-[10px] text-[#6B7280] mb-1">
                    Model 名稱
                  </label>
                  <input
                    type="text"
                    value={settings.apiModel}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, apiModel: e.target.value })
                    }
                    placeholder="gpt-4o-mini / qwen2.5"
                    className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#6B7280] mb-1">
                    API Key（Ollama 可留空）
                  </label>
                  <input
                    type="password"
                    value={settings.apiKey}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, apiKey: e.target.value })
                    }
                    placeholder="sk-..."
                    className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2 py-1 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Fallback action: copy source text for external translator */}
          {hasActiveFile && paragraphs.length > 0 && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E5E7EB]">
              <span className="text-[10.5px] text-[#6B7280]">
                或直接複製本頁原文貼至外部翻譯網站：
              </span>
              <button
                type="button"
                onClick={() => void handleCopyPageSource()}
                className="shrink-0 inline-flex items-center gap-1 rounded-xs border border-[#CBD5E1] bg-[#F1F5F9] hover:bg-[#E2E8F0] px-2 py-1 text-[11px] text-[#1F2937] cursor-pointer"
              >
                {copiedId === 'page-src' ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                複製本頁原文
              </button>
            </div>
          )}
        </div>
      )}

      {/* Language Selector Card */}
      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-2.5 space-y-2">
        <div className="flex items-center gap-1.5">
          <select
            aria-label="來源語言"
            value={sourceLang}
            onChange={(e) => onSourceLangChange(e.target.value)}
            className="flex-1 min-w-0 rounded-xs bg-white border border-[#CBD5E1] px-2 py-1.5 text-xs text-[#111827]"
          >
            {SOURCE_LANGUAGES.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
          <ArrowRight className="h-3.5 w-3.5 text-[#6B7280] shrink-0" />
          <select
            aria-label="目標語言"
            value={targetLang}
            onChange={(e) => onTargetLangChange(e.target.value)}
            className="flex-1 min-w-0 rounded-xs bg-white border border-[#CBD5E1] px-2 py-1.5 text-xs text-[#111827]"
          >
            {TARGET_LANGUAGES.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between pt-1">
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#374151] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoTranslateSelection}
              onChange={(e) => onToggleAutoTranslate(e.target.checked)}
              className="accent-[#C81432]"
            />
            反白選取後自動翻譯
          </label>
          <button
            type="button"
            onClick={onClearCache}
            className="inline-flex items-center gap-1 text-[11px] text-[#6B7280] hover:text-[#C81432] cursor-pointer"
            title="清除本機翻譯快取"
          >
            <Trash2 className="h-3 w-3" />
            清除快取
          </button>
        </div>
      </div>

      {/* Primary Actions */}
      {!isBusy ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!hasActiveFile || paragraphs.length === 0}
            onClick={onTranslatePage}
            className="brass-btn rounded-sm py-2 px-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
          >
            <Languages className="h-3.5 w-3.5" />
            翻譯第 {currentPageNumber} 頁
          </button>
          <button
            type="button"
            disabled={!hasActiveFile || numPages === 0}
            onClick={onTranslateDocument}
            className="rounded-sm border border-[#C81432] bg-[#FDF2F4] hover:bg-[#FCE7EB] py-2 px-2.5 text-xs font-semibold text-[#A80F28] inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            翻譯整份 ({numPages} 頁)
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onStopTranslation}
          className="w-full rounded-sm border border-rose-300 bg-rose-50 hover:bg-rose-100 py-2 text-xs font-semibold text-rose-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Square className="h-3.5 w-3.5" />
          停止翻譯
        </button>
      )}

      {/* Batch Progress */}
      {batchProgress?.active && (
        <div className="bg-[#FDF2F4] border border-[#FBCFE8] rounded-sm p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#A80F28]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {batchProgress.scope === 'document'
                ? `正在翻譯第 ${batchProgress.currentPageNum} / ${numPages} 頁`
                : `正在翻譯第 ${currentPageNumber} 頁`}
            </span>
            <span className="font-mono font-semibold">
              {batchProgress.done} / {batchProgress.total}
            </span>
          </div>
          <div className="h-1.5 bg-rose-200/70 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#C81432] transition-all duration-200"
              style={{
                width: `${
                  batchProgress.total > 0
                    ? Math.round((batchProgress.done / batchProgress.total) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      )}

      {/* API Error Banner */}
      {apiError && (
        <div className="flex items-start justify-between gap-2 bg-rose-50 border border-rose-300 rounded-sm p-2.5 text-xs text-rose-700">
          <span>{apiError}</span>
          <button
            type="button"
            onClick={onDismissError}
            className="text-rose-500 hover:text-rose-800 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Selection Instant Translation Card */}
      {selectionState && (
        <div className="bg-white border-2 border-[#C81432]/40 rounded-sm p-3 space-y-2 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A80F28]">
              <Sparkles className="h-3.5 w-3.5" />
              選取文字即時翻譯
            </span>
            <div className="flex items-center gap-1">
              {selectionState.translatedText && (
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy('selection', selectionState.translatedText)
                  }
                  className="inline-flex items-center gap-1 rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#374151] cursor-pointer"
                >
                  {copiedId === 'selection' ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  複製
                </button>
              )}
              <button
                type="button"
                onClick={onClearSelection}
                className="p-0.5 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                aria-label="關閉選取翻譯"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xs p-2 text-[11px] text-[#4B5563] max-h-24 overflow-y-auto whitespace-pre-wrap select-text">
            {selectionState.sourceText}
          </div>

          {selectionState.loading ? (
            <div className="bg-[#FDF2F4] rounded-xs p-2.5 text-xs text-[#A80F28] flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              正在翻譯中...
            </div>
          ) : selectionState.error ? (
            <div className="bg-rose-50 border border-rose-200 rounded-xs p-2 text-xs text-rose-700">
              {selectionState.error}
            </div>
          ) : (
            <div className="bg-[#FDF2F4] rounded-xs p-2.5 text-xs text-[#111827] leading-relaxed whitespace-pre-wrap select-text">
              {selectionState.translatedText}
            </div>
          )}
        </div>
      )}

      {/* View Mode & Export Bar */}
      {hasActiveFile && (
        <div className="space-y-2 pt-1 border-t border-[#E5E7EB]">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xs border border-[#CBD5E1] bg-[#F1F5F9] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('bilingual')}
                className={`px-2 py-1 rounded-xs text-[11px] font-medium cursor-pointer ${
                  viewMode === 'bilingual'
                    ? 'bg-white text-[#A80F28] shadow-xs'
                    : 'text-[#6B7280]'
                }`}
              >
                雙語對照
              </button>
              <button
                type="button"
                onClick={() => setViewMode('translation')}
                className={`px-2 py-1 rounded-xs text-[11px] font-medium cursor-pointer ${
                  viewMode === 'translation'
                    ? 'bg-white text-[#A80F28] shadow-xs'
                    : 'text-[#6B7280]'
                }`}
              >
                純譯文
              </button>
            </div>

            <span className="font-mono text-[10px] text-[#6B7280]">
              已譯 {translatedCountOnPage}/{paragraphs.length} 段
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={translatedCountOnPage === 0}
              onClick={() => void handleCopyPage()}
              className="rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#E2E8F0] py-1.5 px-1.5 text-[11px] text-[#374151] inline-flex items-center justify-center gap-1 disabled:opacity-35 cursor-pointer"
            >
              {copiedId === 'page-all' ? (
                <Check className="h-3 w-3 text-emerald-600" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              複製譯文
            </button>
            <button
              type="button"
              disabled={numPages === 0}
              onClick={onExportMarkdown}
              className="rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#E2E8F0] py-1.5 px-1.5 text-[11px] text-[#374151] inline-flex items-center justify-center gap-1 disabled:opacity-35 cursor-pointer"
            >
              <Download className="h-3 w-3" />
              匯出 .md
            </button>
            <button
              type="button"
              disabled={numPages === 0}
              onClick={() => onExportDocx(viewMode === 'bilingual')}
              className="rounded-xs border border-[#C81432] bg-[#FDF2F4] hover:bg-[#FCE7EB] py-1.5 px-1.5 text-[11px] text-[#A80F28] inline-flex items-center justify-center gap-1 disabled:opacity-35 cursor-pointer"
            >
              <FileText className="h-3 w-3" />
              匯出 Word
            </button>
          </div>
        </div>
      )}

      {usingOcrFallback && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xs px-2.5 py-1.5 text-[11px] text-emerald-800">
          已自動帶入「OCR 辨識結果」作為翻譯來源段落。
        </div>
      )}

      {/* Paragraphs List */}
      {!hasActiveFile ? (
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-4 text-xs text-[#6B7280] text-center">
          請先開啟一份 PDF 文件，即可在此處檢視雙語翻譯。
        </div>
      ) : paragraphs.length === 0 ? (
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-3.5 text-xs text-[#6B7280] leading-relaxed">
          第 {currentPageNumber} 頁未偵測到可選取文字。若是掃描檔 PDF，可先切換至
          <strong>「OCR 與 Word 匯出」</strong>執行本機辨識後，再回來翻譯此頁內容。
        </div>
      ) : (
        <div className="space-y-2.5">
          {paragraphs.map((para, idx) => {
            const translated = getParagraphTranslation(currentPageNumber, idx);
            const key = `${currentPageNumber}:${idx}`;
            const isTranslatingThis = translatingKey === key;

            return (
              <div
                key={key}
                className="bg-white border border-[#E2E8F0] rounded-sm p-2.5 space-y-2 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] bg-[#F1F5F9] text-[#6B7280] px-1.5 py-0.5 rounded-xs">
                    P.{currentPageNumber} · 段 {idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    {translated && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(key, translated)}
                        className="inline-flex items-center gap-1 rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] text-[#374151] cursor-pointer"
                      >
                        {copiedId === key ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        複製
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy || isTranslatingThis}
                      onClick={() =>
                        onTranslateParagraph(currentPageNumber, idx, para)
                      }
                      className="rounded-xs border border-[#C81432]/40 bg-[#FDF2F4] hover:bg-[#FCE7EB] px-2 py-0.5 text-[10px] font-medium text-[#A80F28] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      {isTranslatingThis ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" />
                          翻譯中
                        </>
                      ) : translated ? (
                        '重譯'
                      ) : (
                        '翻譯此段'
                      )}
                    </button>
                  </div>
                </div>

                {viewMode === 'bilingual' && (
                  <p className="text-[11.5px] text-[#4B5563] leading-relaxed whitespace-pre-wrap select-text">
                    {para}
                  </p>
                )}

                {viewMode === 'bilingual' && (
                  <div className="border-t border-[#E5E7EB]" />
                )}

                {translated ? (
                  <p className="text-xs text-[#111827] leading-relaxed whitespace-pre-wrap select-text">
                    {translated}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#9CA3AF] italic">
                    尚未翻譯 — 點擊右上角「翻譯此段」
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
