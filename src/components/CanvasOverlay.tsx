import { useEffect, useRef, useState } from 'react';
import { ExternalLink, MessageSquare, X } from 'lucide-react';
import {
  buildRevisionCloudSvgPath,
  DEFAULT_ANNOTATION_LAYER,
  type AnnotationKind,
  type PdfAnnotation,
  type PdfLayer,
} from '../lib/pdfAnnotate';
import {
  computeMeasurementValue,
  type MeasureKind,
  type MeasurePoint,
  type MeasureUnit,
  type PdfMeasurement,
} from '../lib/pdfMeasure';
import type { PlacedSignature, RedactionBox } from '../lib/pdfSignAndRedact';

export type AnnotateSubTool = 'select' | AnnotationKind;

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

type ActiveInteraction =
  | {
      type: 'move';
      annId: string;
      startPt: { x: number; y: number };
      origX: number;
      origY: number;
      origX2?: number;
      origY2?: number;
    }
  | {
      type: 'resize';
      annId: string;
      handle: ResizeHandle;
      startPt: { x: number; y: number };
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      isStamp?: boolean;
      origFontSize?: number;
    }
  | {
      type: 'arrow-end';
      annId: string;
      end: 'start' | 'end';
    };

export interface TextAnnotationDefaults {
  fontSize: number;
  bold: boolean;
  bgColor: string;
  bgOpacity: number;
  borderStyle: 'solid' | 'dashed' | 'none';
  textAlign: 'left' | 'center' | 'right';
}

interface CanvasOverlayProps {
  mode: 'annotate' | 'measure' | 'sign' | 'redact';
  pageIndex: number;
  pageWidthPt: number;
  pageHeightPt: number;
  // Annotate props
  annSubTool: AnnotateSubTool;
  activeAnnotationColor: string;
  activeHighlightOpacity: number;
  activeStrokeWidth: number;
  activeTextValue: string;
  activeStampLabel: string;
  textDefaults: TextAnnotationDefaults;
  annotations: PdfAnnotation[];
  layers: PdfLayer[];
  activeLayerId: string;
  selectedAnnotationId: string | null;
  onSelectAnnotation: (id: string | null) => void;
  onAddAnnotation: (ann: PdfAnnotation) => void;
  onUpdateAnnotation: (id: string, patch: Partial<PdfAnnotation>) => void;
  onDeleteAnnotation: (id: string) => void;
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
  onJumpToPage?: (pageIndex: number) => void;
}

function clamp01(val: number): number {
  return Math.min(1, Math.max(0, val));
}

