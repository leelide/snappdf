import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';

const MM_TO_PT = 72 / 25.4;

export interface CropMarginsMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Crops the CropBox of all pages (or a specific 0-based page index) by margins in millimeters.
 */
export async function cropPdfPages(
  file: File,
  marginsMm: CropMarginsMm,
  onlyPageIndex?: number
): Promise<Blob> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const pdfDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();

  const topPt = Math.max(0, marginsMm.top) * MM_TO_PT;
  const rightPt = Math.max(0, marginsMm.right) * MM_TO_PT;
  const bottomPt = Math.max(0, marginsMm.bottom) * MM_TO_PT;
  const leftPt = Math.max(0, marginsMm.left) * MM_TO_PT;

  pages.forEach((page, idx) => {
    if (onlyPageIndex !== undefined && idx !== onlyPageIndex) return;
    const box = page.getCropBox();
    const newWidth = Math.max(36, box.width - leftPt - rightPt);
    const newHeight = Math.max(36, box.height - topPt - bottomPt);
    page.setCropBox(box.x + leftPt, box.y + bottomPt, newWidth, newHeight);
  });

  const outBytes = await pdfDoc.save({ useObjectStreams: true });
  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
}

/**
 * Splits a PDF into multiple smaller PDFs every N pages and bundles them into a ZIP file.
 */
export async function splitPdfByPageCount(
  file: File,
  pagesPerFile: number
): Promise<{ blob: Blob; filename: string; partCount: number }> {
  const chunk = Math.max(1, Math.floor(pagesPerFile));
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const srcDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();
  const baseName = file.name.replace(/\.pdf$/i, '');

  const zip = new JSZip();
  let partIdx = 1;

  for (let start = 0; start < totalPages; start += chunk) {
    const end = Math.min(totalPages, start + chunk);
    const indices = Array.from({ length: end - start }, (_, k) => start + k);
    const partDoc = await PDFDocument.create();
    const copied = await partDoc.copyPages(srcDoc, indices);
    copied.forEach((p) => partDoc.addPage(p));
    const partBytes = await partDoc.save({ useObjectStreams: true });
    zip.file(`${baseName}_part${String(partIdx).padStart(2, '0')}.pdf`, partBytes);
    partIdx += 1;
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return {
    blob: zipBlob,
    filename: `${baseName}_split.zip`,
    partCount: partIdx - 1,
  };
}
