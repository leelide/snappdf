import { BlendMode, degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export type WatermarkPosition = 'diagonal' | 'center' | 'footer';
export type PageNumberPosition = 'none' | 'bottom-center' | 'bottom-right' | 'top-right';

export interface WatermarkOptions {
  text: string;
  opacity: number; // 0.05 - 0.8
  fontSize: number; // 18 - 72
  colorHex: string;
  position: WatermarkPosition;
  pageNumberPos: PageNumberPosition;
  headerText?: string;
  footerText?: string;
  bgColorHex?: string; // '' or 'none' for transparent
  logoFile?: File | null;
  logoScale?: number; // 0.1 - 0.6 of page width
  logoOpacity?: number;
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

/**
 * Renders text to a high-DPI transparent PNG using browser Canvas
 * so CJK, English, and editorial serif fonts render crisply without bundling huge font files.
 */
async function renderTextPng(
  text: string,
  fontSize: number,
  colorHex: string
): Promise<{ pngBytes: Uint8Array; width: number; height: number }> {
  const scale = 2;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('無法建立 Canvas 繪圖環境');
  }

  const fontSpec = `500 ${fontSize * scale}px "Noto Sans TC", "Noto Serif TC", sans-serif`;
  ctx.font = fontSpec;
  const metrics = ctx.measureText(text);
  const textWidth = Math.ceil(metrics.width) + 20 * scale;
  const textHeight = Math.ceil(fontSize * scale * 1.45);

  canvas.width = Math.max(10, textWidth);
  canvas.height = Math.max(10, textHeight);

  ctx.font = fontSpec;
  ctx.fillStyle = colorHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (!b) reject(new Error('文字圖片產生失敗'));
      else resolve(b);
    }, 'image/png');
  });

  const pngBytes = new Uint8Array(await blob.arrayBuffer());
  const logicalW = canvas.width / scale;
  const logicalH = canvas.height / scale;
  canvas.width = 0;
  canvas.height = 0;

  return { pngBytes, width: logicalW, height: logicalH };
}

export async function applyWatermarkAndPageNumbers(
  file: File,
  options: WatermarkOptions
): Promise<Blob> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const pdfDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;

  let embeddedWatermark: Awaited<ReturnType<typeof pdfDoc.embedPng>> | null = null;
  let wmWidth = 0;
  let wmHeight = 0;

  const trimmedText = options.text.trim();
  if (trimmedText.length > 0) {
    const { pngBytes, width, height } = await renderTextPng(
      trimmedText,
      options.fontSize,
      options.colorHex
    );
    embeddedWatermark = await pdfDoc.embedPng(pngBytes);
    wmWidth = width;
    wmHeight = height;
  }

  let embeddedHeader: Awaited<ReturnType<typeof pdfDoc.embedPng>> | null = null;
  let hdrW = 0;
  let hdrH = 0;
  if (options.headerText?.trim()) {
    const res = await renderTextPng(options.headerText.trim(), 10, '#44403C');
    embeddedHeader = await pdfDoc.embedPng(res.pngBytes);
    hdrW = res.width;
    hdrH = res.height;
  }

  let embeddedFooter: Awaited<ReturnType<typeof pdfDoc.embedPng>> | null = null;
  let ftrW = 0;
  let ftrH = 0;
  if (options.footerText?.trim()) {
    const res = await renderTextPng(options.footerText.trim(), 10, '#44403C');
    embeddedFooter = await pdfDoc.embedPng(res.pngBytes);
    ftrW = res.width;
    ftrH = res.height;
  }

  let embeddedLogo: Awaited<ReturnType<typeof pdfDoc.embedPng>> | null = null;
  if (options.logoFile) {
    const logoBytes = new Uint8Array(await options.logoFile.arrayBuffer());
    const lower = options.logoFile.name.toLowerCase();
    if (options.logoFile.type === 'image/png' || lower.endsWith('.png')) {
      embeddedLogo = await pdfDoc.embedPng(logoBytes);
    } else {
      embeddedLogo = await pdfDoc.embedJpg(logoBytes);
    }
  }

  const helvetica =
    options.pageNumberPos !== 'none'
      ? await pdfDoc.embedFont(StandardFonts.TimesRoman)
      : null;

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();

    // Optional background tint using Multiply blend so dark text remains sharp
    if (options.bgColorHex && options.bgColorHex !== 'none') {
      page.drawRectangle({
        x: 0,
        y: 0,
        width,
        height,
        color: hexToRgb(options.bgColorHex),
        blendMode: BlendMode.Multiply,
      });
    }

    // Optional Logo Watermark
    if (embeddedLogo) {
      const targetW = width * (options.logoScale ?? 0.25);
      const targetH = (embeddedLogo.height / embeddedLogo.width) * targetW;
      page.drawImage(embeddedLogo, {
        x: (width - targetW) / 2,
        y: (height - targetH) / 2,
        width: targetW,
        height: targetH,
        opacity: options.logoOpacity ?? 0.2,
      });
    }

    // Optional Text Watermark
    if (embeddedWatermark) {
      if (options.position === 'diagonal') {
        const angleRad = Math.PI / 4;
        const cos = Math.cos(angleRad);
        const sin = Math.sin(angleRad);
        const x = width / 2 - (wmWidth * cos - wmHeight * sin) / 2;
        const y = height / 2 - (wmWidth * sin + wmHeight * cos) / 2;
        page.drawImage(embeddedWatermark, {
          x,
          y,
          width: wmWidth,
          height: wmHeight,
          rotate: degrees(45),
          opacity: options.opacity,
        });
      } else if (options.position === 'center') {
        page.drawImage(embeddedWatermark, {
          x: (width - wmWidth) / 2,
          y: (height - wmHeight) / 2,
          width: wmWidth,
          height: wmHeight,
          opacity: options.opacity,
        });
      } else {
        page.drawImage(embeddedWatermark, {
          x: (width - wmWidth) / 2,
          y: 28,
          width: wmWidth,
          height: wmHeight,
          opacity: options.opacity,
        });
      }
    }

    // Optional Header & Footer
    if (embeddedHeader) {
      page.drawImage(embeddedHeader, {
        x: (width - hdrW) / 2,
        y: height - hdrH - 18,
        width: hdrW,
        height: hdrH,
        opacity: 0.85,
      });
    }
    if (embeddedFooter) {
      page.drawImage(embeddedFooter, {
        x: 28,
        y: 20,
        width: ftrW,
        height: ftrH,
        opacity: 0.85,
      });
    }

    if (helvetica && options.pageNumberPos !== 'none') {
      const label = `${idx + 1} / ${totalPages}`;
      const fontSize = 10;
      const textWidth = helvetica.widthOfTextAtSize(label, fontSize);
      const margin = 24;
      let x = (width - textWidth) / 2;
      let y = margin;

      if (options.pageNumberPos === 'bottom-right') {
        x = width - textWidth - margin;
        y = margin;
      } else if (options.pageNumberPos === 'top-right') {
        x = width - textWidth - margin;
        y = height - margin - fontSize;
      }

      page.drawText(label, {
        x,
        y,
        size: fontSize,
        font: helvetica,
        color: rgb(0.35, 0.33, 0.3),
      });
    }
  });

  const outBytes = await pdfDoc.save({ useObjectStreams: true });
  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
}
