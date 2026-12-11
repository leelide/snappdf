const PT_TO_MM = 25.4 / 72;

export type MeasureKind = 'distance' | 'perimeter' | 'area';
export type MeasureUnit = 'mm' | 'cm' | 'm';

export interface MeasurePoint {
  x: number; // normalized [0..1]
  y: number; // normalized [0..1]
}

export interface PdfMeasurement {
  id: string;
  pageIndex: number;
  kind: MeasureKind;
  points: MeasurePoint[];
}

function unitDivisor(unit: MeasureUnit): number {
  if (unit === 'cm') return 10;
  if (unit === 'm') return 1000;
  return 1;
}

/**
 * Computes real-world measurement value using PDF page size in points and engineering scale (e.g. 50 for 1:50).
 */
export function computeMeasurementValue(
  points: MeasurePoint[],
  kind: MeasureKind,
  pageWidthPt: number,
  pageHeightPt: number,
  scaleRatio: number,
  unit: MeasureUnit
): { value: number; formatted: string } {
  if (points.length < 2) {
    return { value: 0, formatted: `0.00 ${unit}` };
  }

  const div = unitDivisor(unit);
  const toReal = (p: MeasurePoint) => ({
    x: (p.x * pageWidthPt * PT_TO_MM * scaleRatio) / div,
    y: (p.y * pageHeightPt * PT_TO_MM * scaleRatio) / div,
  });

  const realPts = points.map(toReal);

  if (kind === 'area' && realPts.length >= 3) {
    let area = 0;
    for (let i = 0; i < realPts.length; i++) {
      const j = (i + 1) % realPts.length;
      area += realPts[i].x * realPts[j].y - realPts[j].x * realPts[i].y;
    }
    const absArea = Math.abs(area) / 2;
    return {
      value: absArea,
      formatted: `${absArea.toFixed(2)} ${unit}²`,
    };
  }

  let totalLen = 0;
  for (let i = 1; i < realPts.length; i++) {
    const dx = realPts[i].x - realPts[i - 1].x;
    const dy = realPts[i].y - realPts[i - 1].y;
    totalLen += Math.hypot(dx, dy);
  }
  return {
    value: totalLen,
    formatted: `${totalLen.toFixed(2)} ${unit}`,
  };
}
