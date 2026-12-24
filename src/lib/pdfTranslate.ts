import { Document, Packer, Paragraph, TextRun } from 'docx';
import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';

export interface LanguageOption {
  code: string;
  label: string;
}

export const SOURCE_LANGUAGES: LanguageOption[] = [
  { code: 'auto', label: '自動偵測語言' },
  { code: 'en', label: 'English (英文)' },
  { code: 'ja', label: '日本語 (日文)' },
  { code: 'ko', label: '한국어 (韓文)' },
  { code: 'zh-CN', label: '简体中文' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'fr', label: 'Français (法文)' },
  { code: 'de', label: 'Deutsch (德文)' },
  { code: 'es', label: 'Español (西班牙文)' },
];

export const TARGET_LANGUAGES: LanguageOption[] = [
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'zh-CN', label: '简体中文' },
  { code: 'en', label: 'English (英文)' },
  { code: 'ja', label: '日本語 (日文)' },
  { code: 'ko', label: '한국어 (韓文)' },
  { code: 'fr', label: 'Français (法文)' },
  { code: 'de', label: 'Deutsch (德文)' },
  { code: 'es', label: 'Español (西班牙文)' },
];

export type TranslationProvider = 'mymemory' | 'chrome-ai' | 'openai-compat';

export interface TranslationSettings {
  provider: TranslationProvider;
  myMemoryEmail: string;
  apiBaseUrl: string;
  apiKey: string;
  apiModel: string;
}

export interface QuotaStatus {
  date: string;
  usedChars: number;
  dailyLimit: number;
  remainingChars: number;
  exhausted: boolean;
  hasEmailBoost: boolean;
}

const CACHE_STORAGE_KEY = 'snappdf_translator_cache_v1';
const QUOTA_STORAGE_KEY = 'snappdf_translator_quota_v1';
const SETTINGS_STORAGE_KEY = 'snappdf_translator_settings_v1';
const MAX_CACHE_ENTRIES = 600;
const MAX_CHUNK_CHARS = 420;

export const MYMEMORY_ANON_DAILY_LIMIT = 5000;
export const MYMEMORY_EMAIL_DAILY_LIMIT = 50000;

const memoryCache = new Map<string, string>();
let cacheLoaded = false;

export const DEFAULT_TRANSLATION_SETTINGS: TranslationSettings = {
  provider: 'mymemory',
  myMemoryEmail: '',
  apiBaseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  apiModel: 'gpt-4o-mini',
};

export function loadTranslationSettings(): TranslationSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_TRANSLATION_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<TranslationSettings>;
    return {
      ...DEFAULT_TRANSLATION_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_TRANSLATION_SETTINGS;
  }
}

export function saveTranslationSettings(settings: TranslationSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface StoredQuotaRecord {
  date: string;
  usedChars: number;
  exhaustedAnon: boolean;
  exhaustedEmail: boolean;
}

function readQuotaRecord(): StoredQuotaRecord {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(QUOTA_STORAGE_KEY);
    if (!raw) {
      return { date: today, usedChars: 0, exhaustedAnon: false, exhaustedEmail: false };
    }
    const parsed = JSON.parse(raw) as Partial<StoredQuotaRecord>;
    if (parsed.date !== today) {
      return { date: today, usedChars: 0, exhaustedAnon: false, exhaustedEmail: false };
    }
    return {
      date: today,
      usedChars: typeof parsed.usedChars === 'number' ? parsed.usedChars : 0,
      exhaustedAnon: Boolean(parsed.exhaustedAnon),
      exhaustedEmail: Boolean(parsed.exhaustedEmail),
    };
  } catch {
    return { date: today, usedChars: 0, exhaustedAnon: false, exhaustedEmail: false };
  }
}

function writeQuotaRecord(record: StoredQuotaRecord): void {
  try {
    localStorage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore
  }
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function getQuotaStatus(settings: TranslationSettings): QuotaStatus {
  const hasEmailBoost = isValidEmail(settings.myMemoryEmail);
  const dailyLimit = hasEmailBoost
    ? MYMEMORY_EMAIL_DAILY_LIMIT
    : MYMEMORY_ANON_DAILY_LIMIT;
  const record = readQuotaRecord();
  const exhausted = hasEmailBoost ? record.exhaustedEmail : record.exhaustedAnon;
  const remainingChars = exhausted
    ? 0
    : Math.max(0, dailyLimit - record.usedChars);

  return {
    date: record.date,
    usedChars: record.usedChars,
    dailyLimit,
    remainingChars,
    exhausted,
    hasEmailBoost,
  };
}

function addUsedChars(chars: number): void {
  const rec = readQuotaRecord();
  rec.usedChars += chars;
  writeQuotaRecord(rec);
}

function markQuotaExhausted(hasEmailBoost: boolean): void {
  const rec = readQuotaRecord();
  if (hasEmailBoost) {
    rec.exhaustedEmail = true;
  } else {
    rec.exhaustedAnon = true;
  }
  writeQuotaRecord(rec);
}

function loadCache(): void {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Array<[string, string]>;
    for (const [k, v] of parsed) {
      memoryCache.set(k, v);
    }
  } catch {
    // Ignore malformed localStorage cache
  }
}

