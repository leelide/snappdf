import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface RasterCompressOptions {
  file: File;
  scale: number;
  jpegQuality: number;
  onProgress?: (progress: number, statusText: string) => void;
  signal?: AbortSignal;
}

function canvasToJpegBytes(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('無法將頁面轉換為 JPEG'));
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Compresses a PDF by rendering each page to a JPEG image via pdf.js and
 * rebuilding a compact PDF with pdf-lib. Best for scanned documents and image-heavy slides.
 */
export async function compressWithRaster({
  file,
  scale,
  jpegQuality,
  onProgress,
  signal,
}: RasterCompressOptions): Promise<Blob> {
  if (signal?.aborted) {
    throw new DOMException('已取消壓縮', 'AbortError');
  }

  onProgress?.(5, '讀取 PDF 結構中...');
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: rawBytes });
  const srcPdf = await loadingTask.promise;

  try {
    const totalPages = srcPdf.numPages;
    const outPdf = await PDFDocument.create();

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      if (signal?.aborted) {
        throw new DOMException('已取消壓縮', 'AbortError');
      }

      const pct = Math.round(5 + ((pageNum - 1) / totalPages) * 88);
      onProgress?.(pct, `正在轉圖壓縮第 ${pageNum} / ${totalPages} 頁...`);

      const page = await srcPdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const renderViewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderViewport.width));
      canvas.height = Math.max(1, Math.floor(renderViewport.height));

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        throw new Error('瀏覽器無法建立 Canvas 2D 繪圖環境');
      }

      // Fill white background so transparent PDFs don't turn black in JPEG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport: renderViewport,
      }).promise;

      const jpgBytes = await canvasToJpegBytes(canvas, jpegQuality);

      // Release canvas backing store immediately to prevent mobile OOM
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      const embeddedJpg = await outPdf.embedJpg(jpgBytes);
      const outPage = outPdf.addPage([baseViewport.width, baseViewport.height]);
      outPage.drawImage(embeddedJpg, {
        x: 0,
        y: 0,
        width: baseViewport.width,
        height: baseViewport.height,
      });
    }

    onProgress?.(96, '封裝輸出 PDF...');
    const outBytes = await outPdf.save({ useObjectStreams: true });
    return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
  } finally {
    await loadingTask.destroy();
  }
}
