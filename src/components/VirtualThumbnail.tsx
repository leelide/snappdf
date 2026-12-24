import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { OptionalContentConfig } from 'pdfjs-dist/types/src/display/optional_content_config';
import { renderPageThumbnailOnDemand } from '../lib/pdfViewer';

interface VirtualThumbnailProps {
  pdfDoc: PDFDocumentProxy | null;
  pageNumber: number;
  cachedUrl: string;
  ocgConfig: OptionalContentConfig | null;
  ocgRevision: number;
  alt: string;
  className?: string;
  onThumbnailReady: (pageNumber: number, url: string) => void;
}

export function VirtualThumbnail({
  pdfDoc,
  pageNumber,
  cachedUrl,
  ocgConfig,
  ocgRevision,
  alt,
  className = 'max-h-full max-w-full object-contain',
  onThumbnailReady,
}: VirtualThumbnailProps) {
  const holderRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(pageNumber <= 8);

  useEffect(() => {
    const el = holderRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
        }
      },
      { rootMargin: '250px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible || cachedUrl || !pdfDoc) return;
    let cancelled = false;

    void renderPageThumbnailOnDemand(pdfDoc, pageNumber, ocgConfig)
      .then((url) => {
        if (!cancelled) {
          onThumbnailReady(pageNumber, url);
        }
      })
      .catch(() => {
        // Ignore cancelled thumbnail render
      });

    return () => {
      cancelled = true;
    };
  }, [isVisible, cachedUrl, pdfDoc, pageNumber, ocgConfig, ocgRevision, onThumbnailReady]);

  return (
    <div
      ref={holderRef}
      className="w-full h-full flex items-center justify-center"
    >
      {cachedUrl ? (
        <img src={cachedUrl} alt={alt} className={className} />
      ) : (
        <span className="font-mono text-[10px] text-[#9CA3AF]">P.{pageNumber}</span>
      )}
    </div>
  );
}