function saveCache(): void {
  try {
    const entries = Array.from(memoryCache.entries()).slice(-MAX_CACHE_ENTRIES);
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearTranslationCache(): void {
  memoryCache.clear();
  try {
    localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function isTextItem(item: unknown): item is TextItem {
  return typeof item === 'object' && item !== null && 'str' in item;
}

interface PositionedLine {
  y: number;
  height: number;
  text: string;
}

/**
 * Reconstruct clean reading paragraphs from PDF.js TextContent items.
 */
export function extractParagraphsFromTextContent(textContent: TextContent): string[] {
  const rawItems = textContent.items.filter(isTextItem);
  if (rawItems.length === 0) return [];

  const sorted = [...rawItems].sort((a, b) => {
    const ay = a.transform[5] as number;
    const by = b.transform[5] as number;
    if (Math.abs(ay - by) > 3) {
      return by - ay;
    }
    return (a.transform[4] as number) - (b.transform[4] as number);
  });

  const lines: PositionedLine[] = [];
  let currentLine: TextItem[] = [];
  let currentY: number | null = null;

  const flushLine = () => {
    if (currentLine.length === 0) return;
    currentLine.sort((a, b) => (a.transform[4] as number) - (b.transform[4] as number));

    let lineText = '';
    let prevEndX: number | null = null;
    let maxHeight = 0;

    for (const item of currentLine) {
      const x = item.transform[4] as number;
      const str = item.str;
      if (item.height > maxHeight) {
        maxHeight = item.height;
      }
      if (prevEndX !== null && lineText.length > 0 && str.length > 0) {
        const gap = x - prevEndX;
        const fontSize = item.height || 10;
        const needsSpace =
          gap > fontSize * 0.18 && !lineText.endsWith(' ') && !str.startsWith(' ');
        if (needsSpace) {
          lineText += ' ';
        }
      }
      lineText += str;
      prevEndX = x + item.width;
    }

    const cleaned = lineText.replace(/\s+/g, ' ').trim();
    if (cleaned.length > 0 && currentY !== null) {
      lines.push({
        y: currentY,
        height: maxHeight || 12,
        text: cleaned,
      });
    }
    currentLine = [];
  };

  for (const item of sorted) {
    if (!item.str.trim() && item.str !== ' ') continue;
    const y = item.transform[5] as number;
    const tolerance = Math.max(3, (item.height || 10) * 0.45);

    if (currentY === null || Math.abs(y - currentY) <= tolerance) {
      if (currentY === null) currentY = y;
      currentLine.push(item);
    } else {
      flushLine();
      currentY = y;
      currentLine.push(item);
    }
  }
  flushLine();

  if (lines.length === 0) return [];

  const paragraphs: string[] = [];
  let buffer = lines[0].text;

  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1];
    const curr = lines[i];
    const lineGap = Math.abs(prev.y - curr.y);
    const expectedLineHeight = Math.max(prev.height, curr.height, 11);
    const isLargeGap = lineGap > expectedLineHeight * 1.65;
    const startsBullet = /^([•●◦▪\-*]|\d+[.)])\s+/.test(curr.text);
    const prevEndedSentence = /[.!?。！？:：]$/.test(prev.text);
    const looksLikeHeading =
      prev.text.length < 64 &&
      !prevEndedSentence &&
      curr.height !== prev.height &&
      Math.abs(curr.height - prev.height) > 2;

    if (isLargeGap || startsBullet || looksLikeHeading) {
      paragraphs.push(buffer.trim());
      buffer = curr.text;
    } else if (buffer.endsWith('-') && /^[a-z]/.test(curr.text)) {
      buffer = buffer.slice(0, -1) + curr.text;
    } else {
      const needsSpace =
        !/[\u4e00-\u9fff\u3040-\u30ff]$/.test(buffer) &&
        !/^[\u4e00-\u9fff\u3040-\u30ff]/.test(curr.text);
      buffer += (needsSpace ? ' ' : '') + curr.text;
    }
  }

  if (buffer.trim()) {
    paragraphs.push(buffer.trim());
  }

  return paragraphs;
}

export function detectSourceLanguage(text: string, targetLang: string): string {
  const sample = text.slice(0, 600);
  if (/[\u3040-\u309f\u30a0-\u30ff]/.test(sample)) return 'ja';
  if (/[\uac00-\ud7af\u1100-\u11ff]/.test(sample)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(sample)) {
    return targetLang === 'zh-TW' ? 'zh-CN' : 'zh-TW';
  }
  if (/[\u0400-\u04ff]/.test(sample)) return 'ru';
  if (/[\u0600-\u06ff]/.test(sample)) return 'ar';
  return targetLang === 'en' ? 'zh-TW' : 'en';
}

export function splitIntoChunks(text: string, maxLen = MAX_CHUNK_CHARS): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const sentences = normalized.split(/(?<=[.!?。！？\n])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (!sentence) continue;
    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      let remaining = sentence;
      while (remaining.length > maxLen) {
        let cut = remaining.lastIndexOf(' ', maxLen);
        if (cut < maxLen * 0.4) {
          cut = maxLen;
        }
        chunks.push(remaining.slice(0, cut).trim());
        remaining = remaining.slice(cut).trim();
      }
      if (remaining) {
        current = remaining;
      }
      continue;
    }

    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length <= maxLen) {
      current = candidate;
    } else {
      if (current) chunks.push(current.trim());
      current = sentence;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }
  return chunks;
}

