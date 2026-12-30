import { PDFArray, PDFDocument, PDFName, PDFNumber, PDFString, rgb } from 'pdf-lib';

export type AnnotationKind =
  | 'highlight'
  | 'text'
  | 'arrow'
  | 'cloud'
  | 'stamp'
  | 'pen'
  | 'note'
  | 'link';

export interface PdfLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0.1 - 1.0
}

export const DEFAULT_ANNOTATION_LAYER: PdfLayer = {
  id: 'default-layer',
  name: '預設標註層',
  visible: true,
  locked: false,
  opacity: 1,
};

export interface NoteReply {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface PdfAnnotation {
  id: string;
  pageIndex: number; // 0-based
  layerId?: string;
  kind: AnnotationKind;
  // All coordinates normalized [0..1] relative to page width & height (top-left origin)
  x: number;
  y: number;
  w?: number;
  h?: number;
  x2?: number;
  y2?: number;
  text?: string;
  color: string;
  opacity?: number; // mainly for highlight (default 0.38)
  strokeWidth?: number; // for arrow, cloud & pen (default 2.4)
  // Freehand pen stroke points
  points?: Array<{ x: number; y: number }>;
  // Sticky note replies & status
  replies?: NoteReply[];
  status?: 'open' | 'resolved';
  // Hyperlink target
  linkUrl?: string;
  targetPage?: number; // 1-based page number
  // Refined text box options
  fontSize?: number; // in pt (9..36, default 13)
  bold?: boolean;
  bgColor?: string; // hex or 'transparent'
  bgOpacity?: number; // 0..1
  borderStyle?: 'solid' | 'dashed' | 'none';
  textAlign?: 'left' | 'center' | 'right';
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

function hexToRgbaCss(hex: string, alpha: number): string {
  if (!hex || hex === 'transparent') return 'transparent';
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha))})`;
}

/**
 * Generates SVG path data for a scalloped engineering Revision Cloud around a box.
 */
export function buildRevisionCloudSvgPath(
  x: number,
  y: number,
  w: number,
  h: number
): string {
  const rx = w >= 0 ? x : x + w;
  const ry = h >= 0 ? y : y + h;
  const rw = Math.max(16, Math.abs(w));
  const rh = Math.max(16, Math.abs(h));

  const bump = Math.max(10, Math.min(20, Math.min(rw, rh) / 3));
  const parts: string[] = [`M ${rx} ${ry}`];

  const topSteps = Math.max(2, Math.round(rw / bump));
  const topDx = rw / topSteps;
  for (let i = 0; i < topSteps; i++) {
    const nx = rx + (i + 1) * topDx;
    const cx = rx + (i + 0.5) * topDx;
    parts.push(`Q ${cx} ${ry - topDx * 0.45} ${nx} ${ry}`);
  }

  const rightSteps = Math.max(2, Math.round(rh / bump));
  const rightDy = rh / rightSteps;
  for (let i = 0; i < rightSteps; i++) {
    const ny = ry + (i + 1) * rightDy;
    const cy = ry + (i + 0.5) * rightDy;
    parts.push(`Q ${rx + rw + rightDy * 0.45} ${cy} ${rx + rw} ${ny}`);
  }

  for (let i = topSteps - 1; i >= 0; i--) {
    const nx = rx + i * topDx;
    const cx = rx + (i + 0.5) * topDx;
    parts.push(`Q ${cx} ${ry + rh + topDx * 0.45} ${nx} ${ry + rh}`);
  }

  for (let i = rightSteps - 1; i >= 0; i--) {
    const ny = ry + i * rightDy;
    const cy = ry + (i + 0.5) * rightDy;
    parts.push(`Q ${rx - rightDy * 0.45} ${cy} ${rx} ${ny}`);
  }

  parts.push('Z');
  return parts.join(' ');
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const rawParagraphs = text.split(/\r?\n/);
  if (maxWidth <= 0) return rawParagraphs;

  const lines: string[] = [];
  for (const para of rawParagraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const ch of Array.from(para)) {
      const candidate = current + ch;
      if (ctx.measureText(candidate).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

async function renderOverlayToPng(
  widthPt: number,
  heightPt: number,
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): Promise<Uint8Array> {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(10, Math.round(widthPt * scale));
  canvas.height = Math.max(10, Math.round(heightPt * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('無法建立 Canvas 環境');
  ctx.scale(scale, scale);
  drawFn(ctx, widthPt, heightPt);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('標註渲染失敗'))), 'image/png');
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  canvas.width = 0;
  canvas.height = 0;
  return bytes;
}

/**
 * Burns visible annotations onto the PDF and writes clickable Link / Sticky Note PDF annotations.
 */
export async function exportAnnotatedPdf(
  file: File,
  annotations: PdfAnnotation[],
  layers: PdfLayer[] = [DEFAULT_ANNOTATION_LAYER]
): Promise<Blob> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const pdfDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();

  const layerMap = new Map<string, PdfLayer>();
  for (const layer of layers) {
    layerMap.set(layer.id, layer);
  }

  const visibleAnnotations = annotations.filter((ann) => {
    const layer = layerMap.get(ann.layerId ?? DEFAULT_ANNOTATION_LAYER.id);
    return layer ? layer.visible : true;
  });

  const byPage = new Map<number, PdfAnnotation[]>();
  for (const ann of visibleAnnotations) {
    const list = byPage.get(ann.pageIndex) ?? [];
    list.push(ann);
    byPage.set(ann.pageIndex, list);
  }

  for (const [pageIdx, items] of byPage.entries()) {
    const page = pages[pageIdx];
    if (!page) continue;
    const { width, height } = page.getSize();

    // Draw vector highlights directly
    for (const item of items) {
      if (item.kind === 'highlight') {
        const layerOpacity =
          layerMap.get(item.layerId ?? DEFAULT_ANNOTATION_LAYER.id)?.opacity ?? 1;
        const rw = (item.w ?? 0.2) * width;
        const rh = (item.h ?? 0.04) * height;
        const rx = item.x * width;
        const ry = height - item.y * height - rh;
        page.drawRectangle({
          x: rx,
          y: ry,
          width: rw,
          height: rh,
          color: hexToRgb(item.color || '#FACC15'),
          opacity: Math.min(1, Math.max(0.05, (item.opacity ?? 0.38) * layerOpacity)),
        });
      }

      // Add native PDF Link annotations (/Subtype /Link)
      if (item.kind === 'link') {
        const rw = Math.max(12, (item.w ?? 0.18) * width);
        const rh = Math.max(10, (item.h ?? 0.04) * height);
        const rx = item.x * width;
        const ry = height - item.y * height - rh;

        let annotsArr = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
        if (!annotsArr) {
          annotsArr = pdfDoc.context.obj([]);
          page.node.set(PDFName.of('Annots'), annotsArr);
        }

        if (item.targetPage && item.targetPage >= 1 && item.targetPage <= pages.length) {
          const targetPageRef = pages[item.targetPage - 1].ref;
          const destArray = pdfDoc.context.obj([targetPageRef, PDFName.of('Fit')]);
          const linkDict = pdfDoc.context.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: [rx, ry, rx + rw, ry + rh],
            Border: [0, 0, 0],
            Dest: destArray,
          });
          annotsArr.push(pdfDoc.context.register(linkDict));
        } else if (item.linkUrl?.trim()) {
          const linkDict = pdfDoc.context.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: [rx, ry, rx + rw, ry + rh],
            Border: [0, 0, 0],
            A: {
              Type: 'Action',
              S: 'URI',
              URI: PDFString.of(item.linkUrl.trim()),
            },
          });
          annotsArr.push(pdfDoc.context.register(linkDict));
        }
      }

      // Add native PDF Sticky Note annotation (/Subtype /Text) so PDF readers show the comment thread
      if (item.kind === 'note') {
        const nx = item.x * width;
        const ny = height - item.y * height;
        const replyLines = (item.replies ?? []).map(
          (r) => `[${r.author}]: ${r.text}`
        );
        const fullContent = [
          item.text?.trim() || '便利貼註解',
          item.status === 'resolved' ? '(已解決)' : '',
          ...replyLines,
        ]
          .filter(Boolean)
          .join('\n');

        let annotsArr = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
        if (!annotsArr) {
          annotsArr = pdfDoc.context.obj([]);
          page.node.set(PDFName.of('Annots'), annotsArr);
        }

        const textAnnot = pdfDoc.context.obj({
          Type: 'Annot',
          Subtype: 'Text',
          Rect: [nx - 10, ny - 10, nx + 10, ny + 10],
          Contents: PDFString.of(fullContent),
          Name: PDFName.of('Comment'),
          Open: false,
          F: PDFNumber.of(4),
        });
        annotsArr.push(pdfDoc.context.register(textAnnot));
      }
    }

    // Draw text, arrows, clouds, stamps, pen strokes, link underlines, and note pins via crisp 2x Canvas PNG overlay
    const overlayItems = items.filter((i) => i.kind !== 'highlight');
    if (overlayItems.length > 0) {
      const pngBytes = await renderOverlayToPng(width, height, (ctx, w, h) => {
        for (const item of overlayItems) {
          const layerOpacity =
            layerMap.get(item.layerId ?? DEFAULT_ANNOTATION_LAYER.id)?.opacity ?? 1;
          ctx.save();
          ctx.globalAlpha = layerOpacity;
          ctx.strokeStyle = item.color;
          ctx.fillStyle = item.color;
          ctx.lineWidth = item.strokeWidth ?? 2.2;

          if (item.kind === 'pen' && item.points && item.points.length >= 2) {
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(item.points[0].x * w, item.points[0].y * h);
            for (let i = 1; i < item.points.length; i++) {
              ctx.lineTo(item.points[i].x * w, item.points[i].y * h);
            }
            ctx.stroke();
          } else if (item.kind === 'link') {
            const lx = item.x * w;
            const ly = item.y * h;
            const lw = (item.w ?? 0.18) * w;
            const lh = (item.h ?? 0.04) * h;
            ctx.strokeStyle = item.color || '#2563EB';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(lx, ly + lh);
            ctx.lineTo(lx + lw, ly + lh);
            ctx.stroke();
          } else if (item.kind === 'note') {
            const nx = item.x * w;
            const ny = item.y * h;
            ctx.fillStyle = item.status === 'resolved' ? '#10B981' : item.color || '#F59E0B';
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.roundRect(nx - 10, ny - 10, 20, 20, 4);
            ctx.fill();
            ctx.stroke();
          } else if (item.kind === 'arrow') {
            const x1 = item.x * w;
            const y1 = item.y * h;
            const x2 = (item.x2 ?? item.x + 0.15) * w;
            const y2 = (item.y2 ?? item.y) * h;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            const angle = Math.atan2(y2 - y1, x2 - x1);
            const headLen = 8 + (item.strokeWidth ?? 2.2) * 1.5;
            ctx.beginPath();
            ctx.moveTo(x2, y2);
            ctx.lineTo(
              x2 - headLen * Math.cos(angle - Math.PI / 6),
              y2 - headLen * Math.sin(angle - Math.PI / 6)
            );
            ctx.lineTo(
              x2 - headLen * Math.cos(angle + Math.PI / 6),
              y2 - headLen * Math.sin(angle + Math.PI / 6)
            );
            ctx.closePath();
            ctx.fill();
          } else if (item.kind === 'cloud') {
            const pathStr = buildRevisionCloudSvgPath(
              item.x * w,
              item.y * h,
              (item.w ?? 0.2) * w,
              (item.h ?? 0.12) * h
            );
            const p2d = new Path2D(pathStr);
            ctx.lineWidth = item.strokeWidth ?? 2.4;
            ctx.stroke(p2d);
          } else if (item.kind === 'text' && item.text) {
            const fontSize = item.fontSize ?? 13;
            const weight = item.bold === false ? '500' : '600';
            ctx.font = `${weight} ${fontSize}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
            const padX = Math.round(fontSize * 0.55);
            const padY = Math.round(fontSize * 0.4);
            const lineHeight = fontSize * 1.38;
            const bx = item.x * w;
            const by = item.y * h;
            const explicitBoxW = item.w ? Math.max(40, item.w * w) : 0;
            const wrappedLines = wrapCanvasText(
              ctx,
              item.text,
              explicitBoxW > 0 ? explicitBoxW - padX * 2 : 0
            );
            const measuredMaxLineW = wrappedLines.reduce(
              (m, l) => Math.max(m, ctx.measureText(l).width),
              24
            );
            const boxW =
              explicitBoxW > 0 ? explicitBoxW : measuredMaxLineW + padX * 2;
            const minBoxH = item.h ? item.h * h : 0;
            const boxH = Math.max(minBoxH, wrappedLines.length * lineHeight + padY * 2);

            const bg = item.bgColor ?? '#FFFFFF';
            const bgAlpha = item.bgOpacity ?? 0.92;
            if (bg !== 'transparent' && bgAlpha > 0) {
              ctx.fillStyle = hexToRgbaCss(bg, bgAlpha);
              ctx.fillRect(bx, by, boxW, boxH);
            }

            const borderStyle = item.borderStyle ?? 'solid';
            if (borderStyle !== 'none') {
              ctx.strokeStyle = item.color;
              ctx.lineWidth = 1.2;
              if (borderStyle === 'dashed') {
                ctx.setLineDash([4, 3]);
              }
              ctx.strokeRect(bx, by, boxW, boxH);
              ctx.setLineDash([]);
            }

            ctx.fillStyle = item.color;
            ctx.textBaseline = 'top';
            const align = item.textAlign ?? 'left';
            ctx.textAlign = align;
            const textX =
              align === 'center'
                ? bx + boxW / 2
                : align === 'right'
                  ? bx + boxW - padX
                  : bx + padX;

            wrappedLines.forEach((line, lineIdx) => {
              ctx.fillText(line, textX, by + padY + lineIdx * lineHeight);
            });
          } else if (item.kind === 'stamp' && item.text) {
            const bx = item.x * w;
            const by = item.y * h;
            const fontSize = item.fontSize ?? 14;
            ctx.translate(bx, by);
            ctx.rotate((-12 * Math.PI) / 180);
            ctx.font = `700 ${fontSize}px "Noto Sans TC", monospace`;
            const tw = ctx.measureText(item.text).width;
            ctx.strokeStyle = item.color;
            ctx.lineWidth = 2.5;
            ctx.strokeRect(-tw / 2 - 10, -fontSize, tw + 20, fontSize * 2);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = item.color;
            ctx.fillText(item.text, 0, 0);
          }

          ctx.restore();
        }
      });

      const embedded = await pdfDoc.embedPng(pngBytes);
      page.drawImage(embedded, { x: 0, y: 0, width, height });
    }
  }

  const outBytes = await pdfDoc.save({ useObjectStreams: true });
  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
}