function hexToRgbaCss(hex: string, alpha: number): string {
  if (!hex || hex === 'transparent') return 'transparent';
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

export function CanvasOverlay({
  mode,
  pageIndex,
  pageWidthPt,
  pageHeightPt,
  annSubTool,
  activeAnnotationColor,
  activeHighlightOpacity,
  activeStrokeWidth,
  activeTextValue,
  activeStampLabel,
  textDefaults,
  annotations,
  layers,
  activeLayerId,
  selectedAnnotationId,
  onSelectAnnotation,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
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
  onJumpToPage,
}: CanvasOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const inlineInputRef = useRef<HTMLTextAreaElement>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const [penDraft, setPenDraft] = useState<Array<{ x: number; y: number }>>([]);
  const [interaction, setInteraction] = useState<ActiveInteraction | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingDraftText, setEditingDraftText] = useState<string>('');
  const [overlayScale, setOverlayScale] = useState<number>(1);

  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;
    const updateScale = () => {
      const w = el.clientWidth;
      if (w > 0 && pageWidthPt > 0) {
        setOverlayScale(w / pageWidthPt);
      }
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pageWidthPt]);

  const layerMap = new Map<string, PdfLayer>();
  for (const l of layers) {
    layerMap.set(l.id, l);
  }
  const activeLayer =
    layerMap.get(activeLayerId) ?? layers[0] ?? DEFAULT_ANNOTATION_LAYER;

  const isLayerVisible = (ann: PdfAnnotation) => {
    const l = layerMap.get(ann.layerId ?? DEFAULT_ANNOTATION_LAYER.id);
    return l ? l.visible : true;
  };

  const isLayerLocked = (ann: PdfAnnotation) => {
    const l = layerMap.get(ann.layerId ?? DEFAULT_ANNOTATION_LAYER.id);
    return l ? l.locked : false;
  };

  const getLayerOpacity = (ann: PdfAnnotation) => {
    const l = layerMap.get(ann.layerId ?? DEFAULT_ANNOTATION_LAYER.id);
    return l ? l.opacity : 1;
  };

  useEffect(() => {
    if (editingTextId) {
      setTimeout(() => inlineInputRef.current?.focus(), 0);
    }
  }, [editingTextId]);

  const getNormPoint = (clientX: number, clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: clamp01((clientX - rect.left) / rect.width),
      y: clamp01((clientY - rect.top) / rect.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (editingTextId) return;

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
      if (annSubTool === 'select') {
        onSelectAnnotation(null);
        return;
      }

      if (activeLayer.locked) {
        return;
      }

      if (annSubTool === 'text') {
        const id = crypto.randomUUID();
        onAddAnnotation({
          id,
          pageIndex,
          layerId: activeLayer.id,
          kind: 'text',
          x: pt.x,
          y: pt.y,
          w: 0.24,
          text: activeTextValue.trim() || '備註文字',
          color: activeAnnotationColor,
          fontSize: textDefaults.fontSize,
          bold: textDefaults.bold,
          bgColor: textDefaults.bgColor,
          bgOpacity: textDefaults.bgOpacity,
          borderStyle: textDefaults.borderStyle,
          textAlign: textDefaults.textAlign,
        });
        onSelectAnnotation(id);
        return;
      }

      if (annSubTool === 'stamp') {
        const id = crypto.randomUUID();
        onAddAnnotation({
          id,
          pageIndex,
          layerId: activeLayer.id,
          kind: 'stamp',
          x: pt.x,
          y: pt.y,
          text: activeStampLabel,
          color: activeAnnotationColor,
          fontSize: 14,
        });
        onSelectAnnotation(id);
        return;
      }

      if (annSubTool === 'note') {
        const id = crypto.randomUUID();
        onAddAnnotation({
          id,
          pageIndex,
          layerId: activeLayer.id,
          kind: 'note',
          x: pt.x,
          y: pt.y,
          text: activeTextValue.trim() || '便利貼註解',
          color: '#F59E0B',
          status: 'open',
          replies: [],
        });
        onSelectAnnotation(id);
        return;
      }

      if (annSubTool === 'pen') {
        e.currentTarget.setPointerCapture(e.pointerId);
        setPenDraft([pt]);
        return;
      }
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getNormPoint(e.clientX, e.clientY);

    if (interaction) {
      if (interaction.type === 'move') {
        const dx = pt.x - interaction.startPt.x;
        const dy = pt.y - interaction.startPt.y;
        const patch: Partial<PdfAnnotation> = {
          x: clamp01(interaction.origX + dx),
          y: clamp01(interaction.origY + dy),
        };
        if (interaction.origX2 !== undefined && interaction.origY2 !== undefined) {
          patch.x2 = clamp01(interaction.origX2 + dx);
          patch.y2 = clamp01(interaction.origY2 + dy);
        }
        onUpdateAnnotation(interaction.annId, patch);
        return;
      }

      if (interaction.type === 'arrow-end') {
        if (interaction.end === 'start') {
          onUpdateAnnotation(interaction.annId, { x: pt.x, y: pt.y });
        } else {
          onUpdateAnnotation(interaction.annId, { x2: pt.x, y2: pt.y });
        }
        return;
      }

      if (interaction.type === 'resize') {
        if (interaction.isStamp) {
          const dx = Math.abs(pt.x - interaction.origX);
          const nextSize = Math.round(Math.min(32, Math.max(10, 12 + dx * 80)));
          onUpdateAnnotation(interaction.annId, { fontSize: nextSize });
          return;
        }

        const minSize = 0.014;
        let x1 = interaction.origX;
        let y1 = interaction.origY;
        let x2 = interaction.origX + interaction.origW;
        let y2 = interaction.origY + interaction.origH;

        const h = interaction.handle;
        if (h.includes('w')) x1 = Math.min(x2 - minSize, pt.x);
        if (h.includes('e')) x2 = Math.max(x1 + minSize, pt.x);
        if (h.includes('n')) y1 = Math.min(y2 - minSize, pt.y);
        if (h.includes('s')) y2 = Math.max(y1 + minSize, pt.y);

        onUpdateAnnotation(interaction.annId, {
          x: clamp01(x1),
          y: clamp01(y1),
          w: Math.max(minSize, x2 - x1),
          h: Math.max(minSize, y2 - y1),
        });
        return;
      }
    }

    if (penDraft.length > 0) {
      setPenDraft((prev) => {
        const last = prev[prev.length - 1];
        if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.002) {
          return prev;
        }
        return [...prev, pt];
      });
      return;
    }

    if (dragStart) {
      setDragCurrent(pt);
    }
  };

  const handlePointerUp = () => {
    if (interaction) {
      setInteraction(null);
      return;
    }

    if (penDraft.length >= 2) {
      const id = crypto.randomUUID();
      let minX = 1;
      let minY = 1;
      for (const p of penDraft) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
      }
      onAddAnnotation({
        id,
        pageIndex,
        layerId: activeLayer.id,
        kind: 'pen',
        x: minX,
        y: minY,
        points: penDraft,
        color: activeAnnotationColor,
        strokeWidth: activeStrokeWidth,
      });
      onSelectAnnotation(id);
      setPenDraft([]);
      return;
    }
    setPenDraft([]);

    if (!dragStart || !dragCurrent) return;

    const dx = dragCurrent.x - dragStart.x;
    const dy = dragCurrent.y - dragStart.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.012) {
      if (mode === 'redact') {
        onAddRedaction({
          id: crypto.randomUUID(),
          pageIndex,
          x: Math.min(dragStart.x, dragCurrent.x),
          y: Math.min(dragStart.y, dragCurrent.y),
          w: Math.abs(dx),
          h: Math.abs(dy),
        });
      } else if (annSubTool === 'arrow') {
        const id = crypto.randomUUID();
        onAddAnnotation({
          id,
          pageIndex,
          layerId: activeLayer.id,
          kind: 'arrow',
          x: dragStart.x,
          y: dragStart.y,
          x2: dragCurrent.x,
          y2: dragCurrent.y,
          color: activeAnnotationColor,
          strokeWidth: activeStrokeWidth,
        });
        onSelectAnnotation(id);
      } else if (annSubTool === 'highlight' || annSubTool === 'cloud' || annSubTool === 'link') {
        const id = crypto.randomUUID();
        const x = Math.min(dragStart.x, dragCurrent.x);
        const y = Math.min(dragStart.y, dragCurrent.y);
        const w = Math.abs(dx);
        const h = Math.max(
          annSubTool === 'highlight' ? 0.016 : annSubTool === 'link' ? 0.022 : 0.02,
          Math.abs(dy)
        );
        onAddAnnotation({
          id,
          pageIndex,
          layerId: activeLayer.id,
          kind: annSubTool,
          x,
          y,
          w,
          h,
          color: annSubTool === 'link' ? '#2563EB' : activeAnnotationColor,
          opacity: annSubTool === 'highlight' ? activeHighlightOpacity : undefined,
          strokeWidth: annSubTool === 'cloud' ? activeStrokeWidth : undefined,
          linkUrl: annSubTool === 'link' ? 'https://' : undefined,
        });
        onSelectAnnotation(id);
      }
    }

    setDragStart(null);
    setDragCurrent(null);
  };

  const beginMove = (
    e: React.PointerEvent,
    ann: PdfAnnotation
  ) => {
    if (mode !== 'annotate' || isLayerLocked(ann)) return;
    e.stopPropagation();
    onSelectAnnotation(ann.id);
    const pt = getNormPoint(e.clientX, e.clientY);
    overlayRef.current?.setPointerCapture(e.pointerId);
    setInteraction({
      type: 'move',
      annId: ann.id,
      startPt: pt,
      origX: ann.x,
      origY: ann.y,
      origX2: ann.x2,
      origY2: ann.y2,
    });
  };

  const beginResize = (
    e: React.PointerEvent,
    ann: PdfAnnotation,
    handle: ResizeHandle,
    fallbackW = 0.2,
    fallbackH = 0.05
  ) => {
    if (mode !== 'annotate' || isLayerLocked(ann)) return;
    e.stopPropagation();
    const pt = getNormPoint(e.clientX, e.clientY);
    overlayRef.current?.setPointerCapture(e.pointerId);
    setInteraction({
      type: 'resize',
      annId: ann.id,
      handle,
      startPt: pt,
      origX: ann.x,
      origY: ann.y,
      origW: ann.w ?? fallbackW,
      origH: ann.h ?? fallbackH,
      isStamp: ann.kind === 'stamp',
      origFontSize: ann.fontSize ?? 14,
    });
  };

  const beginArrowEnd = (
    e: React.PointerEvent,
    ann: PdfAnnotation,
    end: 'start' | 'end'
  ) => {
    if (mode !== 'annotate' || isLayerLocked(ann)) return;
    e.stopPropagation();
    overlayRef.current?.setPointerCapture(e.pointerId);
    setInteraction({
      type: 'arrow-end',
      annId: ann.id,
      end,
    });
  };

  const pageAnnotations = annotations.filter(
    (a) => a.pageIndex === pageIndex && isLayerVisible(a)
  );
  const pageMeasurements = measurements.filter((m) => m.pageIndex === pageIndex);
  const pageSignatures = signatures.filter((s) => s.pageIndex === pageIndex);
  const pageRedactions = redactions.filter((r) => r.pageIndex === pageIndex);

  const selectedAnn =
    mode === 'annotate'
      ? pageAnnotations.find((a) => a.id === selectedAnnotationId) ?? null
      : null;

  const commitInlineText = () => {
    if (!editingTextId) return;
    const trimmed = editingDraftText.trim();
    if (trimmed) {
      onUpdateAnnotation(editingTextId, { text: editingDraftText });
    }
    setEditingTextId(null);
  };

  const resizeHandles: Array<{
    id: ResizeHandle;
    style: React.CSSProperties;
    cursor: string;
  }> = [
    { id: 'nw', style: { left: 0, top: 0 }, cursor: 'nwse-resize' },
    { id: 'n', style: { left: '50%', top: 0 }, cursor: 'ns-resize' },
    { id: 'ne', style: { left: '100%', top: 0 }, cursor: 'nesw-resize' },
    { id: 'e', style: { left: '100%', top: '50%' }, cursor: 'ew-resize' },
    { id: 'se', style: { left: '100%', top: '100%' }, cursor: 'nwse-resize' },
    { id: 's', style: { left: '50%', top: '100%' }, cursor: 'ns-resize' },
    { id: 'sw', style: { left: 0, top: '100%' }, cursor: 'nesw-resize' },
    { id: 'w', style: { left: 0, top: '50%' }, cursor: 'ew-resize' },
  ];

  return (
    <div
      ref={overlayRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className={`absolute inset-0 z-10 touch-none ${
        mode === 'annotate' && annSubTool === 'select'
          ? 'cursor-default'
          : 'cursor-crosshair'
      }`}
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
          const layerOp = getLayerOpacity(ann);
          const sw = (ann.strokeWidth ?? 2.4) * 1.4;
          if (ann.kind === 'highlight') {
            return (
              <rect
                key={ann.id}
                x={ann.x * 1000}
                y={ann.y * 1000}
                width={(ann.w ?? 0.2) * 1000}
                height={(ann.h ?? 0.04) * 1000}
                fill={ann.color}
                fillOpacity={(ann.opacity ?? 0.38) * layerOp}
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
                strokeOpacity={layerOp}
                strokeWidth={sw}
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
                strokeOpacity={layerOp}
                strokeWidth={sw}
              />
            );
          }
          if (ann.kind === 'pen' && ann.points && ann.points.length >= 2) {
            return (
              <polyline
                key={ann.id}
                points={ann.points.map((p) => `${p.x * 1000},${p.y * 1000}`).join(' ')}
                fill="none"
                stroke={ann.color}
                strokeOpacity={layerOp}
                strokeWidth={sw}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          }
          if (ann.kind === 'link') {
            return (
              <rect
                key={ann.id}
                x={ann.x * 1000}
                y={ann.y * 1000}
                width={(ann.w ?? 0.18) * 1000}
                height={(ann.h ?? 0.04) * 1000}
                fill={ann.color || '#2563EB'}
                fillOpacity={0.12 * layerOp}
                stroke={ann.color || '#2563EB'}
                strokeWidth={2}
                strokeDasharray="6 3"
              />
            );
          }
          return null;
        })}

        {/* Active Freehand Pen Preview */}
        {penDraft.length >= 2 && (
          <polyline
            points={penDraft.map((p) => `${p.x * 1000},${p.y * 1000}`).join(' ')}
            fill="none"
            stroke={activeAnnotationColor}
            strokeWidth={activeStrokeWidth * 1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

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
            {mode === 'annotate' && annSubTool === 'arrow' && (
              <line
                x1={dragStart.x * 1000}
                y1={dragStart.y * 1000}
                x2={dragCurrent.x * 1000}
                y2={dragCurrent.y * 1000}
                stroke={activeAnnotationColor}
                strokeWidth={activeStrokeWidth * 1.4}
                strokeDasharray="6 4"
              />
            )}
            {mode === 'annotate' && annSubTool === 'highlight' && (
              <rect
                x={Math.min(dragStart.x, dragCurrent.x) * 1000}
                y={Math.min(dragStart.y, dragCurrent.y) * 1000}
                width={Math.abs(dragCurrent.x - dragStart.x) * 1000}
                height={Math.abs(dragCurrent.y - dragStart.y) * 1000}
                fill={activeAnnotationColor}
                fillOpacity={activeHighlightOpacity}
              />
            )}
            {mode === 'annotate' && annSubTool === 'link' && (
              <rect
                x={Math.min(dragStart.x, dragCurrent.x) * 1000}
                y={Math.min(dragStart.y, dragCurrent.y) * 1000}
                width={Math.abs(dragCurrent.x - dragStart.x) * 1000}
                height={Math.abs(dragCurrent.y - dragStart.y) * 1000}
                fill="rgba(37,99,235,0.12)"
                stroke="#2563EB"
                strokeWidth={2}
                strokeDasharray="6 4"
              />
            )}
            {mode === 'annotate' && annSubTool === 'cloud' && (
              <path
                d={buildRevisionCloudSvgPath(
                  Math.min(dragStart.x, dragCurrent.x) * 1000,
                  Math.min(dragStart.y, dragCurrent.y) * 1000,
                  Math.abs(dragCurrent.x - dragStart.x) * 1000,
                  Math.abs(dragCurrent.y - dragStart.y) * 1000
                )}
                fill="none"
                stroke={activeAnnotationColor}
                strokeWidth={activeStrokeWidth * 1.4}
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

      {/* Interactive Hit Areas for Highlight, Cloud, Link, Note, and Arrow in Annotate Mode */}
      {pageAnnotations.map((ann) => {
        const locked = isLayerLocked(ann);
        if (ann.kind === 'link') {
          const targetLabel = ann.targetPage
            ? `跳至 P.${ann.targetPage}`
            : ann.linkUrl || '超連結';
          return (
            <div
              key={`hit-link-${ann.id}`}
              onPointerDown={(e) => {
                if (mode === 'annotate' && !locked) {
                  beginMove(e, ann);
                }
              }}
              onClick={(e) => {
                if (mode !== 'annotate') {
                  e.stopPropagation();
                  if (ann.targetPage && onJumpToPage) {
                    onJumpToPage(ann.targetPage - 1);
                  } else if (ann.linkUrl && /^https?:\/\//i.test(ann.linkUrl)) {
                    window.open(ann.linkUrl, '_blank', 'noopener,noreferrer');
                  }
                }
              }}
              title={targetLabel}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: `${(ann.w ?? 0.18) * 100}%`,
                height: `${(ann.h ?? 0.04) * 100}%`,
              }}
              className={`absolute flex items-end justify-end p-0.5 ${
                mode === 'annotate' && !locked
                  ? 'cursor-move pointer-events-auto'
                  : 'cursor-pointer pointer-events-auto'
              }`}
            >
              <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-[2px] bg-blue-600/85 text-white text-[9px] leading-none pointer-events-none">
                <ExternalLink className="h-2.5 w-2.5" />
                {ann.targetPage ? `P.${ann.targetPage}` : 'URL'}
              </span>
            </div>
          );
        }

        if (ann.kind === 'note') {
          const isResolved = ann.status === 'resolved';
          return (
            <button
              key={`note-${ann.id}`}
              type="button"
              onPointerDown={(e) => {
                if (mode === 'annotate' && !locked) {
                  beginMove(e, ann);
                } else {
                  e.stopPropagation();
                  onSelectAnnotation(ann.id);
                }
              }}
              title={`${ann.text || '便利貼'}${ann.replies?.length ? ` (${ann.replies.length} 則回覆)` : ''}`}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 h-6 w-6 rounded-md shadow-md border border-white flex items-center justify-center pointer-events-auto ${
                isResolved ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-[#1F2937]'
              } ${mode === 'annotate' && !locked ? 'cursor-move' : 'cursor-pointer'}`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {ann.replies && ann.replies.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 h-3.5 min-w-3.5 px-0.5 rounded-full bg-[#C81432] text-white text-[8px] font-bold flex items-center justify-center">
                  {ann.replies.length}
                </span>
              )}
            </button>
          );
        }

        if (mode !== 'annotate') return null;

        if (ann.kind === 'highlight' || ann.kind === 'cloud') {
          return (
            <div
              key={`hit-${ann.id}`}
              onPointerDown={(e) => beginMove(e, ann)}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: `${(ann.w ?? 0.2) * 100}%`,
                height: `${(ann.h ?? (ann.kind === 'highlight' ? 0.04 : 0.1)) * 100}%`,
              }}
              className={`absolute ${
                locked ? 'pointer-events-none' : 'cursor-move pointer-events-auto'
              }`}
            />
          );
        }
        if (ann.kind === 'pen' && ann.points && ann.points.length >= 2) {
          let minX = 1;
          let minY = 1;
          let maxX = 0;
          let maxY = 0;
          for (const p of ann.points) {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
          }
          return (
            <div
              key={`hit-${ann.id}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectAnnotation(ann.id);
              }}
              style={{
                left: `${minX * 100}%`,
                top: `${minY * 100}%`,
                width: `${Math.max(0.03, maxX - minX) * 100}%`,
                height: `${Math.max(0.03, maxY - minY) * 100}%`,
              }}
              className={`absolute ${
                locked ? 'pointer-events-none' : 'cursor-pointer pointer-events-auto'
              }`}
            />
          );
        }
        if (ann.kind === 'arrow') {
          const x1 = ann.x;
          const y1 = ann.y;
          const x2 = ann.x2 ?? ann.x + 0.1;
          const y2 = ann.y2 ?? ann.y;
          const left = Math.min(x1, x2);
          const top = Math.min(y1, y2);
          const width = Math.max(0.025, Math.abs(x2 - x1));
          const height = Math.max(0.025, Math.abs(y2 - y1));
          return (
            <div
              key={`hit-${ann.id}`}
              onPointerDown={(e) => beginMove(e, ann)}
              style={{
                left: `${left * 100}%`,
                top: `${top * 100}%`,
                width: `${width * 100}%`,
                height: `${height * 100}%`,
              }}
              className={`absolute ${
                locked ? 'pointer-events-none' : 'cursor-move pointer-events-auto'
              }`}
            />
          );
        }
        return null;
      })}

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

      {/* Text Boxes and Stamps */}
      {pageAnnotations.map((ann) => {
        const layerOp = getLayerOpacity(ann);
        const locked = isLayerLocked(ann);
        const canInteract = mode === 'annotate' && !locked;

        if (ann.kind === 'text') {
          const fontSizePx = Math.max(9, (ann.fontSize ?? 13) * overlayScale);
          const bg = ann.bgColor ?? '#FFFFFF';
          const bgCss =
            bg === 'transparent'
              ? 'transparent'
              : hexToRgbaCss(bg, ann.bgOpacity ?? 0.92);
          const borderStyle = ann.borderStyle ?? 'solid';
          const isEditingThis = editingTextId === ann.id;

          return (
            <div
              key={ann.id}
              onPointerDown={(e) => {
                if (isEditingThis) {
                  e.stopPropagation();
                  return;
                }
                beginMove(e, ann);
              }}
              onDoubleClick={(e) => {
                if (!canInteract) return;
                e.stopPropagation();
                onSelectAnnotation(ann.id);
                setEditingTextId(ann.id);
                setEditingDraftText(ann.text ?? '');
              }}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: ann.w ? `${ann.w * 100}%` : undefined,
                minHeight: ann.h ? `${ann.h * 100}%` : undefined,
                color: ann.color,
                backgroundColor: bgCss,
                borderColor: borderStyle === 'none' ? 'transparent' : ann.color,
                borderStyle: borderStyle === 'none' ? 'solid' : borderStyle,
                borderWidth: borderStyle === 'none' ? 0 : 1,
                fontSize: `${fontSizePx}px`,
                fontWeight: ann.bold === false ? 500 : 600,
                textAlign: ann.textAlign ?? 'left',
                opacity: layerOp,
                padding: `${Math.round(fontSizePx * 0.35)}px ${Math.round(fontSizePx * 0.5)}px`,
                lineHeight: 1.38,
              }}
              className={`absolute whitespace-pre-wrap break-words rounded-[2px] ${
                canInteract
                  ? 'cursor-move pointer-events-auto'
                  : 'pointer-events-none'
              }`}
            >
              {isEditingThis ? (
                <textarea
                  ref={inlineInputRef}
                  value={editingDraftText}
                  onChange={(e) => setEditingDraftText(e.target.value)}
                  onBlur={commitInlineText}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Escape') {
                      setEditingTextId(null);
                    } else if (e.key === 'Enter' && (e.ctrlKey || !e.shiftKey)) {
                      e.preventDefault();
                      commitInlineText();
                    }
                  }}
                  rows={Math.max(2, editingDraftText.split('\n').length)}
                  className="w-full bg-transparent outline-none resize-none text-inherit font-inherit leading-inherit"
                />
              ) : (
                ann.text
              )}
            </div>
          );
        }

        if (ann.kind === 'stamp') {
          const fontSizePx = Math.max(10, (ann.fontSize ?? 14) * overlayScale);
          return (
            <div
              key={ann.id}
              onPointerDown={(e) => beginMove(e, ann)}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                color: ann.color,
                borderColor: ann.color,
                fontSize: `${fontSizePx}px`,
                opacity: layerOp,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 -rotate-12 border-2 px-2.5 py-0.5 font-mono font-bold tracking-wider uppercase bg-white/75 whitespace-nowrap ${
                canInteract
                  ? 'cursor-move pointer-events-auto'
                  : 'pointer-events-none'
              }`}
            >
              {ann.text}
            </div>
          );
        }
        return null;
      })}

      {/* Active Selection Box + Resize / Endpoint Handles */}
      {selectedAnn && !isLayerLocked(selectedAnn) && !editingTextId && (
        <>
          {selectedAnn.kind === 'arrow' ? (
            <>
              <button
                type="button"
                aria-label="調整箭頭起點"
                onPointerDown={(e) => beginArrowEnd(e, selectedAnn, 'start')}
                style={{
                  left: `${selectedAnn.x * 100}%`,
                  top: `${selectedAnn.y * 100}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-2 border-[#C81432] shadow cursor-grab active:cursor-grabbing pointer-events-auto z-20"
              />
              <button
                type="button"
                aria-label="調整箭頭終點"
                onPointerDown={(e) => beginArrowEnd(e, selectedAnn, 'end')}
                style={{
                  left: `${(selectedAnn.x2 ?? selectedAnn.x) * 100}%`,
                  top: `${(selectedAnn.y2 ?? selectedAnn.y) * 100}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-[#C81432] border-2 border-white shadow cursor-grab active:cursor-grabbing pointer-events-auto z-20"
              />
              <button
                type="button"
                title="刪除標註"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteAnnotation(selectedAnn.id);
                }}
                style={{
                  left: `${Math.max(selectedAnn.x, selectedAnn.x2 ?? selectedAnn.x) * 100}%`,
                  top: `${Math.min(selectedAnn.y, selectedAnn.y2 ?? selectedAnn.y) * 100}%`,
                }}
                className="absolute translate-x-1 -translate-y-5 h-5 w-5 rounded-full bg-[#1F2937] text-white flex items-center justify-center shadow hover:bg-rose-600 cursor-pointer pointer-events-auto z-20"
              >
                <X className="h-3 w-3" />
              </button>
            </>
          ) : selectedAnn.kind === 'note' || selectedAnn.kind === 'pen' ? (
            <button
              type="button"
              title="刪除標註"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDeleteAnnotation(selectedAnn.id);
              }}
              style={{
                left: `${selectedAnn.x * 100}%`,
                top: `${selectedAnn.y * 100}%`,
              }}
              className="absolute translate-x-3 -translate-y-6 h-5 w-5 rounded-full bg-[#1F2937] text-white flex items-center justify-center shadow hover:bg-rose-600 cursor-pointer pointer-events-auto z-20"
            >
              <X className="h-3 w-3" />
            </button>
          ) : selectedAnn.kind === 'stamp' ? (
            <div
              style={{
                left: `${selectedAnn.x * 100}%`,
                top: `${selectedAnn.y * 100}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-24 h-10 border border-dashed border-[#C81432] pointer-events-none z-20"
            >
              <button
                type="button"
                title="調整圖章大小"
                onPointerDown={(e) => beginResize(e, selectedAnn, 'se', 0.16, 0.06)}
                className="absolute -right-1.5 -bottom-1.5 h-3 w-3 rounded-xs bg-white border-2 border-[#C81432] cursor-nwse-resize pointer-events-auto"
              />
              <button
                type="button"
                title="刪除標註"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteAnnotation(selectedAnn.id);
                }}
                className="absolute -right-2.5 -top-2.5 h-5 w-5 rounded-full bg-[#1F2937] text-white flex items-center justify-center shadow hover:bg-rose-600 cursor-pointer pointer-events-auto"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div
              style={{
                left: `${selectedAnn.x * 100}%`,
                top: `${selectedAnn.y * 100}%`,
                width: `${(selectedAnn.w ?? (selectedAnn.kind === 'text' ? 0.24 : 0.2)) * 100}%`,
                height: `${(selectedAnn.h ?? (selectedAnn.kind === 'text' ? 0.055 : selectedAnn.kind === 'highlight' ? 0.04 : 0.1)) * 100}%`,
              }}
              className="absolute border-2 border-dashed border-[#2563EB] pointer-events-none z-20"
            >
              {resizeHandles.map((rh) => (
                <button
                  key={rh.id}
                  type="button"
                  aria-label={`調整大小 ${rh.id}`}
                  onPointerDown={(e) =>
                    beginResize(
                      e,
                      selectedAnn,
                      rh.id,
                      selectedAnn.kind === 'text' ? 0.24 : 0.2,
                      selectedAnn.kind === 'text'
                        ? 0.055
                        : selectedAnn.kind === 'highlight'
                          ? 0.04
                          : 0.1
                    )
                  }
                  style={{ ...rh.style, cursor: rh.cursor }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2563EB] shadow pointer-events-auto"
                />
              ))}
              <button
                type="button"
                title="刪除標註"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteAnnotation(selectedAnn.id);
                }}
                className="absolute -right-2.5 -top-6 h-5 w-5 rounded-full bg-[#1F2937] text-white flex items-center justify-center shadow hover:bg-rose-600 cursor-pointer pointer-events-auto"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </>
      )}

      {/* Measurement Labels */}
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