interface MyMemoryResponse {
  responseStatus: number;
  responseDetails?: string;
  quotaFinished?: boolean;
  responseData?: {
    translatedText?: string;
  };
}

export class TranslationQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TranslationQuotaError';
  }
}

interface ChromeTranslatorInstance {
  translate: (text: string) => Promise<string>;
  destroy?: () => void;
}

interface ChromeTranslatorStatic {
  availability?: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<string>;
  create: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
    signal?: AbortSignal;
  }) => Promise<ChromeTranslatorInstance>;
}

export function isChromeTranslatorSupported(): boolean {
  const g = globalThis as { Translator?: ChromeTranslatorStatic };
  return typeof g.Translator?.create === 'function';
}

async function translateWithChromeAi(
  text: string,
  resolvedSource: string,
  targetLang: string,
  signal?: AbortSignal
): Promise<string> {
  const g = globalThis as { Translator?: ChromeTranslatorStatic };
  const TranslatorApi = g.Translator;
  if (!TranslatorApi) {
    throw new Error('目前瀏覽器不支援 Chrome 內建離線翻譯 (Translator API)。');
  }
  const translator = await TranslatorApi.create({
    sourceLanguage: resolvedSource,
    targetLanguage: targetLang,
    signal,
  });
  try {
    return await translator.translate(text);
  } finally {
    translator.destroy?.();
  }
}

async function translateWithOpenAiCompat(
  text: string,
  resolvedSource: string,
  targetLang: string,
  settings: TranslationSettings,
  signal?: AbortSignal
): Promise<string> {
  const baseUrl = settings.apiBaseUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('請先填寫 API Base URL（例如本機 Ollama 或 OpenAI 相容端點）。');
  }
  const targetLabel =
    TARGET_LANGUAGES.find((l) => l.code === targetLang)?.label || targetLang;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      model: settings.apiModel.trim() || 'gpt-4o-mini',
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content: `You are a precise technical translator. Translate the user's text from ${resolvedSource} into ${targetLabel}. Output only the translated text without explanations or markdown wrappers.`,
        },
        { role: 'user', content: text },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `自訂 API 翻譯失敗 (HTTP ${response.status})${errText ? `：${errText.slice(0, 120)}` : ''}`
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('自訂 API 未回傳翻譯內容。');
  }
  return content;
}

