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
          pageIndex = await pdf.getPageIndex(dest[0] as Parameters<typeof pdf.getPageIndex>[0]);
        }
      } else if (Array.isArray(item.dest) && item.dest[0]) {
        pageIndex = await pdf.getPageIndex(item.dest[0] as Parameters<typeof pdf.getPageIndex>[0]);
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
 * Loads a PDF file and renders thumbnails, center-canvas previews, extracted page text, and bookmarks outline.
 */
export async function renderDocumentForEditor(
  file: File,
  onProgress?: (current: number, total: number) => void
): Promise<{ pages: LoadedDocumentPage[]; outline: PdfOutlineItem[] }> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: rawBytes });
  const pdf = await loadingTask.promise;

  const pages: LoadedDocumentPage[] = [];
  let outline: PdfOutlineItem[] = [];

  try {
    try {
      const rawOutline = await pdf.getOutline();
      outline = await resolveOutlineItems(pdf, rawOutline);
    } catch {
      outline = [];
    }

    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(i, pdf.numPages);
      const page = await pdf.getPage(i);

      // Extract text content for Ctrl+F search, Word/Text export, TextLayer & Translation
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

      const thumbVp = page.getViewport({ scale: 0.3 });
      canvas.width = Math.max(1, Math.floor(thumbVp.width));
      canvas.height = Math.max(1, Math.floor(thumbVp.height));
      const thumbCtx = canvas.getContext('2d', { alpha: false });
      if (thumbCtx) {
        thumbCtx.fillStyle = '#ffffff';
        thumbCtx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: thumbCtx, viewport: thumbVp }).promise;
      }
      const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.7);

      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      pages.push({
        pageNumber: i,
        thumbnailUrl,
        previewUrl,
        width: previewVp.width / 1.5,
        height: previewVp.height / 1.5,
        text: pageText,
        paragraphs: pageParagraphs,
        textContent,
        baseViewport,
      });
    }
  } finally {
    await loadingTask.destroy();
  }

  return { pages, outline };
}
