import { useRef, useState } from 'react';
import { Eraser, Check, X } from 'lucide-react';

interface SignaturePadModalProps {
  onSave: (dataUrl: string) => void;
  onClose: () => void;
}

const PEN_COLORS = [
  { label: '炭墨黑', hex: '#141517' },
  { label: '鋼筆藍', hex: '#1D4ED8' },
  { label: '印泥紅', hex: '#B91C1C' },
];

export function SignaturePadModal({ onSave, onClose }: SignaturePadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [penColor, setPenColor] = useState('#141517');
  const [hasDrawn, setHasDrawn] = useState(false);
  const drawingRef = useRef(false);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pos = getPos(e);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    setHasDrawn(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleConfirm = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return;
    onSave(canvas.toDataURL('image/png'));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-md shadow-2xl p-5 space-y-4 text-slate-800">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
          <h3 className="text-sm font-semibold text-slate-900">建立手寫電子簽名</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-500">筆跡顏色：</span>
            {PEN_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.label}
                onClick={() => setPenColor(c.hex)}
                className={`h-6 w-6 rounded-full border cursor-pointer ${
                  penColor === c.hex ? 'ring-2 ring-[#C81432] ring-offset-1' : 'border-slate-300'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <Eraser className="h-3.5 w-3.5" />
            清除重寫
          </button>
        </div>

        <div className="bg-[#FAF8F5] border border-slate-300 rounded-sm overflow-hidden">
          <canvas
            ref={canvasRef}
            width={640}
            height={260}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="w-full h-44 sm:h-52 touch-none cursor-crosshair block"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-slate-300 px-4 py-1.5 text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!hasDrawn}
            onClick={handleConfirm}
            className="brass-btn rounded-sm px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-35 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            套用此簽名
          </button>
        </div>
      </div>
    </div>
  );
}
