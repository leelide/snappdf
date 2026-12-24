import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PageViewport } from 'pdfjs-dist';
import type { TextContent } from 'pdfjs-dist/types/src/display/api';
import type { OptionalContentConfig } from 'pdfjs-dist/types/src/display/optional_content_config';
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
  textLoaded?: boolean;
}

export interface PdfOutlineItem {
  title: string;
  pageIndex: number;
  level: number;
}

export interface PdfNativeLayer {
  id: string;
  name: string;
  visible: boolean;
}

export interface OpenedPdfSession {
  pdfDoc: PDFDocumentProxy;
  loadingTask: PDFDocumentLoadingTask;
  rawBytes: Uint8Array;
  pages: LoadedDocumentPage[];
}

async function resolveOutlineItems(
  pdf: PDFDocumentProxy,
  items: Awaited<ReturnType<PDFDocumentProxy['getOutline']>>,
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

/**
 * Opens a PDF file near-instantly: only inspects Page 1 dimensions and creates
 * lightweight virtual page entries for 1..numPages without rendering every page upfront.
 */
export async function openPdfDocumentFast(file: File): Promise<OpenedPdfSession> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: rawBytes.slice() });
  const pdfDoc = await loadingTask.promise;

  const total = pdfDoc.numPages;
  let defaultWidth = 595;
  let defaultHeight = 842;
  let firstViewport: PageViewport;

  if (total > 0) {
    const firstPage = await pdfDoc.getPage(1);
    firstViewport = firstPage.getViewport({ scale: 1 });
    defaultWidth = firstViewport.width;
    defaultHeight = firstViewport.height;
    firstPage.cleanup();
  } else {
    const emptyPage = await pdfDoc.getPage(1);
    firstViewport = emptyPage.getViewport({ scale: 1 });
  }

  const pages: LoadedDocumentPage[] = Array.from({ length: total }, (_, idx) => ({
    pageNumber: idx + 1,
    thumbnailUrl: '',
    previewUrl: '',
    width: defaultWidth,
    height: defaultHeight,
    text: '',
    paragraphs: [],
    textContent: null,
    baseViewport: firstViewport,
    textLoaded: false,
  }));

  return {
    pdfDoc,
    loadingTask,
    rawBytes,
    pages,
  };
}

/**
 * Loads outline bookmarks and native PDF OCG layers asynchronously after Page 1 is visible.
 */
export async function loadDocumentMetadataAsync(pdfDoc: PDFDocumentProxy): Promise<{
  outline: PdfOutlineItem[];
  nativeLayers: PdfNativeLayer[];
  ocgConfig: OptionalContentConfig | null;
}> {
  let outline: PdfOutlineItem[] = [];
  try {
    const rawOutline = await pdfDoc.getOutline();
    outline = await resolveOutlineItems(pdfDoc, rawOutline);
  } catch {
    outline = [];
  }

  const nativeLayers: PdfNativeLayer[] = [];
  let ocgConfig: OptionalContentConfig | null = null;
  try {
    const cfg = await pdfDoc.getOptionalContentConfig();
    if (cfg) {
      ocgConfig = cfg;
      for (const [id, group] of cfg) {
        nativeLayers.push({
          id: String(id),
          name: (group as { name?: string })?.name || `圖層 ${nativeLayers.length + 1}`,
          visible: Boolean(cfg.isVisible(group)),
        });
      }
    }
  } catch {
    ocgConfig = null;
  }

  return { outline, nativeLayers, ocgConfig };
}

/**
 * Extracts text, paragraphs, TextContent, and exact PageViewport for a single page on demand.
 */
export async function extractPageDataOnDemand(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number
): Promise<{
  width: number;
  height: number;
  text: string;
  paragraphs: string[];
  textContent: TextContent | null;
  baseViewport: PageViewport;
}> {
  const page = await pdfDoc.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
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

  return {
    width: baseViewport.width,
    height: baseViewport.height,
    text: pageText,
    paragraphs: pageParagraphs,
    textContent,
    baseViewport,
  };
}

/**
 * Renders a lightweight thumbnail JPEG DataURL for a single page on demand.
 */
export async function renderPageThumbnailOnDemand(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number,
  ocgConfig?: OptionalContentConfig | null
): Promise<string> {
  const page = await pdfDoc.getPage(pageNumber);
  const thumbVp = page.getViewport({ scale: 0.28 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(thumbVp.width));
  canvas.height = Math.max(1, Math.floor(thumbVp.height));
  const ctx = canvas.getContext('2d', { alpha: false });
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({
      canvas,
      canvasContext: ctx,
      viewport: thumbVp,
      optionalContentConfigPromise: ocgConfig ? Promise.resolve(ocgConfig) : undefined,
    }).promise;
  }
  const url = canvas.toDataURL('image/jpeg', 0.72);
  canvas.width = 0;
  canvas.height = 0;
  page.cleanup();
  return url;
}

/**
 * Renders a crisp high-res PNG/JPEG snapshot of a single page for download.
 */
export async function renderPageSnapshotDataUrl(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number,
  ocgConfig?: OptionalContentConfig | null
): Promise<string> {
  const page = await pdfDoc.getPage(pageNumber);
  const vp = page.getViewport({ scale: 2.0 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext('2d', { alpha: false });
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({
      canvas,
      canvasContext: ctx,
      viewport: vp,
      optionalContentConfigPromise: ocgConfig ? Promise.resolve(ocgConfig) : undefined,
    }).promise;
  }
  const url = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  page.cleanup();
  return url;
}
