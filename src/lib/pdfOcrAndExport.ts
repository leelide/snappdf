import { Document, Packer, Paragraph, TextRun } from 'docx';
import * as pdfjsLib from 'pdfjs-dist';
import Tesseract from 'tesseract.js';

export type OcrLanguage = 'chi_tra+eng' | 'chi_tra' | 'eng' | 'jpn';

export interface OcrPageResult {
  pageNumber: number;
  text: string;
}

/**
 * Runs local client-side OCR (via Tesseract.js) across every page of a scanned PDF.
 */
export async function runLocalOcrOnPdf(
  file: File,
  lang: OcrLanguage,
  onProgress?: (statusText: string, percent: number) => void
): Promise<OcrPageResult[]> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: rawBytes });
  const pdf = await loadingTask.promise;

  const results: OcrPageResult[] = [];
  try {
    const total = pdf.numPages;
    for (let i = 1; i <= total; i++) {
      onProgress?.(`正在辨識第 ${i} / ${total} 頁...`, Math.round(((i - 1) / total) * 100));
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('無法建立 Canvas 環境');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;

      const ocr = await Tesseract.recognize(canvas, lang, {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            const overall = Math.round(((i - 1 + m.progress) / total) * 100);
            onProgress?.(`辨識第 ${i} / ${total} 頁 (${Math.round(m.progress * 100)}%)`, overall);
          }
        },
      });

      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      results.push({
        pageNumber: i,
        text: ocr.data.text.trim(),
      });
    }
    onProgress?.('OCR 辨識完成', 100);
  } finally {
    await loadingTask.destroy();
  }

  return results;
}

/**
 * Exports extracted or OCR-recognized page texts into an editable Word (.docx) file.
 */
export async function exportPagesTextToDocx(
  pages: Array<{ pageNumber: number; text: string }>
): Promise<Blob> {
  const children: Paragraph[] = [];

  pages.forEach((p, idx) => {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `— 第 ${p.pageNumber} 頁 —`,
            bold: true,
            size: 24,
          }),
        ],
        spacing: { before: idx === 0 ? 0 : 280, after: 120 },
      })
    );

    const lines = p.text ? p.text.split(/\r?\n/) : ['（本頁無可辨識文字）'];
    lines.forEach((line) => {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: line, size: 22 })],
          spacing: { after: 80 },
        })
      );
    });
  });

  const doc = new Document({
    sections: [{ children }],
  });

  return Packer.toBlob(doc);
}
