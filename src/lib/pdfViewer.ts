import * as pdfjsLib from 'pdfjs-dist';
import type { PageViewport } from 'pdfjs-dist';
import type { TextContent } from 'pdfjs-dist/types/src/display/api';
import { extractParagraphsFromTextContent } from './pdfTranslate';

export interface LoadedDocumentPage {
  pageNumber: number;
  thumbnailUrl: string;
  previewUrl: string;
  width: number;
  height: number;
  text: string;
  paragraphs: string[];
  textContent: TextContent | null;
  baseViewport: PageViewport;
}

export interface PdfOutlineItem {
  title: string;
  pageIndex: number;
  level: number;
}

async function resolveOutlineItems(
  pdf: pdfjsLib.PDFDocumentProxy,
  items: Awaited<ReturnType<pdfjsLib.PDFDocumentProxy['getOutline']>>,
  level = 0
): Promise<PdfOutlineItem[]> {
  if (!items || items.length === 0) return [];
  const result: PdfOutlineItem[] = [];

  for (const item of items) {
    let pageIndex = 0;
    try {
      if (typeof item.dest === 'string') {
        const dest = await pdf.getDestination(item.dest);
        if (Array.isArray(dest) && dest[0]) {
          pageIndex = await pdf.getPageIndex(
            dest[0] as Parameters<typeof pdf.getPageIndex>[0]
          );
        }
      } else if (Array.isArray(item.dest) && item.dest[0]) {
        pageIndex = await pdf.getPageIndex(
          item.dest[0] as Parameters<typeof pdf.getPageIndex>[0]
        );
      }
    } catch {
      pageIndex = 0;
    }

    result.push({
      title: item.title || '未命名章節',
      pageIndex,
      level,
    });

    if (item.items && item.items.length > 0) {
      const children = await resolveOutlineItems(pdf, item.items, level + 1);
      result.push(...children);
    }
  }

  return result;
}

async function renderSingleEditorPage(
  pdf: pdfjsLib.PDFDocumentProxy,
  pageNumber: number
): Promise<LoadedDocumentPage> {
  const page = await pdf.getPage(pageNumber);

  let pageText = '';
  let pageParagraphs: string[] = [];
  let textContent: TextContent | null = null;
  try {
    textContent = await page.getTextContent();
    pageParagraphs = extractParagraphsFromTextContent(textContent);
    pageText = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    pageText = '';
    pageParagraphs = [];
    textContent = null;
  }

  const baseViewport = page.getViewport({ scale: 1 });
  const previewVp = page.getViewport({ scale: 1.5 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(previewVp.width));
  canvas.height = Math.max(1, Math.floor(previewVp.height));
  const ctx = canvas.getContext('2d', { alpha: false });
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport: previewVp }).promise;
  }
  const previewUrl = canvas.toDataURL('image/jpeg', 0.85);

  // Downsample preview canvas directly for thumbnail (avoids a second full PDF.js page.render)
  const thumbW = Math.max(1, Math.floor(baseViewport.width * 0.3));
  const thumbH = Math.max(1, Math.floor(baseViewport.height * 0.3));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  const thumbCtx = thumbCanvas.getContext('2d', { alpha: false });
  if (thumbCtx) {
    thumbCtx.fillStyle = '#ffffff';
    thumbCtx.fillRect(0, 0, thumbW, thumbH);
    thumbCtx.drawImage(canvas, 0, 0, thumbW, thumbH);
  }
  const thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.7);

  canvas.width = 0;
  canvas.height = 0;
  thumbCanvas.width = 0;
  thumbCanvas.height = 0;
  page.cleanup();

  return {
    pageNumber,
    thumbnailUrl,
    previewUrl,
    width: previewVp.width / 1.5,
    height: previewVp.height / 1.5,
    text: pageText,
    paragraphs: pageParagraphs,
    textContent,
    baseViewport,
  };
}

export interface PdfNativeLayer {
  id: string;
  name: string;
  visible: boolean;
}

export interface StreamDocumentCallbacks {
  onInitialReady: (payload: {
    pages: LoadedDocumentPage[];
    outline: PdfOutlineItem[];
    nativeLayers: PdfNativeLayer[];
    totalPages: number;
    rawBytes: Uint8Array;
  }) => void;
  onBatchReady: (batch: LoadedDocumentPage[], loadedCount: number, totalPages: number) => void;
  onComplete: () => void;
}

/**
 * Progressive document loader: renders Page 1 immediately so the editor opens
 * almost instantly (Adobe-like), then streams remaining pages in the background
 * without blocking the main UI thread.
 */
