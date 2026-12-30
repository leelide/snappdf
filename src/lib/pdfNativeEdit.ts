import type * as MuPdfModule from 'mupdf';
import { getMuPdf, graftOverlayOnPage, hexToRgbUnit } from './mupdfHelper';

export interface NativeTextBlockItem {
  id: string;
  pageIndex: number;
  // Normalized [0..1] visual bbox (top-left origin)
  x: number;
  y: number;
  w: number;
  h: number;
  originalText: string;
  editedText: string;
  fontSize: number;
  colorHex: string;
  deleted: boolean;
  isNew?: boolean;
}

export interface NativeImageBlockItem {
  id: string;
  pageIndex: number;
  x: number;
  y: number;
  w: number;
  h: number;
  pixelWidth: number;
  pixelHeight: number;
  replacementBytes?: Uint8Array;
  replacementPreviewUrl?: string;
  replacementName?: string;
  deleted: boolean;
  isNew?: boolean;
}

function rgbColorToHex(color: MuPdfModule.Color | undefined): string {
  if (!color) return '#111827';
  let r = 0;
  let g = 0;
  let b = 0;
  if (color.length === 1) {
    r = g = b = Math.round(color[0] * 255);
  } else {
    r = Math.round((color[0] ?? 0) * 255);
    g = Math.round((color[1] ?? 0) * 255);
    b = Math.round((color[2] ?? 0) * 255);
  }
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Extracts editable native text blocks and embedded image blocks from a specific PDF page using MuPDF.
 */
export async function extractNativeEditablePage(
  file: File,
  pageIndex: number
): Promise<{
  textBlocks: NativeTextBlockItem[];
  imageBlocks: NativeImageBlockItem[];
}> {
  const mupdf = await getMuPdf();
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const doc = mupdf.Document.openDocument(rawBytes, 'application/pdf').asPDF();
  if (!doc || pageIndex < 0 || pageIndex >= doc.countPages()) {
    return { textBlocks: [], imageBlocks: [] };
  }

  const page = doc.loadPage(pageIndex);
  const bounds = page.getBounds();
  const visW = Math.max(1, bounds[2] - bounds[0]);
  const visH = Math.max(1, bounds[3] - bounds[1]);

  const stext = page.toStructuredText({});
  const textBlocks: NativeTextBlockItem[] = [];
  const imageBlocks: NativeImageBlockItem[] = [];

  let curBlockRect: MuPdfModule.Rect | null = null;
  let curLines: string[] = [];
  let curLineChars: string[] = [];
  let curFontSize = 12;
  let curColorHex = '#111827';
  let capturedStyle = false;
  let blockSeq = 0;
  let imgSeq = 0;

  stext.walk({
    onImageBlock(bbox, _transform, image) {
      const nx = Math.max(0, Math.min(1, (bbox[0] - bounds[0]) / visW));
      const ny = Math.max(0, Math.min(1, (bbox[1] - bounds[1]) / visH));
      const nw = Math.max(0.02, Math.min(1 - nx, (bbox[2] - bbox[0]) / visW));
      const nh = Math.max(0.02, Math.min(1 - ny, (bbox[3] - bbox[1]) / visH));
      imgSeq += 1;
      imageBlocks.push({
        id: `nat-img-${pageIndex}-${imgSeq}`,
        pageIndex,
        x: nx,
        y: ny,
        w: nw,
        h: nh,
        pixelWidth: image.getWidth(),
        pixelHeight: image.getHeight(),
        deleted: false,
      });
    },
    beginTextBlock(bbox) {
      curBlockRect = bbox;
      curLines = [];
      curLineChars = [];
      curFontSize = 12;
      curColorHex = '#111827';
      capturedStyle = false;
    },
    beginLine() {
      curLineChars = [];
    },
    onChar(c, _origin, _font, size, _quad, color) {
      curLineChars.push(c);
      if (!capturedStyle && c.trim()) {
        curFontSize = Math.max(6, Math.min(72, Math.round(size)));
        curColorHex = rgbColorToHex(color);
        capturedStyle = true;
      }
    },
    endLine() {
      const lineText = curLineChars.join('');
      if (lineText.trim()) {
        curLines.push(lineText);
      }
    },
    endTextBlock() {
      if (!curBlockRect) return;
      const fullText = curLines.join('\n').trim();
      if (!fullText) return;
      const nx = Math.max(0, Math.min(1, (curBlockRect[0] - bounds[0]) / visW));
      const ny = Math.max(0, Math.min(1, (curBlockRect[1] - bounds[1]) / visH));
      const nw = Math.max(0.02, Math.min(1 - nx, (curBlockRect[2] - curBlockRect[0]) / visW));
      const nh = Math.max(0.016, Math.min(1 - ny, (curBlockRect[3] - curBlockRect[1]) / visH));
      blockSeq += 1;
      textBlocks.push({
        id: `nat-txt-${pageIndex}-${blockSeq}`,
        pageIndex,
        x: nx,
        y: ny,
        w: nw,
        h: nh,
        originalText: fullText,
        editedText: fullText,
        fontSize: curFontSize,
        colorHex: curColorHex,
        deleted: false,
      });
    },
  });

  return { textBlocks, imageBlocks };
}

function wrapTextLinesForWidth(
  font: MuPdfModule.Font,
  text: string,
  fontSize: number,
  maxWidth: number
): string[] {
  const paras = text.split(/\r?\n/);
  const out: string[] = [];
  for (const para of paras) {
    if (!para) {
      out.push('');
      continue;
    }
    let current = '';
    let curW = 0;
    for (const ch of Array.from(para)) {
      const gid = font.encodeCharacter(ch);
      const chW = font.advanceGlyph(gid, 0) * fontSize;
      if (maxWidth > 20 && curW + chW > maxWidth && current.length > 0) {
        out.push(current);
        current = ch;
        curW = chW;
      } else {
        current += ch;
        curW += chW;
      }
    }
    if (current) out.push(current);
  }
  return out.length > 0 ? out : [''];
}

/**
 * Applies physical content-stream redactions (removing original text/images without black boxes)
 * and grafts updated text and replacement/inserted images onto the PDF via MuPDF.
 */
export async function exportNativeEditedPdf(
  file: File,
  textBlocks: NativeTextBlockItem[],
  imageBlocks: NativeImageBlockItem[],
  onProgress?: (msg: string) => void
): Promise<Blob> {
  onProgress?.('正在載入 MuPDF 核心處理原頁內容...');
  const mupdf = await getMuPdf();
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const doc = mupdf.Document.openDocument(rawBytes, 'application/pdf').asPDF();
  if (!doc) {
    throw new Error('無法以 PDF 模式開啟檔案');
  }

  const cjkFont = new mupdf.Font('zh-Hant');

  const changedTexts = textBlocks.filter(
    (t) => t.isNew ? !t.deleted && t.editedText.trim() : t.deleted || t.editedText !== t.originalText
  );
  const changedImages = imageBlocks.filter(
    (img) => img.isNew ? !img.deleted && Boolean(img.replacementBytes) : img.deleted || Boolean(img.replacementBytes)
  );

  const affectedPages = new Set<number>();
  changedTexts.forEach((t) => affectedPages.add(t.pageIndex));
  changedImages.forEach((im) => affectedPages.add(im.pageIndex));

  for (const pageIdx of affectedPages) {
    if (pageIdx < 0 || pageIdx >= doc.countPages()) continue;
    onProgress?.(`正在更新第 ${pageIdx + 1} 頁內容流...`);

    const page = doc.loadPage(pageIdx) as MuPdfModule.PDFPage;
    const bounds = page.getBounds();
    const visW = Math.max(1, bounds[2] - bounds[0]);
    const visH = Math.max(1, bounds[3] - bounds[1]);

    const pageTextEdits = changedTexts.filter((t) => t.pageIndex === pageIdx);
    const pageImageEdits = changedImages.filter((im) => im.pageIndex === pageIdx);

    // 1. Physically remove modified/deleted original text blocks (preserve background images/vectors)
    const textsToRedact = pageTextEdits.filter((t) => !t.isNew);
    if (textsToRedact.length > 0) {
      for (const t of textsToRedact) {
        const annot = page.createAnnotation('Redact');
        annot.setRect([
          bounds[0] + t.x * visW - 1,
          bounds[1] + t.y * visH - 1,
          bounds[0] + (t.x + t.w) * visW + 1,
          bounds[1] + (t.y + t.h) * visH + 1,
        ]);
        annot.update();
      }
      page.applyRedactions(
        false,
        mupdf.PDFPage.REDACT_IMAGE_NONE,
        mupdf.PDFPage.REDACT_LINE_ART_NONE,
        mupdf.PDFPage.REDACT_TEXT_REMOVE
      );
    }

    // 2. Physically remove replaced/deleted original images (preserve text)
    const imgsToRedact = pageImageEdits.filter((im) => !im.isNew);
    if (imgsToRedact.length > 0) {
      for (const im of imgsToRedact) {
        const annot = page.createAnnotation('Redact');
        annot.setRect([
          bounds[0] + im.x * visW,
          bounds[1] + im.y * visH,
          bounds[0] + (im.x + im.w) * visW,
          bounds[1] + (im.y + im.h) * visH,
        ]);
        annot.update();
      }
      page.applyRedactions(
        false,
        mupdf.PDFPage.REDACT_IMAGE_REMOVE,
        mupdf.PDFPage.REDACT_LINE_ART_NONE,
        mupdf.PDFPage.REDACT_TEXT_NONE
      );
    }

    // 3. Draw replacement/new text & replacement/new images via DocumentWriter and graft onto page
    const textsToDraw = pageTextEdits.filter((t) => !t.deleted && t.editedText.trim().length > 0);
    const imgsToDraw = pageImageEdits.filter((im) => !im.deleted && im.replacementBytes);

    if (textsToDraw.length > 0 || imgsToDraw.length > 0) {
      const ovBuf = new mupdf.Buffer();
      const writer = new mupdf.DocumentWriter(ovBuf, 'pdf', '');
      const dev = writer.beginPage([0, 0, visW, visH]);

      for (const im of imgsToDraw) {
        if (!im.replacementBytes) continue;
        const muImg = new mupdf.Image(im.replacementBytes);
        const drawX = im.x * visW;
        const drawY = im.y * visH;
        const drawW = im.w * visW;
        const drawH = im.h * visH;
        dev.fillImage(muImg, [drawW, 0, 0, drawH, drawX, drawY], 1);
      }

      for (const t of textsToDraw) {
        const boxW = Math.max(24, t.w * visW);
        const lines = wrapTextLinesForWidth(cjkFont, t.editedText, t.fontSize, boxW);
        const lineHeight = t.fontSize * 1.32;
        const rgbUnit = hexToRgbUnit(t.colorHex);
        const textObj = new mupdf.Text();

        lines.forEach((line, lineIdx) => {
          const baselineY = t.y * visH + t.fontSize * 0.92 + lineIdx * lineHeight;
          textObj.showString(
            cjkFont,
            [t.fontSize, 0, 0, t.fontSize, t.x * visW, baselineY],
            line
          );
        });

        dev.fillText(textObj, mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, rgbUnit, 1);
      }

      writer.endPage();
      writer.close();

      const ovDoc = mupdf.Document.openDocument(
        ovBuf.asUint8Array(),
        'application/pdf'
      ).asPDF();
      if (ovDoc) {
        graftOverlayOnPage(mupdf, doc, pageIdx, ovDoc, `SnapNat${pageIdx}`);
      }
    }
  }

  onProgress?.('正在精簡字型與打包儲存...');
  doc.subsetFonts();
  const outBytes = doc.saveToBuffer('compress,garbage').asUint8Array();
  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
}
