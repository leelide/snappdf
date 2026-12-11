import { PDFDocument, rgb } from 'pdf-lib';

export type AnnotationKind = 'highlight' | 'text' | 'arrow' | 'cloud' | 'stamp';

export interface PdfAnnotation {
  id: string;
  pageIndex: number; // 0-based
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
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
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
 * Burns all annotations onto the PDF and returns a downloadable Blob.
 */
export async function exportAnnotatedPdf(
  file: File,
  annotations: PdfAnnotation[]
): Promise<Blob> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const pdfDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();

  // Group annotations by page
  const byPage = new Map<number, PdfAnnotation[]>();
  for (const ann of annotations) {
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
          opacity: 0.35,
        });
      }
    }

    // Draw text, arrows, clouds, and stamps via crisp 2x Canvas PNG overlay
    const overlayItems = items.filter((i) => i.kind !== 'highlight');
    if (overlayItems.length > 0) {
      const pngBytes = await renderOverlayToPng(width, height, (ctx, w, h) => {
        for (const item of overlayItems) {
          ctx.save();
          ctx.strokeStyle = item.color;
          ctx.fillStyle = item.color;
          ctx.lineWidth = 2;

          if (item.kind === 'arrow') {
            const x1 = item.x * w;
            const y1 = item.y * h;
            const x2 = (item.x2 ?? item.x + 0.15) * w;
            const y2 = (item.y2 ?? item.y) * h;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            const angle = Math.atan2(y2 - y1, x2 - x1);
            const headLen = 10;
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
            ctx.lineWidth = 2.2;
            ctx.stroke(p2d);
          } else if (item.kind === 'text' && item.text) {
            ctx.font = '600 13px "Noto Sans TC", sans-serif';
            const padX = 6;
            const padY = 4;
            const metrics = ctx.measureText(item.text);
            const bx = item.x * w;
            const by = item.y * h;
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            ctx.fillRect(bx, by, metrics.width + padX * 2, 22);
            ctx.strokeStyle = item.color;
            ctx.lineWidth = 1;
            ctx.strokeRect(bx, by, metrics.width + padX * 2, 22);
            ctx.fillStyle = item.color;
            ctx.textBaseline = 'top';
            ctx.fillText(item.text, bx + padX, by + padY);
          } else if (item.kind === 'stamp' && item.text) {
            const bx = item.x * w;
            const by = item.y * h;
            ctx.translate(bx, by);
            ctx.rotate((-12 * Math.PI) / 180);
            ctx.font = '700 14px "Noto Sans TC", monospace';
            const tw = ctx.measureText(item.text).width;
            ctx.strokeStyle = item.color;
            ctx.lineWidth = 2.5;
            ctx.strokeRect(-tw / 2 - 10, -14, tw + 20, 28);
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
