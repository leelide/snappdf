export type CompressionMode = 'smart' | 'raster';

export type CompressionQuality = 'low' | 'medium' | 'high';

export type FileStatus = 'idle' | 'compressing' | 'done' | 'error';

export interface PdfJob {
  id: string;
  file: File;
  originalSize: number;
  status: FileStatus;
  progress: number; // 0 - 100
  statusText?: string;
  compressedBlob?: Blob;
  compressedSize?: number;
  errorMessage?: string;
  modeUsed?: CompressionMode;
  qualityUsed?: CompressionQuality;
}

export interface QualityPresetInfo {
  id: CompressionQuality;
  label: string;
  smartDesc: string;
  rasterDesc: string;
  gsSetting: 'screen' | 'ebook' | 'printer';
  rasterScale: number;
  jpegQuality: number;
}

export const QUALITY_PRESETS: Record<CompressionQuality, QualityPresetInfo> = {
  low: {
    id: 'low',
    label: '極致最小',
    smartDesc: '72 DPI・體積最小',
    rasterDesc: '72 DPI・JPG 55%',
    gsSetting: 'screen',
    rasterScale: 1.0,
    jpegQuality: 0.55,
  },
  medium: {
    id: 'medium',
    label: '均衡推薦',
    smartDesc: '150 DPI・清晰省空間',
    rasterDesc: '108 DPI・JPG 72%',
    gsSetting: 'ebook',
    rasterScale: 1.5,
    jpegQuality: 0.72,
  },
  high: {
    id: 'high',
    label: '高畫質',
    smartDesc: '300 DPI・接近原檔',
    rasterDesc: '144 DPI・JPG 85%',
    gsSetting: 'printer',
    rasterScale: 2.0,
    jpegQuality: 0.85,
  },
};
