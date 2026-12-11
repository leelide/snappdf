import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';

export type ImageMarginMode = 'none' | 'editorial';

/**
 * Converts an ordered list of JPG/PNG files into a single PDF document.
 */
export async function imagesToPdf(
  files: File[],
  marginMode: ImageMarginMode
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();

  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const lower = file.name.toLowerCase();
    const isPng = file.type === 'image/png' || lower.endsWith('.png');
    const isJpg =
      file.type === 'image/jpeg' ||
      file.type === 'image/jpg' ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg');

    let image;
    if (isPng) {
      image = await pdfDoc.embedPng(bytes);
    } else if (isJpg) {
      image = await pdfDoc.embedJpg(bytes);
    } else {
      // Fallback: decode any browser-supported image (e.g. WebP) via Canvas -> PNG
      const bmp = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(bmp, 0, 0);
      bmp.close();
      const pngBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('圖片轉換失敗'))), 'image/png');
      });
      canvas.width = 0;
      canvas.height = 0;
      image = await pdfDoc.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
    }

    if (marginMode === 'none') {
      const page = pdfDoc.addPage([image.width, image.height]);
      page.drawImage(image, {
        x: 0,
        y: 0,
        width: image.width,
        height: image.height,
      });
    } else {
      // Editorial A4-like proportion with refined white passe-partout margin
      const A4_W = 595.28;
      const A4_H = 841.89;
      const isLandscape = image.width > image.height;
      const pageW = isLandscape ? A4_H : A4_W;
      const pageH = isLandscape ? A4_W : A4_H;
      const margin = 42;
      const maxW = pageW - margin * 2;
      const maxH = pageH - margin * 2;
      const ratio = Math.min(maxW / image.width, maxH / image.height);
      const drawW = image.width * ratio;
      const drawH = image.height * ratio;

      const page = pdfDoc.addPage([pageW, pageH]);
      page.drawImage(image, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  const outBytes = await pdfDoc.save({ useObjectStreams: true });
  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
}

export interface RenderedPdfPageImage {
  pageNumber: number;
  blob: Blob;
  previewUrl: string;
  filename: string;
}

/**
 * Renders every page of a PDF to PNG or JPEG images.
 */
export async function pdfToImages(
  file: File,
  format: 'png' | 'jpeg',
  scale = 2.0,
  onProgress?: (current: number, total: number) => void
): Promise<RenderedPdfPageImage[]> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: rawBytes });
  const pdf = await loadingTask.promise;

  const baseName = file.name.replace(/\.pdf$/i, '');
  const results: RenderedPdfPageImage[] = [];

  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(i, pdf.numPages);
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('無法建立 Canvas 環境');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;

      const mime = format === 'png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('匯出圖片失敗'))),
          mime,
          format === 'jpeg' ? 0.92 : undefined
        );
      });

      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      const previewUrl = URL.createObjectURL(blob);
      results.push({
        pageNumber: i,
        blob,
        previewUrl,
        filename: `${baseName}_page_${String(i).padStart(2, '0')}.${format === 'png' ? 'png' : 'jpg'}`,
      });
    }
  } finally {
    await loadingTask.destroy();
  }

  return results;
}
