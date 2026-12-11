import { useRef, useState } from 'react';
import {
  buildRevisionCloudSvgPath,
  type AnnotationKind,
  type PdfAnnotation,
} from '../lib/pdfAnnotate';
import {
  computeMeasurementValue,
  type MeasureKind,
  type MeasurePoint,
  type MeasureUnit,
  type PdfMeasurement,
} from '../lib/pdfMeasure';
import type { PlacedSignature, RedactionBox } from '../lib/pdfSignAndRedact';

interface CanvasOverlayProps {
  mode: 'annotate' | 'measure' | 'sign' | 'redact';
  pageIndex: number;
  pageWidthPt: number;
  pageHeightPt: number;
  // Annotate props
  activeAnnotationKind: AnnotationKind;
  activeAnnotationColor: string;
  activeTextValue: string;
  activeStampLabel: string;
  annotations: PdfAnnotation[];
  onAddAnnotation: (ann: PdfAnnotation) => void;
  // Measure props
  activeMeasureKind: MeasureKind;
  measureScaleRatio: number;
  measureUnit: MeasureUnit;
  measurements: PdfMeasurement[];
  draftMeasurePoints: MeasurePoint[];
  onAddMeasurePoint: (pt: MeasurePoint) => void;
  onFinishMeasure: () => void;
  // Sign props
  activeSignatureDataUrl: string | null;
  signatureWidthRatio: number;
  signatures: PlacedSignature[];
  onAddSignature: (sig: PlacedSignature) => void;
  // Redact props
  redactions: RedactionBox[];
  onAddRedaction: (box: RedactionBox) => void;
}

