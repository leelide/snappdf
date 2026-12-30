import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';

export async function createDemoSamplePdfFile(): Promise<File> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const p1 = doc.addPage([595, 842]);
  p1.drawText('SnapPDF Interactive Demo Document - Page 1', {
    x: 48,
    y: 770,
    size: 18,
    font: bold,
    color: rgb(0.78, 0.08, 0.2),
  });
  p1.drawText('Hello World! Click this paragraph in Native Edit mode to modify text.', {
    x: 48,
    y: 725,
    size: 12,
    font,
    color: rgb(0.1, 0.1, 0.12),
  });
  p1.drawText('Try highlighting sentences in Translate mode or drawing Freehand / Notes.', {
    x: 48,
    y: 703,
    size: 12,
    font,
    color: rgb(0.25, 0.28, 0.35),
  });

  const form = doc.getForm();
  p1.drawText('Applicant Name:', { x: 48, y: 645, size: 11, font: bold });
  const tf = form.createTextField('applicant_name');
  tf.setText('SnapPDF Tester');
  tf.addToPage(p1, { x: 155, y: 638, width: 220, height: 24 });

  p1.drawText('Agree Terms:', { x: 48, y: 598, size: 11, font: bold });
  const cb = form.createCheckBox('agree_terms');
  cb.addToPage(p1, { x: 155, y: 593, width: 18, height: 18 });

  const p2 = doc.addPage([595, 842]);
  p2.drawText('SnapPDF Interactive Demo Document - Page 2', {
    x: 48,
    y: 770,
    size: 18,
    font: bold,
    color: rgb(0.1, 0.15, 0.25),
  });
  p2.drawText('You can drag, rotate, duplicate, or delete pages in Organize Grid mode.', {
    x: 48,
    y: 725,
    size: 12,
    font,
  });

  const bytes = await doc.save();
  return new File([bytes.slice().buffer], 'SnapPDF-Demo.pdf', {
    type: 'application/pdf',
  });
}

export interface OrganizedPageItem {
  id: string;
  kind?: 'pdf' | 'blank';
  sourceFileId: string;
  sourceFileName: string;
  sourcePageIndex: number; // 0-based
  rotation: number; // 0, 90, 180, 270
  selected: boolean;
  thumbnailUrl: string;
  blankWidth?: number;
  blankHeight?: number;
}

export interface SourcePdfEntry {
  id: string;
  name: string;
  bytes: Uint8Array;
}

export function createBlankOrganizedPage(
  width = 595.28,
  height = 841.89
): OrganizedPageItem {
  return {
    id: crypto.randomUUID(),
    kind: 'blank',
    sourceFileId: '__blank__',
    sourceFileName: '空白頁',
    sourcePageIndex: 0,
    rotation: 0,
    selected: true,
    thumbnailUrl: '',
    blankWidth: width,
    blankHeight: height,
  };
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
        kind: 'pdf',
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
  if (pages.length === 0) {
    throw new Error('至少必須保留 1 個頁面。');
  }

  const outDoc = await PDFDocument.create();
  const loadedDocs = new Map<string, PDFDocument>();

  for (const item of pages) {
    if (item.kind === 'blank') {
      const page = outDoc.addPage([item.blankWidth ?? 595.28, item.blankHeight ?? 841.89]);
      if (item.rotation !== 0) {
        page.setRotation(degrees(item.rotation % 360));
      }
      continue;
    }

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
