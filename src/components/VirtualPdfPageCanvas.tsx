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
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!isNearViewport) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }

    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const renderVisiblePage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseScale = Math.max(0.4, (zoom / 100) * 1.15);
        const viewport = page.getViewport({ scale: baseScale });
        const dpr = Math.min(2, window.devicePixelRatio || 1);

        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));

        const transform = dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;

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
