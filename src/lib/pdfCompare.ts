import * as pdfjsLib from 'pdfjs-dist';

export interface ComparedPageResult {
  pageNumber: number;
  imgAUrl: string;
  imgBUrl: string;
  diffOverlayUrl: string;
  changedPercent: number;
}

/**
 * Compares two PDF files page-by-page at 1.3x resolution and highlights visual differences.
 */
export async function compareTwoPdfs(
  fileA: File,
  fileB: File,
  onProgress?: (curr: number, total: number) => void
): Promise<ComparedPageResult[]> {
  const [bytesA, bytesB] = await Promise.all([
    fileA.arrayBuffer().then((b) => new Uint8Array(b)),
    fileB.arrayBuffer().then((b) => new Uint8Array(b)),
  ]);

  const taskA = pdfjsLib.getDocument({ data: bytesA });
  const taskB = pdfjsLib.getDocument({ data: bytesB });
  const [pdfA, pdfB] = await Promise.all([taskA.promise, taskB.promise]);

  const totalPages = Math.max(pdfA.numPages, pdfB.numPages);
  const results: ComparedPageResult[] = [];

  try {
    for (let i = 1; i <= totalPages; i++) {
      onProgress?.(i, totalPages);

      const scale = 1.3;
      const renderPage = async (pdf: pdfjsLib.PDFDocumentProxy, pageNum: number) => {
        if (pageNum > pdf.numPages) return null;
        const page = await pdf.getPage(pageNum);
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
        }
        page.cleanup();
        return canvas;
      };

      const [cA, cB] = await Promise.all([renderPage(pdfA, i), renderPage(pdfB, i)]);
      const w = Math.max(cA?.width ?? 1, cB?.width ?? 1);
      const h = Math.max(cA?.height ?? 1, cB?.height ?? 1);

      const normA = document.createElement('canvas');
      normA.width = w;
      normA.height = h;
      const ctxA = normA.getContext('2d')!;
      ctxA.fillStyle = '#ffffff';
      ctxA.fillRect(0, 0, w, h);
      if (cA) ctxA.drawImage(cA, 0, 0);

      const normB = document.createElement('canvas');
      normB.width = w;
      normB.height = h;
      const ctxB = normB.getContext('2d')!;
      ctxB.fillStyle = '#ffffff';
      ctxB.fillRect(0, 0, w, h);
      if (cB) ctxB.drawImage(cB, 0, 0);

      const dataA = ctxA.getImageData(0, 0, w, h);
      const dataB = ctxB.getImageData(0, 0, w, h);

      const diffCanvas = document.createElement('canvas');
      diffCanvas.width = w;
      diffCanvas.height = h;
      const diffCtx = diffCanvas.getContext('2d')!;
      const diffImg = diffCtx.createImageData(w, h);

      let changedPixels = 0;
      const totalPixels = w * h;

      for (let p = 0; p < dataA.data.length; p += 4) {
        const lumA = (dataA.data[p] + dataA.data[p + 1] + dataA.data[p + 2]) / 3;
        const lumB = (dataB.data[p] + dataB.data[p + 1] + dataB.data[p + 2]) / 3;
        const diff = Math.abs(lumA - lumB);

        if (diff > 24) {
          changedPixels += 1;
          if (lumB < lumA) {
            // Added / darkened in V2 -> vivid crimson
            diffImg.data[p] = 220;
            diffImg.data[p + 1] = 38;
            diffImg.data[p + 2] = 38;
            diffImg.data[p + 3] = 255;
          } else {
            // Removed / lightened from V1 -> cyan
            diffImg.data[p] = 14;
            diffImg.data[p + 1] = 165;
            diffImg.data[p + 2] = 233;
            diffImg.data[p + 3] = 255;
          }
        } else {
          // Unchanged -> faded soft grayscale
          const soft = Math.round(255 - (255 - lumB) * 0.28);
          diffImg.data[p] = soft;
          diffImg.data[p + 1] = soft;
          diffImg.data[p + 2] = soft;
          diffImg.data[p + 3] = 255;
        }
      }

      diffCtx.putImageData(diffImg, 0, 0);

      results.push({
        pageNumber: i,
        imgAUrl: normA.toDataURL('image/jpeg', 0.8),
        imgBUrl: normB.toDataURL('image/jpeg', 0.8),
        diffOverlayUrl: diffCanvas.toDataURL('image/png'),
        changedPercent: Number(((changedPixels / totalPixels) * 100).toFixed(2)),
      });

      if (cA) {
        cA.width = 0;
        cA.height = 0;
      }
      if (cB) {
        cB.width = 0;
        cB.height = 0;
      }
      normA.width = 0;
      normA.height = 0;
      normB.width = 0;
      normB.height = 0;
      diffCanvas.width = 0;
      diffCanvas.height = 0;
    }
  } finally {
    await Promise.all([taskA.destroy(), taskB.destroy()]);
  }

  return results;
}
