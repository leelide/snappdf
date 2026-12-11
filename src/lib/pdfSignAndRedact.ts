import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';

export interface PlacedSignature {
  id: string;
  pageIndex: number;
  x: number; // normalized center X [0..1]
  y: number; // normalized center Y [0..1]
  widthRatio: number; // e.g. 0.22 of page width
  dataUrl: string; // PNG data URL
}

export interface RedactionBox {
  id: string;
  pageIndex: number;
  x: number; // normalized [0..1]
  y: number; // normalized [0..1]
  w: number; // normalized [0..1]
  h: number; // normalized [0..1]
}

export async function exportSignedPdf(
  file: File,
  signatures: PlacedSignature[]
): Promise<Blob> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const pdfDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();

  const embeddedCache = new Map<string, Awaited<ReturnType<typeof pdfDoc.embedPng>>>();

  for (const sig of signatures) {
    const page = pages[sig.pageIndex];
    if (!page) continue;

    let embedded = embeddedCache.get(sig.dataUrl);
    if (!embedded) {
      const res = await fetch(sig.dataUrl);
      const bytes = new Uint8Array(await res.arrayBuffer());
      embedded = await pdfDoc.embedPng(bytes);
      embeddedCache.set(sig.dataUrl, embedded);
    }

    const { width, height } = page.getSize();
    const drawW = width * sig.widthRatio;
    const drawH = (embedded.height / embedded.width) * drawW;

    page.drawImage(embedded, {
      x: sig.x * width - drawW / 2,
      y: height - sig.y * height - drawH / 2,
      width: drawW,
      height: drawH,
    });
  }

  const outBytes = await pdfDoc.save({ useObjectStreams: true });
  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
}

/**
 * Physically destroys underlying text/images inside redaction boxes by rasterizing
 * redacted pages at 2.0x resolution with solid black masks burned in.
 */
export async function exportRedactedPdf(
  file: File,
  redactions: RedactionBox[]
): Promise<Blob> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const srcDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
  const loadingTask = pdfjsLib.getDocument({ data: rawBytes.slice() });
  const pdfJsDoc = await loadingTask.promise;

  const byPage = new Map<number, RedactionBox[]>();
  for (const r of redactions) {
    const list = byPage.get(r.pageIndex) ?? [];
    list.push(r);
    byPage.set(r.pageIndex, list);
  }

  const outDoc = await PDFDocument.create();

  try {
    const total = srcDoc.getPageCount();
    for (let i = 0; i < total; i++) {
      const pageBoxes = byPage.get(i);
      if (!pageBoxes || pageBoxes.length === 0) {
        const [copied] = await outDoc.copyPages(srcDoc, [i]);
        outDoc.addPage(copied);
        continue;
      }

      const page = await pdfJsDoc.getPage(i + 1);
      const baseVp = page.getViewport({ scale: 1 });
      const renderVp = page.getViewport({ scale: 2.0 });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderVp.width));
      canvas.height = Math.max(1, Math.floor(renderVp.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('無法建立 Canvas 繪圖環境');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: renderVp }).promise;

      ctx.fillStyle = '#000000';
      for (const box of pageBoxes) {
        ctx.fillRect(
          box.x * canvas.width,
          box.y * canvas.height,
          box.w * canvas.width,
          box.h * canvas.height
        );
      }

      const jpgBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('塗黑頁面匯出失敗'))),
          'image/jpeg',
          0.9
        );
      });

      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      const embeddedJpg = await outDoc.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
      const newPage = outDoc.addPage([baseVp.width, baseVp.height]);
      newPage.drawImage(embeddedJpg, {
        x: 0,
        y: 0,
        width: baseVp.width,
        height: baseVp.height,
      });
    }
  } finally {
    await loadingTask.destroy();
  }

  const outBytes = await outDoc.save({ useObjectStreams: true });
  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
}