export function CanvasOverlay({
  mode,
  pageIndex,
  pageWidthPt,
  pageHeightPt,
  activeAnnotationKind,
  activeAnnotationColor,
  activeTextValue,
  activeStampLabel,
  annotations,
  onAddAnnotation,
  activeMeasureKind,
  measureScaleRatio,
  measureUnit,
  measurements,
  draftMeasurePoints,
  onAddMeasurePoint,
  activeSignatureDataUrl,
  signatureWidthRatio,
  signatures,
  onAddSignature,
  redactions,
  onAddRedaction,
}: CanvasOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  const getNormPoint = (clientX: number, clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const pt = getNormPoint(e.clientX, e.clientY);

    if (mode === 'measure') {
      onAddMeasurePoint(pt);
      return;
    }

    if (mode === 'sign') {
      if (!activeSignatureDataUrl) return;
      onAddSignature({
        id: crypto.randomUUID(),
        pageIndex,
        x: pt.x,
        y: pt.y,
        widthRatio: signatureWidthRatio,
        dataUrl: activeSignatureDataUrl,
      });
      return;
    }

    if (mode === 'annotate') {
      if (activeAnnotationKind === 'text') {
        onAddAnnotation({
          id: crypto.randomUUID(),
          pageIndex,
          kind: 'text',
          x: pt.x,
          y: pt.y,
          text: activeTextValue.trim() || '備註文字',
          color: activeAnnotationColor,
        });
        return;
      }

      if (activeAnnotationKind === 'stamp') {
        onAddAnnotation({
          id: crypto.randomUUID(),
          pageIndex,
          kind: 'stamp',
          x: pt.x,
          y: pt.y,
          text: activeStampLabel,
          color: activeAnnotationColor,
        });
        return;
      }
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart) return;
    setDragCurrent(getNormPoint(e.clientX, e.clientY));
  };

  const handlePointerUp = () => {
    if (!dragStart || !dragCurrent) return;

    const dx = dragCurrent.x - dragStart.x;
    const dy = dragCurrent.y - dragStart.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.015) {
      if (mode === 'redact') {
        onAddRedaction({
          id: crypto.randomUUID(),
          pageIndex,
          x: Math.min(dragStart.x, dragCurrent.x),
          y: Math.min(dragStart.y, dragCurrent.y),
          w: Math.abs(dx),
          h: Math.abs(dy),
        });
      } else if (activeAnnotationKind === 'arrow') {
        onAddAnnotation({
          id: crypto.randomUUID(),
          pageIndex,
          kind: 'arrow',
          x: dragStart.x,
          y: dragStart.y,
          x2: dragCurrent.x,
          y2: dragCurrent.y,
          color: activeAnnotationColor,
        });
      } else {
        const x = Math.min(dragStart.x, dragCurrent.x);
        const y = Math.min(dragStart.y, dragCurrent.y);
        const w = Math.abs(dx);
        const h = Math.abs(dy);
        onAddAnnotation({
          id: crypto.randomUUID(),
          pageIndex,
          kind: activeAnnotationKind,
          x,
          y,
          w,
          h,
          color: activeAnnotationColor,
        });
      }
    }

    setDragStart(null);
    setDragCurrent(null);
  };

  const pageAnnotations = annotations.filter((a) => a.pageIndex === pageIndex);
  const pageMeasurements = measurements.filter((m) => m.pageIndex === pageIndex);
  const pageSignatures = signatures.filter((s) => s.pageIndex === pageIndex);
  const pageRedactions = redactions.filter((r) => r.pageIndex === pageIndex);

  return (
    <div
      ref={overlayRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="absolute inset-0 z-10 cursor-crosshair touch-none"
    >
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="w-full h-full pointer-events-none"
      >
        <defs>
          <marker
            id="arrow-head-marker"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M 0 0 L 8 4 L 0 8 z" fill="context-stroke" />
          </marker>
        </defs>

        {pageAnnotations.map((ann) => {
          if (ann.kind === 'highlight') {
            return (
              <rect
                key={ann.id}
                x={ann.x * 1000}
                y={ann.y * 1000}
                width={(ann.w ?? 0.2) * 1000}
                height={(ann.h ?? 0.04) * 1000}
                fill={ann.color}
                fillOpacity={0.35}
              />
            );
          }
          if (ann.kind === 'arrow') {
            return (
              <line
                key={ann.id}
                x1={ann.x * 1000}
                y1={ann.y * 1000}
                x2={(ann.x2 ?? ann.x) * 1000}
                y2={(ann.y2 ?? ann.y) * 1000}
                stroke={ann.color}
                strokeWidth={3.5}
                markerEnd="url(#arrow-head-marker)"
              />
            );
          }
          if (ann.kind === 'cloud') {
            const d = buildRevisionCloudSvgPath(
              ann.x * 1000,
              ann.y * 1000,
              (ann.w ?? 0.2) * 1000,
              (ann.h ?? 0.1) * 1000
            );
            return (
              <path
                key={ann.id}
                d={d}
                fill="none"
                stroke={ann.color}
                strokeWidth={3.5}
              />
            );
          }
          return null;
        })}

        {/* Saved Redaction Boxes */}
        {pageRedactions.map((box) => (
          <rect
            key={box.id}
            x={box.x * 1000}
            y={box.y * 1000}
            width={box.w * 1000}
            height={box.h * 1000}
            fill="#000000"
            stroke="#EF4444"
            strokeWidth={2}
          />
        ))}

        {/* Active Drag Preview */}
        {dragStart && dragCurrent && (
          <>
            {mode === 'redact' && (
              <rect
                x={Math.min(dragStart.x, dragCurrent.x) * 1000}
                y={Math.min(dragStart.y, dragCurrent.y) * 1000}
                width={Math.abs(dragCurrent.x - dragStart.x) * 1000}
                height={Math.abs(dragCurrent.y - dragStart.y) * 1000}
                fill="rgba(0,0,0,0.75)"
                stroke="#EF4444"
                strokeWidth={3}
                strokeDasharray="6 4"
              />
            )}
            {mode === 'annotate' && activeAnnotationKind === 'arrow' && (
              <line
                x1={dragStart.x * 1000}
                y1={dragStart.y * 1000}
                x2={dragCurrent.x * 1000}
                y2={dragCurrent.y * 1000}
                stroke={activeAnnotationColor}
                strokeWidth={3.5}
                strokeDasharray="6 4"
              />
            )}
            {mode === 'annotate' && activeAnnotationKind === 'highlight' && (
              <rect
                x={Math.min(dragStart.x, dragCurrent.x) * 1000}
                y={Math.min(dragStart.y, dragCurrent.y) * 1000}
                width={Math.abs(dragCurrent.x - dragStart.x) * 1000}
                height={Math.abs(dragCurrent.y - dragStart.y) * 1000}
                fill={activeAnnotationColor}
                fillOpacity={0.35}
              />
            )}
            {mode === 'annotate' && activeAnnotationKind === 'cloud' && (
              <path
                d={buildRevisionCloudSvgPath(
                  Math.min(dragStart.x, dragCurrent.x) * 1000,
                  Math.min(dragStart.y, dragCurrent.y) * 1000,
                  Math.abs(dragCurrent.x - dragStart.x) * 1000,
                  Math.abs(dragCurrent.y - dragStart.y) * 1000
                )}
                fill="none"
                stroke={activeAnnotationColor}
                strokeWidth={3.5}
                strokeDasharray="6 4"
              />
            )}
          </>
        )}

        {/* Saved Measurements */}
        {pageMeasurements.map((m) => {
          const ptsAttr = m.points.map((p) => `${p.x * 1000},${p.y * 1000}`).join(' ');
          if (m.kind === 'area' && m.points.length >= 3) {
            return (
              <polygon
                key={m.id}
                points={ptsAttr}
                fill="#0EA5E9"
                fillOpacity={0.18}
                stroke="#0284C7"
                strokeWidth={3}
              />
            );
          }
          return (
            <polyline
              key={m.id}
              points={ptsAttr}
              fill="none"
              stroke="#DC2626"
              strokeWidth={3}
            />
          );
        })}

        {mode === 'measure' && draftMeasurePoints.length > 0 && (
          <>
            <polyline
              points={draftMeasurePoints
                .map((p) => `${p.x * 1000},${p.y * 1000}`)
                .join(' ')}
              fill={activeMeasureKind === 'area' ? 'rgba(14,165,233,0.15)' : 'none'}
              stroke="#D97706"
              strokeWidth={3}
              strokeDasharray="6 4"
            />
            {draftMeasurePoints.map((p, idx) => (
              <circle
                key={idx}
                cx={p.x * 1000}
                cy={p.y * 1000}
                r={6}
                fill="#D97706"
              />
            ))}
          </>
        )}
      </svg>

      {/* Placed Signatures */}
      {pageSignatures.map((sig) => (
        <img
          key={sig.id}
          src={sig.dataUrl}
          alt="Signature"
          style={{
            left: `${sig.x * 100}%`,
            top: `${sig.y * 100}%`,
            width: `${sig.widthRatio * 100}%`,
          }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 select-none"
        />
      ))}

      {/* Text Boxes, Stamps, and Measurement Labels */}
      {pageAnnotations.map((ann) => {
        if (ann.kind === 'text') {
          return (
            <div
              key={ann.id}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                color: ann.color,
                borderColor: ann.color,
              }}
              className="pointer-events-none absolute -translate-y-1/2 bg-white/90 border px-1.5 py-0.5 text-xs font-semibold shadow-xs whitespace-nowrap"
            >
              {ann.text}
            </div>
          );
        }
        if (ann.kind === 'stamp') {
          return (
            <div
              key={ann.id}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                color: ann.color,
                borderColor: ann.color,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 -rotate-12 border-2 px-2.5 py-0.5 font-mono text-xs font-bold tracking-wider uppercase bg-white/75 whitespace-nowrap"
            >
              {ann.text}
            </div>
          );
        }
        return null;
      })}

      {pageMeasurements.map((m) => {
        const last = m.points[m.points.length - 1];
        if (!last) return null;
        const res = computeMeasurementValue(
          m.points,
          m.kind,
          pageWidthPt,
          pageHeightPt,
          measureScaleRatio,
          measureUnit
        );
        return (
          <div
            key={m.id}
            style={{ left: `${last.x * 100}%`, top: `${last.y * 100}%` }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full -mt-1 bg-[#141517]/90 text-[#F3EDE2] border border-[#C9AE74] px-1.5 py-0.5 font-mono text-[10px] rounded-xs whitespace-nowrap shadow"
          >
            {res.formatted}
          </div>
        );
      })}
    </div>
  );
}
