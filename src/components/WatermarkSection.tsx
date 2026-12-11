import { useRef, useState } from 'react';
import { Download, Loader2, Upload } from 'lucide-react';
import {
  applyWatermarkAndPageNumbers,
  type PageNumberPosition,
  type WatermarkPosition,
} from '../lib/pdfWatermark';
import { formatBytes, triggerDownload } from '../lib/format';

const COLOR_SWATCHES = [
  { label: '炭墨黑', hex: '#171614' },
  { label: '香檳金', hex: '#9A7B4F' },
  { label: '暖霧灰', hex: '#78716C' },
  { label: '胭脂紅', hex: '#991B1B' },
];

export function WatermarkSection() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('CONFIDENTIAL · 僅供內部閱覽');
  const [opacity, setOpacity] = useState(0.22);
  const [fontSize, setFontSize] = useState(32);
  const [colorHex, setColorHex] = useState('#171614');
  const [position, setPosition] = useState<WatermarkPosition>('diagonal');
  const [pageNumberPos, setPageNumberPos] =
    useState<PageNumberPosition>('bottom-center');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleApply = async () => {
    if (!file) return;
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const blob = await applyWatermarkAndPageNumbers(file, {
        text,
        opacity,
        fontSize,
        colorHex,
        position,
        pageNumberPos,
      });
      const base = file.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}_stamped.pdf`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '套用浮水印失敗');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <section className="camera-chassis rounded-md p-4 sm:p-5 text-[#ECE5D8] space-y-5">
      <div className="border-b border-[#2F2D28] pb-3">
        <div className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#B69B66]">
          IMPRINT &amp; DATE STAMP · WATERMARK &amp; PAGINATION
        </div>
        <p className="mt-1 text-xs text-[#A9A194]">
          支援中英文浮水印與自動頁碼標記，所有運算皆於本機完成。
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) {
            setFile(picked);
            setErrorMsg(null);
          }
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          {/* File picker */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className="lcd-screen rounded-sm p-4 flex items-center justify-between gap-4 hover:border-[#B69B66]/70 transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B69B66]">
                TARGET PDF
              </p>
              <p className="mt-1 truncate text-sm sm:text-base font-medium text-[#F3EDE2]">
                {file ? file.name : '點擊選取要加浮水印的 PDF'}
              </p>
              {file && (
                <p className="font-mono text-[11px] text-[#9A9285]">
                  {formatBytes(file.size)}
                </p>
              )}
            </div>
            <Upload className="h-4 w-4 shrink-0 text-[#B69B66]" />
          </div>

          {/* Watermark text */}
          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A9285]">
              STAMP TEXT · 浮水印文字（留空則僅加頁碼）
            </label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="例如：機密文件 / CONFIDENTIAL"
              className="w-full lcd-screen rounded-sm px-3.5 py-2.5 text-sm text-[#F3EDE2] focus:border-[#B69B66] focus:outline-none"
            />
          </div>

          {/* Position & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A9285]">
                POSITION · 位置
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'diagonal', label: '斜角' },
                    { id: 'center', label: '置中' },
                    { id: 'footer', label: '頁尾' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPosition(item.id)}
                    className={`rounded-sm py-2 text-xs transition-colors cursor-pointer ${
                      position === item.id
                        ? 'key-cap-active text-[#D8BE88]'
                        : 'key-cap text-[#A9A194]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A9285]">
                INK TONE · 色調
              </label>
              <div className="flex items-center gap-3 pt-1">
                {COLOR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={swatch.label}
                    onClick={() => setColorHex(swatch.hex)}
                    className={`h-7 w-7 rounded-full border transition-transform cursor-pointer ${
                      colorHex === swatch.hex
                        ? 'scale-110 ring-2 ring-offset-2 ring-[#B69B66] ring-offset-[#1B1C1E]'
                        : 'border-white/25'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Exposure-style Sliders */}
          <div className="lcd-screen rounded-sm p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex justify-between font-mono text-[11px] text-[#9A9285]">
                <span>OPACITY · 透明度</span>
                <span className="text-[#D8BE88]">{Math.round(opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.08}
                max={0.75}
                step={0.02}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="w-full accent-[#B69B66]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between font-mono text-[11px] text-[#9A9285]">
                <span>SIZE · 字級</span>
                <span className="text-[#D8BE88]">{fontSize} PT</span>
              </div>
              <input
                type="range"
                min={16}
                max={64}
                step={2}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full accent-[#B69B66]"
              />
            </div>
          </div>

          {/* Page numbers */}
          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A9285]">
              PAGE NUMBER · 自動頁碼 (1 / N)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'none', label: '不加頁碼' },
                  { id: 'bottom-center', label: '頁尾置中' },
                  { id: 'bottom-right', label: '頁尾右下' },
                  { id: 'top-right', label: '頁首右上' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPageNumberPos(item.id)}
                  className={`rounded-sm py-2 text-xs transition-colors cursor-pointer ${
                    pageNumberPos === item.id
                      ? 'key-cap-active text-[#D8BE88]'
                      : 'key-cap text-[#A9A194]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div className="border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={!file || isProcessing}
            onClick={handleApply}
            className="brass-button w-full sm:w-auto rounded-sm inline-flex items-center justify-center gap-2 px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            {isProcessing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            STAMP &amp; SAVE PDF
          </button>
        </div>

        {/* Right: Viewfinder Preview */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center">
          <div className="lcd-screen rounded-sm p-4 w-full flex flex-col items-center">
            <div className="w-full max-w-[240px] aspect-[1/1.414] bg-[#FAF6EE] text-[#171614] border border-[#3C3933] shadow-lg relative overflow-hidden p-5 flex flex-col justify-between">
              <div className="space-y-2 opacity-25 select-none">
                <div className="h-3 w-2/3 bg-stone-800" />
                <div className="h-2 w-full bg-stone-500" />
                <div className="h-2 w-5/6 bg-stone-500" />
                <div className="h-2 w-4/5 bg-stone-500" />
                <div className="mt-4 h-20 w-full bg-stone-300" />
                <div className="h-2 w-full bg-stone-500" />
                <div className="h-2 w-3/4 bg-stone-500" />
              </div>

              {text.trim() && (
                <div
                  className={`pointer-events-none absolute inset-0 flex justify-center px-3 text-center font-medium select-none ${
                    position === 'footer' ? 'items-end pb-10' : 'items-center'
                  }`}
                >
                  <span
                    style={{
                      color: colorHex,
                      opacity,
                      fontSize: `${Math.max(10, Math.round(fontSize * 0.42))}px`,
                      transform: position === 'diagonal' ? 'rotate(-38deg)' : 'none',
                    }}
                  >
                    {text}
                  </span>
                </div>
              )}

              {pageNumberPos !== 'none' && (
                <div
                  className={`pointer-events-none absolute font-mono text-[10px] text-stone-700 ${
                    pageNumberPos === 'bottom-center'
                      ? 'bottom-2.5 inset-x-0 text-center'
                      : pageNumberPos === 'bottom-right'
                        ? 'bottom-2.5 right-3.5'
                        : 'top-2.5 right-3.5'
                  }`}
                >
                  1 / 12
                </div>
              )}
            </div>
            <span className="mt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E877B]">
              PREVIEW MONITOR
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