async function translateSingleMyMemoryChunk(
  chunk: string,
  resolvedSource: string,
  targetLang: string,
  settings: TranslationSettings,
  signal?: AbortSignal
): Promise<string> {
  const hasEmailBoost = isValidEmail(settings.myMemoryEmail);
  const langpair = `${resolvedSource}|${targetLang}`;
  const emailParam = hasEmailBoost
    ? `&de=${encodeURIComponent(settings.myMemoryEmail.trim())}`
    : '';
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=${encodeURIComponent(langpair)}${emailParam}`;

  const response = await fetch(url, { signal });
  if (response.status === 429) {
    markQuotaExhausted(hasEmailBoost);
    throw new TranslationQuotaError(
      'MyMemory 免費請求過於頻繁或今日額度已滿。您可在上方「額度設定」填寫 Email 提升至每日 50,000 字，或切換 Chrome 離線／自訂 API。'
    );
  }
  if (!response.ok) {
    throw new Error(`翻譯請求失敗 (HTTP ${response.status})`);
  }

  const data = (await response.json()) as MyMemoryResponse;
  if (data.quotaFinished) {
    markQuotaExhausted(hasEmailBoost);
    throw new TranslationQuotaError(
      hasEmailBoost
        ? '今日 50,000 字元免費額度已用盡，可切換 Chrome 離線翻譯或自訂 API／Ollama，或複製原文使用外部翻譯。'
        : '今日匿名 5,000 字元免費額度已用盡！可在「額度設定」填入 Email 立即解鎖每日 50,000 字，或切換其他方案。'
    );
  }

  const translated = data.responseData?.translatedText;
  if (data.responseStatus !== 200 || !translated) {
    const details = data.responseDetails || '翻譯服務回傳異常';
    if (details.toUpperCase().includes('MYMEMORY WARNING')) {
      markQuotaExhausted(hasEmailBoost);
      throw new TranslationQuotaError(
        '已達 MyMemory 免費翻譯每日上限，可填入 Email 升級 50,000 字／日或切換備援方案。'
      );
    }
    throw new Error(details);
  }

  if (translated.toUpperCase().includes('MYMEMORY WARNING')) {
    markQuotaExhausted(hasEmailBoost);
    throw new TranslationQuotaError(
      '已達 MyMemory 免費翻譯每日上限，可填入 Email 升級 50,000 字／日或切換備援方案。'
    );
  }

  addUsedChars(chunk.length);
  return translated;
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function translateText(
  text: string,
  sourceLang: string,
  targetLang: string,
  options?: {
    signal?: AbortSignal;
    settings?: TranslationSettings;
    onChunkProgress?: (done: number, total: number) => void;
    onQuotaChange?: () => void;
  }
): Promise<string> {
  const settings = options?.settings ?? loadTranslationSettings();
  loadCache();

  const resolvedSource =
    sourceLang === 'auto' ? detectSourceLanguage(text, targetLang) : sourceLang;
  if (resolvedSource === targetLang) {
    return text.trim();
  }

  if (settings.provider === 'chrome-ai') {
    const cacheKey = `chrome|${resolvedSource}|${targetLang}|${text.trim()}`;
    const cached = memoryCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const translated = await translateWithChromeAi(
      text.trim(),
      resolvedSource,
      targetLang,
      options?.signal
    );
    memoryCache.set(cacheKey, translated);
    saveCache();
    options?.onChunkProgress?.(1, 1);
    return translated;
  }

  if (settings.provider === 'openai-compat') {
    const cacheKey = `oai|${settings.apiModel}|${resolvedSource}|${targetLang}|${text.trim()}`;
    const cached = memoryCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const translated = await translateWithOpenAiCompat(
      text.trim(),
      resolvedSource,
      targetLang,
      settings,
      options?.signal
    );
    memoryCache.set(cacheKey, translated);
    saveCache();
    options?.onChunkProgress?.(1, 1);
    return translated;
  }

  const chunks = splitIntoChunks(text);
  if (chunks.length === 0) return '';

  const results: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const chunk = chunks[i];
    const chunkSource =
      sourceLang === 'auto' ? detectSourceLanguage(chunk, targetLang) : sourceLang;
    if (chunkSource === targetLang) {
      results.push(chunk);
      options?.onChunkProgress?.(i + 1, chunks.length);
      continue;
    }

    const cacheKey = `${chunkSource}|${targetLang}|${chunk}`;
    const cached = memoryCache.get(cacheKey);
    if (cached !== undefined) {
      results.push(cached);
      options?.onChunkProgress?.(i + 1, chunks.length);
      continue;
    }

    const translated = await translateSingleMyMemoryChunk(
      chunk,
      chunkSource,
      targetLang,
      settings,
      options?.signal
    );
    memoryCache.set(cacheKey, translated);
    saveCache();
    options?.onQuotaChange?.();
    results.push(translated);
    options?.onChunkProgress?.(i + 1, chunks.length);

    if (i < chunks.length - 1) {
      await delay(180, options?.signal);
    }
  }

  return results.join(' ');
}

export interface BilingualExportPage {
  pageNumber: number;
  items: Array<{ source: string; translated?: string }>;
}

export async function exportBilingualToDocx(
  pages: BilingualExportPage[],
  includeSource: boolean
): Promise<Blob> {
  const children: Paragraph[] = [];

  pages.forEach((p, pageIdx) => {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `— 第 ${p.pageNumber} 頁 —`,
            bold: true,
            size: 26,
            color: 'A80F28',
          }),
        ],
        spacing: { before: pageIdx === 0 ? 0 : 320, after: 140 },
      })
    );

    p.items.forEach((item) => {
      if (includeSource) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: item.source,
                size: 20,
                color: '4B5563',
              }),
            ],
            spacing: { after: 60 },
          })
        );
      }
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: item.translated || '（尚未翻譯）',
              size: 22,
              color: '111827',
            }),
          ],
          spacing: { after: 160 },
        })
      );
    });
  });

  const doc = new Document({
    sections: [{ children }],
  });

  return Packer.toBlob(doc);
}
