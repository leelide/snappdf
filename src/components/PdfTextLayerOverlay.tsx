import { useEffect, useRef, useState } from 'react';
import { TextLayer, type PageViewport } from 'pdfjs-dist';
import type { TextContent } from 'pdfjs-dist/types/src/display/api';

interface PdfTextLayerOverlayProps {
  textContent: TextContent;
  baseViewport: PageViewport;
  pageWidthPt: number;
  rotation: number;
  onSelectText: (text: string, x: number, y: number) => void;
}

export function PdfTextLayerOverlay({
  textContent,
  baseViewport,
  pageWidthPt,
  rotation,
  onSelectText,
}: PdfTextLayerOverlayProps) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const [isNearViewport, setIsNearViewport] = useState(false);

  // Virtualize TextLayer DOM spans so multi-page PDFs stay fast and responsive
  useEffect(() => {
    const container = layerRef.current;
    if (!container) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        setIsNearViewport(visible);
      },
      { rootMargin: '400px 0px' }
    );
    io.observe(container);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const container = layerRef.current;
    if (!container) return;

    if (!isNearViewport) {
      container.replaceChildren();
      return;
    }

    let cancelled = false;
    let activeTextLayer: TextLayer | null = null;

    const renderLayer = async () => {
      const parentWidth = container.parentElement?.clientWidth || pageWidthPt;
      const scale = Math.max(0.2, parentWidth / pageWidthPt);
      const viewport = baseViewport.clone({ scale });

      container.style.setProperty('--scale-factor', String(scale));
      container.replaceChildren();

      activeTextLayer?.cancel();
      const textLayer = new TextLayer({
        textContentSource: textContent,
        container,
        viewport,
      });
      activeTextLayer = textLayer;
      try {
        await textLayer.render();
      } catch {
        // Ignore cancellation errors during fast resize/zoom
      }
      if (cancelled) {
        textLayer.cancel();
      }
    };

    void renderLayer();

    const parent = container.parentElement;
    if (!parent) {
      return () => {
        cancelled = true;
        activeTextLayer?.cancel();
      };
    }

    const observer = new ResizeObserver(() => {
      void renderLayer();
    });
    observer.observe(parent);

    return () => {
      cancelled = true;
      observer.disconnect();
      activeTextLayer?.cancel();
    };
  }, [isNearViewport, textContent, baseViewport, pageWidthPt, rotation]);

  const handleMouseUp = () => {
    const container = layerRef.current;
    const selection = window.getSelection();
    if (!container || !selection || selection.isCollapsed) return;

    const anchorNode = selection.anchorNode;
    if (!anchorNode || !container.contains(anchorNode)) return;

    const selectedText = selection.toString().replace(/\s+\n/g, '\n').trim();
    if (!selectedText) return;

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    const x = Math.min(window.innerWidth - 96, Math.max(96, rect.left + rect.width / 2));
    const y = Math.max(56, rect.top - 10);
    onSelectText(selectedText, x, y);
  };

  return (
    <div
      ref={layerRef}
      onMouseUp={handleMouseUp}
      className="snappdf-text-layer textLayer"
    />
  );
}