export async function streamDocumentForEditor(
  file: File,
  callbacks: StreamDocumentCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  if (signal?.aborted) return;

  const loadingTask = pdfjsLib.getDocument({ data: rawBytes.slice() });
  const pdf = await loadingTask.promise;

  try {
    if (signal?.aborted) return;

    let outline: PdfOutlineItem[] = [];
    try {
      const rawOutline = await pdf.getOutline();
      outline = await resolveOutlineItems(pdf, rawOutline);
    } catch {
      outline = [];
    }

    const nativeLayers: PdfNativeLayer[] = [];
    try {
      const ocgConfig = await pdf.getOptionalContentConfig();
      if (ocgConfig) {
        for (const [id, group] of ocgConfig) {
          nativeLayers.push({
            id: String(id),
            name: (group as { name?: string })?.name || `圖層 ${nativeLayers.length + 1}`,
            visible: Boolean(ocgConfig.isVisible(group)),
          });
        }
      }
    } catch {
      // Ignore PDFs without OCG layers
    }

    if (signal?.aborted) return;

    const total = pdf.numPages;
    if (total === 0) {
      callbacks.onInitialReady({
        pages: [],
        outline,
        nativeLayers,
        totalPages: 0,
        rawBytes,
      });
      callbacks.onComplete();
      return;
    }

    // Render Page 1 immediately for instant display
    const firstPage = await renderSingleEditorPage(pdf, 1);
    if (signal?.aborted) return;

    callbacks.onInitialReady({
      pages: [firstPage],
      outline,
      nativeLayers,
      totalPages: total,
      rawBytes,
    });

    if (total === 1) {
      callbacks.onComplete();
      return;
    }

    // Stream remaining pages in small batches so UI remains responsive
    const BATCH_SIZE = 3;
    let batch: LoadedDocumentPage[] = [];

    for (let i = 2; i <= total; i++) {
      if (signal?.aborted) return;
      // Yield to browser paint / user interactions between pages
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (signal?.aborted) return;

      const pageData = await renderSingleEditorPage(pdf, i);
      if (signal?.aborted) return;

      batch.push(pageData);
      if (batch.length >= BATCH_SIZE || i === total) {
        callbacks.onBatchReady(batch, i, total);
        batch = [];
      }
    }

    callbacks.onComplete();
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Compatibility wrapper that collects all pages before resolving.
 */
export async function renderDocumentForEditor(
  file: File,
  onProgress?: (current: number, total: number) => void
): Promise<{ pages: LoadedDocumentPage[]; outline: PdfOutlineItem[] }> {
  let collected: LoadedDocumentPage[] = [];
  let resolvedOutline: PdfOutlineItem[] = [];

  await streamDocumentForEditor(file, {
    onInitialReady: ({ pages, outline, totalPages }) => {
      collected = [...pages];
      resolvedOutline = outline;
      onProgress?.(pages.length, totalPages);
    },
    onBatchReady: (batch, loadedCount, totalPages) => {
      collected = [...collected, ...batch];
      onProgress?.(loadedCount, totalPages);
    },
    onComplete: () => {},
  });

  return { pages: collected, outline: resolvedOutline };
}

/**
 * Re-renders preview and thumbnail images for pages when native PDF OCG layers are toggled.
 */
export async function rerenderPagesWithNativeLayers(
  rawBytes: Uint8Array,
  layerStates: PdfNativeLayer[],
  onPageUpdated: (pageNumber: number, previewUrl: string, thumbnailUrl: string) => void,
  signal?: AbortSignal
): Promise<void> {
  const loadingTask = pdfjsLib.getDocument({ data: rawBytes.slice() });
  const pdf = await loadingTask.promise;

  try {
    const ocgConfig = await pdf.getOptionalContentConfig();
    if (ocgConfig) {
      for (const layer of layerStates) {
        try {
          ocgConfig.setVisibility(layer.id, layer.visible);
        } catch {
          // Ignore unknown group id
        }
      }
    }

    const ocgPromise = ocgConfig ? Promise.resolve(ocgConfig) : undefined;
    for (let i = 1; i <= pdf.numPages; i++) {
      if (signal?.aborted) return;
      const page = await pdf.getPage(i);
      const baseViewport = page.getViewport({ scale: 1 });
      const previewVp = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(previewVp.width));
      canvas.height = Math.max(1, Math.floor(previewVp.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({
          canvas,
          canvasContext: ctx,
          viewport: previewVp,
          optionalContentConfigPromise: ocgPromise,
        }).promise;
      }
      const previewUrl = canvas.toDataURL('image/jpeg', 0.85);

      const thumbW = Math.max(1, Math.floor(baseViewport.width * 0.3));
      const thumbH = Math.max(1, Math.floor(baseViewport.height * 0.3));
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = thumbW;
      thumbCanvas.height = thumbH;
      const thumbCtx = thumbCanvas.getContext('2d', { alpha: false });
      if (thumbCtx) {
        thumbCtx.fillStyle = '#ffffff';
        thumbCtx.fillRect(0, 0, thumbW, thumbH);
        thumbCtx.drawImage(canvas, 0, 0, thumbW, thumbH);
      }
      const thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.7);

      canvas.width = 0;
      canvas.height = 0;
      thumbCanvas.width = 0;
      thumbCanvas.height = 0;
      page.cleanup();

      if (signal?.aborted) return;
      onPageUpdated(i, previewUrl, thumbnailUrl);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    await loadingTask.destroy();
  }
}
