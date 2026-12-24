import { useEffect, useRef, useState } from 'react';
import { RenderingCancelledException, type PDFDocumentProxy, type PageViewport, type RenderTask } from 'pdfjs-dist';
import type { TextContent } from 'pdfjs-dist/types/src/display/api';
import type { OptionalContentConfig } from 'pdfjs-dist/types/src/display/optional_content_config';
import { extractPageDataOnDemand } from '../lib/pdfViewer';

interface VirtualPdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  baseWidthPt: number;
  baseHeightPt: number;
  zoom: number;
  rotation: number;
  ocgConfig: OptionalContentConfig | null;
  ocgRevision: number;
  textLoaded: boolean;
  onPageDataReady: (
    pageNumber: number,
    data: {
      width: number;
      height: number;
      text: string;
      paragraphs: string[];
      textContent: TextContent | null;
      baseViewport: PageViewport;
    }
  ) => void;
}

export function VirtualPdfPageCanvas({
  pdfDoc,
  pageNumber,
  baseWidthPt,
  baseHeightPt,
  zoom,
  rotation,
  ocgConfig,
  ocgRevision,
  textLoaded,
  onPageDataReady,
}: VirtualPdfPageCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isNearViewport, setIsNearViewport] = useState(pageNumber <= 2);
  const [displayWidth, setDisplayWidth] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        setIsNearViewport(entries.some((e) => e.isIntersecting));
      },
      { rootMargin: '550px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let rafId = 0;
    const updateSize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const w = Math.round(el.clientWidth);
        if (w > 0) {
          setDisplayWidth((prev) => (prev !== w ? w : prev));
        }
      });
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!isNearViewport) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }

    if (displayWidth <= 0) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const renderVisiblePage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        // Match backing store exactly to CSS container width * integer/high ratio
        // to avoid fractional bilinear downsampling blur on text & CAD linework.
        const cssScale = Math.max(0.2, displayWidth / Math.max(1, baseWidthPt));
        const dpr = window.devicePixelRatio || 1;
        const intRatio = Math.min(3, Math.max(2, Math.ceil(dpr)));
        const renderRatio =
          displayWidth * intRatio > 3600 ? Math.max(1.5, Math.min(2, dpr)) : intRatio;

        const viewport = page.getViewport({ scale: cssScale });
        const targetWidth = Math.max(1, Math.round(displayWidth * renderRatio));
        const targetHeight = Math.max(1, Math.round(viewport.height * renderRatio));

        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const transform =
          renderRatio !== 1 ? [renderRatio, 0, 0, renderRatio, 0, 0] : undefined;

        renderTask = page.render({
          canvas,
          viewport,
          transform,
          background: '#ffffff',
          optionalContentConfigPromise: ocgConfig
            ? Promise.resolve(ocgConfig)
            : undefined,
        });
        await renderTask.promise;
        if (cancelled) return;

        if (!textLoaded) {
          const data = await extractPageDataOnDemand(pdfDoc, pageNumber);
          if (!cancelled) {
            onPageDataReady(pageNumber, data);
          }
        }
      } catch (err) {
        if (err instanceof RenderingCancelledException) return;
        if (!cancelled) {
          console.error(`Page ${pageNumber} render error:`, err);
        }
      }
    };

    void renderVisiblePage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [
    isNearViewport,
    displayWidth,
    baseWidthPt,
    pdfDoc,
    pageNumber,
    zoom,
    ocgConfig,
    ocgRevision,
    textLoaded,
    onPageDataReady,
  ]);

  return (
    <div
      ref={containerRef}
      style={{
        aspectRatio: `${baseWidthPt} / ${baseHeightPt}`,
        transform: `rotate(${rotation}deg)`,
      }}
      className="w-full relative bg-white transition-transform duration-300"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block"
      />
    </div>
  );
}
