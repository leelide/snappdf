import { Document, Packer, Paragraph, TextRun } from 'docx';
import * as pdfjsLib from 'pdfjs-dist';
import Tesseract from 'tesseract.js';
import { getMuPdf, graftOverlayOnPage } from './mupdfHelper';

export type OcrLanguage = 'chi_tra+eng' | 'chi_tra' | 'eng' | 'jpn';

export interface OcrWordBox {
  text: string;
  nx0: number; // normalized [0..1]
  ny0: number;
  nx1: number;
  ny1: number;
}

export interface OcrPageResult {
  pageNumber: number;
  text: string;
  words?: OcrWordBox[];
}

/**
 * Runs local client-side OCR (via Tesseract.js) across every page of a scanned PDF,
 * capturing both full text and normalized word bounding boxes for searchable PDF export.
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
  let activePageIdx = 0;
  let totalPages = 1;

  const worker = await Tesseract.createWorker(lang, undefined, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        const overall = Math.round(((activePageIdx + m.progress) / totalPages) * 100);
        onProgress?.(
          `辨識第 ${activePageIdx + 1} / ${totalPages} 頁 (${Math.round(m.progress * 100)}%)`,
          overall
        );
      }
    },
  });

  try {
    totalPages = Math.max(1, pdf.numPages);
    for (let i = 1; i <= pdf.numPages; i++) {
      activePageIdx = i - 1;
      onProgress?.(
        `正在辨識第 ${i} / ${pdf.numPages} 頁...`,
        Math.round(((i - 1) / pdf.numPages) * 100)
      );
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

      const ocr = await worker.recognize(canvas, undefined, {
        text: true,
        blocks: true,
      });

      const words: OcrWordBox[] = [];
      const cw = canvas.width || 1;
      const ch = canvas.height || 1;

      if (ocr.data.blocks) {
        for (const block of ocr.data.blocks) {
          for (const para of block.paragraphs) {
            for (const line of para.lines) {
              for (const w of line.words) {
                const txt = w.text.trim();
                if (!txt) continue;
                words.push({
                  text: txt,
                  nx0: Math.max(0, Math.min(1, w.bbox.x0 / cw)),
                  ny0: Math.max(0, Math.min(1, w.bbox.y0 / ch)),
                  nx1: Math.max(0, Math.min(1, w.bbox.x1 / cw)),
                  ny1: Math.max(0, Math.min(1, w.bbox.y1 / ch)),
                });
              }
            }
          }
        }
      }

      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      results.push({
        pageNumber: i,
        text: ocr.data.text.trim(),
        words,
      });
    }
    onProgress?.('OCR 辨識完成', 100);
  } finally {
    await worker.terminate();
    await loadingTask.destroy();
  }

  return results;
}

/**
 * Embeds OCR-recognized words as an invisible searchable text layer directly into the PDF,
 * preserving the scanned page imagery while enabling Ctrl+F, selection, and translation.
 */
export async function exportSearchableOcrPdf(
  file: File,
  ocrPages: OcrPageResult[],
  onProgress?: (statusText: string, percent: number) => void
): Promise<Blob> {
  onProgress?.('正在載入 MuPDF 核心引擎...', 10);
  const mupdf = await getMuPdf();
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const doc = mupdf.Document.openDocument(rawBytes, 'application/pdf').asPDF();
  if (!doc) {
    throw new Error('無法以 PDF 模式開啟此檔案');
  }

  const cjkFont = new mupdf.Font('zh-Hant');
  const byPageNum = new Map<number, OcrPageResult>();
  for (const p of ocrPages) {
    byPageNum.set(p.pageNumber, p);
  }

  const total = doc.countPages();
  for (let i = 0; i < total; i++) {
    onProgress?.(
      `正在寫入可搜尋文字層第 ${i + 1} / ${total} 頁...`,
      15 + Math.round(((i + 1) / Math.max(1, total)) * 75)
    );
    const ocrPage = byPageNum.get(i + 1);
    if (!ocrPage) continue;

    const words =
      ocrPage.words && ocrPage.words.length > 0
        ? ocrPage.words
        : ocrPage.text
          ? [{ text: ocrPage.text, nx0: 0.05, ny0: 0.05, nx1: 0.95, ny1: 0.12 }]
          : [];
    if (words.length === 0) continue;

    const page = doc.loadPage(i);
    const bounds = page.getBounds();
    const visW = Math.max(1, bounds[2] - bounds[0]);
    const visH = Math.max(1, bounds[3] - bounds[1]);

    const ovBuf = new mupdf.Buffer();
    const writer = new mupdf.DocumentWriter(ovBuf, 'pdf', '');
    const dev = writer.beginPage([0, 0, visW, visH]);

    for (const w of words) {
      const boxW = Math.max(4, (w.nx1 - w.nx0) * visW);
      const boxH = Math.max(6, (w.ny1 - w.ny0) * visH);
      const fontSize = Math.max(6, Math.min(48, boxH * 0.85));
      const x = w.nx0 * visW;
      const baselineY = w.ny0 * visH + boxH * 0.82;

      const textObj = new mupdf.Text();
      // Compute horizontal scaling so the invisible text width matches the recognized word bbox
      let naturalW = 0;
      for (const ch of Array.from(w.text)) {
        const gid = cjkFont.encodeCharacter(ch);
        naturalW += cjkFont.advanceGlyph(gid, 0) * fontSize;
      }
      const scaleX =
        naturalW > 0 ? Math.max(0.3, Math.min(2.2, boxW / naturalW)) * fontSize : fontSize;

      textObj.showString(cjkFont, [scaleX, 0, 0, fontSize, x, baselineY], `${w.text} `);
      dev.ignoreText(textObj, mupdf.Matrix.identity);
    }

    writer.endPage();
    writer.close();

    const ovDoc = mupdf.Document.openDocument(
      ovBuf.asUint8Array(),
      'application/pdf'
    ).asPDF();
    if (ovDoc) {
      graftOverlayOnPage(mupdf, doc, i, ovDoc, `SnapOcr${i}`);
    }
  }

  onProgress?.('正在精簡字型子集與壓縮輸出...', 94);
  doc.subsetFonts();
  const outBytes = doc.saveToBuffer('compress,garbage').asUint8Array();
  onProgress?.('雙層可搜尋 PDF 已就緒', 100);
  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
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
