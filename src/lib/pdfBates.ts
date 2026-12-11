import JSZip from 'jszip';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export type BatesPosition = 'top-right' | 'bottom-right' | 'bottom-left' | 'bottom-center';

export interface BatesOptions {
  prefix: string;
  suffix: string;
  startNumber: number;
  digits: number; // e.g. 4 -> 0001
  fontSize: number;
  position: BatesPosition;
  colorHex: string;
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(r, g, b);
}

/**
 * Applies continuous Bates numbering across one or multiple PDF files.
 * Returns a single PDF Blob when 1 file is provided, or a ZIP Blob when multiple files are provided.
 */
export async function applyBatesNumbering(
  files: File[],
  options: BatesOptions
): Promise<{ blob: Blob; filename: string }> {
  let counter = Math.max(0, Math.floor(options.startNumber));
  const color = hexToRgb(options.colorHex || '#171614');
  const results: Array<{ name: string; bytes: Uint8Array }> = [];

  for (const file of files) {
    const rawBytes = new Uint8Array(await file.arrayBuffer());
    const pdfDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
    const font = await pdfDoc.embedFont(StandardFonts.CourierBold);
    const pages = pdfDoc.getPages();

    for (const page of pages) {
      const code = `${options.prefix}${String(counter).padStart(options.digits, '0')}${options.suffix}`;
      counter += 1;

      const { width, height } = page.getSize();
      const textWidth = font.widthOfTextAtSize(code, options.fontSize);
      const margin = 26;

      let x = width - textWidth - margin;
      let y = margin;

      if (options.position === 'top-right') {
        x = width - textWidth - margin;
        y = height - margin - options.fontSize;
      } else if (options.position === 'bottom-left') {
        x = margin;
        y = margin;
      } else if (options.position === 'bottom-center') {
        x = (width - textWidth) / 2;
        y = margin;
      }

      page.drawText(code, {
        x,
        y,
        size: options.fontSize,
        font,
        color,
      });
    }

    const outBytes = await pdfDoc.save({ useObjectStreams: true });
    const baseName = file.name.replace(/\.pdf$/i, '');
    results.push({ name: `${baseName}_bates.pdf`, bytes: outBytes });
  }

  if (results.length === 1) {
    return {
      blob: new Blob([results[0].bytes.slice().buffer], { type: 'application/pdf' }),
      filename: results[0].name,
    };
  }

  const zip = new JSZip();
  for (const item of results) {
    zip.file(item.name, item.bytes);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return {
    blob: zipBlob,
    filename: 'bates_numbered_pdfs.zip',
  };
}
