import { degrees, PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';

export interface OrganizedPageItem {
  id: string;
  sourceFileId: string;
  sourceFileName: string;
  sourcePageIndex: number; // 0-based
  rotation: number; // 0, 90, 180, 270
  selected: boolean;
  thumbnailUrl: string;
}

export interface SourcePdfEntry {
  id: string;
  name: string;
  bytes: Uint8Array;
}

/**
 * Loads a PDF file and renders lightweight thumbnails for each page.
 */
export async function loadPdfPagesForOrganize(
  file: File
): Promise<{ source: SourcePdfEntry; pages: OrganizedPageItem[] }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sourceId = crypto.randomUUID();
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const pdf = await loadingTask.promise;

  const pages: OrganizedPageItem[] = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 0.4 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      }
      const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.72);
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      pages.push({
        id: crypto.randomUUID(),
        sourceFileId: sourceId,
        sourceFileName: file.name,
        sourcePageIndex: i - 1,
        rotation: 0,
        selected: true,
        thumbnailUrl,
      });
    }
  } finally {
    await loadingTask.destroy();
  }

  return {
    source: { id: sourceId, name: file.name, bytes },
    pages,
  };
}

/**
 * Builds a new PDF from the ordered, rotated, and filtered list of pages.
 */
export async function exportOrganizedPdf(
  sources: Map<string, SourcePdfEntry>,
  pages: OrganizedPageItem[]
): Promise<Blob> {
  const outDoc = await PDFDocument.create();
  const loadedDocs = new Map<string, PDFDocument>();

  for (const item of pages) {
    let srcDoc = loadedDocs.get(item.sourceFileId);
    if (!srcDoc) {
      const entry = sources.get(item.sourceFileId);
      if (!entry) continue;
      srcDoc = await PDFDocument.load(entry.bytes, { ignoreEncryption: true });
      loadedDocs.set(item.sourceFileId, srcDoc);
    }

    const [copiedPage] = await outDoc.copyPages(srcDoc, [item.sourcePageIndex]);
    if (item.rotation !== 0) {
      const currentRot = copiedPage.getRotation().angle;
      copiedPage.setRotation(degrees((currentRot + item.rotation) % 360));
    }
    outDoc.addPage(copiedPage);
  }

  const outBytes = await outDoc.save({ useObjectStreams: true });
  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
}
