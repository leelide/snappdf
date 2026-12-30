import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownCircle,
  ArrowUp,
  ArrowUpCircle,
  Bookmark,
  Check,
  CheckSquare,
  ChevronDown,
  Copy,
  Crop,
  Download,
  EyeOff,
  FileDiff,
  FileImage,
  FilePlus2,
  FileText,
  FileUp,
  FolderOpen,
  Hand,
  Hash,
  Highlighter,
  Image as ImageIcon,
  Languages,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  MousePointer,
  PanelLeft,
  PanelRight,
  PenLine,
  PenTool,
  Plus,
  Printer,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  ScanText,
  Scissors,
  Search,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Stamp,
  Trash2,
  Type,
  Undo2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  QUALITY_PRESETS,
  type CompressionMode,
  type CompressionQuality,
} from './types/pdf';
import { compressWithGhostscript } from './lib/smartCompress';
import { compressWithRaster } from './lib/rasterCompress';
import {
  createDemoSamplePdfFile,
  exportOrganizedPdf,
  loadPdfPagesForOrganize,
  type OrganizedPageItem,
  type SourcePdfEntry,
} from './lib/pdfOrganize';
import {
  deletePdfPageBytes,
  extractPdfPagesToBlob,
  insertBlankPdfPageBytes,
  mergePdfFilesIntoBytes,
  reorderPdfPageBytes,
  rotatePdfPageBytes,
} from './lib/pdfDirectPageOps';
import {
  applyWatermarkAndPageNumbers,
  type PageNumberPosition,
  type WatermarkPosition,
} from './lib/pdfWatermark';
import { applyBatesNumbering, type BatesPosition } from './lib/pdfBates';
import { cropPdfPages, splitPdfByPageCount } from './lib/pdfCropAndSplit';
import {
  DEFAULT_ANNOTATION_LAYER,
  exportAnnotatedPdf,
  type AnnotationKind,
  type PdfAnnotation,
  type PdfLayer,
} from './lib/pdfAnnotate';
import {
  computeMeasurementValue,
  type MeasureKind,
  type MeasurePoint,
  type MeasureUnit,
  type PdfMeasurement,
} from './lib/pdfMeasure';
import { compareTwoPdfs, type ComparedPageResult } from './lib/pdfCompare';
import {
  imagesToPdf,
  pdfToImages,
  type ImageMarginMode,
  type RenderedPdfPageImage,
} from './lib/pdfConvert';
import {
  extractPageDataOnDemand,
  loadDocumentMetadataAsync,
  openPdfDocumentFast,
  renderPageSnapshotDataUrl,
  type LoadedDocumentPage,
  type PdfNativeLayer,
  type PdfOutlineItem,
} from './lib/pdfViewer';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
import type { OptionalContentConfig } from 'pdfjs-dist/types/src/display/optional_content_config';
import { protectPdfWithPassword, unlockPdfWithPassword } from './lib/pdfProtect';
import {
  exportRedactedPdf,
  exportSignedPdf,
  type PlacedSignature,
  type RedactionBox,
} from './lib/pdfSignAndRedact';
import {
  exportPagesTextToDocx,
  exportSearchableOcrPdf,
  runLocalOcrOnPdf,
  type OcrLanguage,
  type OcrPageResult,
} from './lib/pdfOcrAndExport';
import {
  exportFormPdf,
  extractPdfFormFields,
  type FormFieldKind,
  type PdfFormFieldItem,
} from './lib/pdfForms';
import {
  exportNativeEditedPdf,
  extractNativeEditablePage,
  type NativeImageBlockItem,
  type NativeTextBlockItem,
} from './lib/pdfNativeEdit';
import {
  clearTranslationCache,
  exportBilingualToDocx,
  getQuotaStatus,
  loadTranslationSettings,
  saveTranslationSettings,
  translateText,
  TranslationQuotaError,
  type QuotaStatus,
  type TranslationSettings,
} from './lib/pdfTranslate';
import { BookmarksPanel } from './components/BookmarksPanel';
import {
  CanvasOverlay,
  type AnnotateSubTool,
  type TextAnnotationDefaults,
} from './components/CanvasOverlay';
import { FormInspector } from './components/FormInspector';
import { FormPageOverlay } from './components/FormPageOverlay';
import { LayersPanel } from './components/LayersPanel';
import { NativeEditInspector } from './components/NativeEditInspector';
import { NativeEditOverlay } from './components/NativeEditOverlay';
import { OrganizeGridCanvas } from './components/OrganizeGridCanvas';
import { PdfTextLayerOverlay } from './components/PdfTextLayerOverlay';
import { SignaturePadModal } from './components/SignaturePadModal';
import {
  TranslateInspector,
  type SelectionTranslationState,
} from './components/TranslateInspector';
import { VirtualPdfPageCanvas } from './components/VirtualPdfPageCanvas';
import { VirtualThumbnail } from './components/VirtualThumbnail';
import {
  canShareFiles,
  formatBytes,
  getCompressedFilename,
  sharePdfFile,
  triggerDownload,
} from './lib/format';

type TopView = 'home' | 'tools' | 'document';
type OpenMenuId = 'file' | 'edit' | 'view' | 'window' | 'help' | null;

type EditorTool =
  | 'compress'
  | 'organize'
  | 'crop'
  | 'watermark'
  | 'bates'
  | 'annotate'
  | 'measure'
  | 'compare'
  | 'sign'
  | 'forms'
  | 'edit-content'
  | 'redact'
  | 'protect'
  | 'translate'
  | 'ocr-export'
  | 'img-to-pdf'
  | 'pdf-to-img';

const TOOL_GROUPS: Array<{
  title: string;
  items: Array<{ id: EditorTool; label: string; desc: string; icon: typeof Minimize2 }>;
}> = [
  {
    title: '最佳化與轉檔',
    items: [
      { id: 'compress', label: '壓縮 PDF', desc: '智慧保留文字或極致轉圖縮小體積', icon: Minimize2 },
      { id: 'translate', label: '翻譯 PDF', desc: '反白即時翻譯與逐頁／整份雙語對照', icon: Languages },
      { id: 'ocr-export', label: 'OCR 與 Word 匯出', desc: '本機掃描辨識並匯出 .docx / .txt', icon: ScanText },
      { id: 'img-to-pdf', label: '圖片轉 PDF', desc: 'JPG / PNG 裝訂成 A4 留白或滿版', icon: FileImage },
      { id: 'pdf-to-img', label: 'PDF 轉圖片', desc: '匯出高解析 JPEG / PNG 圖片', icon: ImageIcon },
    ],
  },
  {
    title: '編輯與安全防護',
    items: [
      { id: 'edit-content', label: '編輯原文字/圖片', desc: '直接修改 PDF 既有文字與替換圖片', icon: Type },
      { id: 'forms', label: '表單填寫/建立', desc: '填寫 AcroForm 欄位或新增輸入欄', icon: CheckSquare },
      { id: 'sign', label: '手寫電子簽名', desc: '觸控/滑鼠手寫簽名或上傳簽名檔蓋印', icon: PenLine },
      { id: 'redact', label: '個資塗黑遮罩', desc: '徹底塗黑敏感文字與金額防止複製', icon: EyeOff },
      { id: 'protect', label: '密碼加密 / 解密', desc: '設定 128-bit 開啟密碼或解除保護', icon: Lock },
      { id: 'watermark', label: '浮水印 / 頁首尾', desc: '文字、Logo 圖片、頁碼與頁面底色', icon: Stamp },
      { id: 'bates', label: '貝氏編號', desc: '跨檔案連續專屬識別碼（工程/合約）', icon: Hash },
    ],
  },
  {
    title: '頁面組織',
    items: [
      { id: 'organize', label: '合併與拆分', desc: '拖曳調序、旋轉、刪除、空白頁與拆分', icon: Layers },
      { id: 'crop', label: '裁切白邊', desc: '設定上下左右公釐裁切 CropBox', icon: Crop },
    ],
  },
  {
    title: '審閱與圖面測量',
    items: [
      { id: 'annotate', label: '審閱標註', desc: '畫筆、便利貼、超連結、雲朵框與圖章', icon: PenTool },
      { id: 'measure', label: '比例尺測量', desc: '1:50 / 1:100 圖面距離、周長與面積', icon: Ruler },
      { id: 'compare', label: '版本比較', desc: '兩版 PDF 像素差異高亮比對', icon: FileDiff },
    ],
  },
];

type MobilePane = 'canvas' | 'pages' | 'inspector';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ElectronOpenFilePayload {
  name: string;
  path?: string;
  autoCompress?: boolean;
  buffer: ArrayBuffer;
}

declare global {
  interface Window {
    electronAPI?: {
      signalReady: () => void;
      onOpenPdfFiles: (
        callback: (files: ElectronOpenFilePayload[]) => void
      ) => () => void;
      saveCompressedNextToSource?: (
        sourcePath: string,
        buffer: ArrayBuffer
      ) => Promise<string>;
    };
  }
}

const TOOL_RIBBON: Array<{
  id: EditorTool;
  label: string;
  icon: typeof Minimize2;
}> = [
  { id: 'compress', label: '壓縮 PDF', icon: Minimize2 },
  { id: 'organize', label: '頁面編輯/合併', icon: Layers },
  { id: 'edit-content', label: '編輯原文字/圖片', icon: Type },
  { id: 'forms', label: '表單填寫/建立', icon: CheckSquare },
  { id: 'crop', label: '裁切白邊', icon: Crop },
  { id: 'watermark', label: '浮水印 / 頁首尾', icon: Stamp },
  { id: 'bates', label: '貝氏編號', icon: Hash },
  { id: 'sign', label: '手寫電子簽名', icon: PenLine },
  { id: 'redact', label: '個資塗黑遮罩', icon: EyeOff },
  { id: 'protect', label: '密碼加密 / 解密', icon: Lock },
  { id: 'annotate', label: '審閱標註', icon: PenTool },
  { id: 'measure', label: '比例尺測量', icon: Ruler },
  { id: 'compare', label: '版本比較', icon: FileDiff },
  { id: 'translate', label: '翻譯 PDF', icon: Languages },
  { id: 'ocr-export', label: 'OCR 與 Word 匯出', icon: ScanText },
  { id: 'img-to-pdf', label: '圖片轉 PDF', icon: FileImage },
  { id: 'pdf-to-img', label: 'PDF 轉圖片', icon: ImageIcon },
];

const WATERMARK_COLORS = [
  { label: '炭墨黑', hex: '#171614' },
  { label: '香檳金', hex: '#C81432' },
  { label: '暖霧灰', hex: '#78716C' },
  { label: '胭脂紅', hex: '#991B1B' },
];

const BG_TINTS = [
  { label: '無底色', hex: 'none' },
  { label: '暖米紙', hex: '#F6F1E7' },
  { label: '柔霧藍', hex: '#EEF2F6' },
  { label: '護眼綠', hex: '#EEF5EE' },
];

const STAMP_LABELS = ['已核准 APPROVED', '機密 CONFIDENTIAL', '草稿 DRAFT', '需修訂 REVISED'];

export function App() {
  const [topView, setTopView] = useState<TopView>('document');
  const [openMenu, setOpenMenu] = useState<OpenMenuId>(null);
  const [recentFiles, setRecentFiles] = useState<File[]>([]);
  const [showPropertiesModal, setShowPropertiesModal] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [activeTool, setActiveTool] = useState<EditorTool>('compress');
  const [isToolPickerOpen, setIsToolPickerOpen] = useState(false);
  const [isTopToolMenuOpen, setIsTopToolMenuOpen] = useState(false);
  const [, setMobilePane] = useState<MobilePane>('canvas');
  const [showLeftPane, setShowLeftPane] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [showRightPane, setShowRightPane] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [zoom, setZoom] = useState(100);
  const [viewRotation, setViewRotation] = useState(0);
  const [canvasToolMode, setCanvasToolMode] = useState<'select' | 'hand'>('select');
  const [isZoomMenuOpen, setIsZoomMenuOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const canvasContainerRef = useRef<HTMLElement>(null);
  const panStateRef = useRef<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  // Active document state
  const [activeFile, setActiveFile] = useState<File | null>(null);
  const [activePdfDoc, setActivePdfDoc] = useState<PDFDocumentProxy | null>(null);
  const activeLoadingTaskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const [ocgConfig, setOcgConfig] = useState<OptionalContentConfig | null>(null);
  const [ocgRevision, setOcgRevision] = useState(0);
  const [docPages, setDocPages] = useState<LoadedDocumentPage[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [docLoadProgress, setDocLoadProgress] = useState('');
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Compress state
  const [compressMode, setCompressMode] = useState<CompressionMode>('smart');
  const [compressQuality, setCompressQuality] = useState<CompressionQuality>('medium');
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressProgress, setCompressProgress] = useState(0);
  const [compressStatusText, setCompressStatusText] = useState('');
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [compressNotice, setCompressNotice] = useState<string | null>(null);
  const [autoSavedPath, setAutoSavedPath] = useState<string | null>(null);
  const compressAbortRef = useRef<AbortController | null>(null);

  // Organize & Split state
  const [orgSources, setOrgSources] = useState<Map<string, SourcePdfEntry>>(new Map());
  const [orgPages, setOrgPages] = useState<OrganizedPageItem[]>([]);
  const [dragThumbIndex, setDragThumbIndex] = useState<number | null>(null);
  const [splitPagesPerFile, setSplitPagesPerFile] = useState(5);
  const [isExportingOrg, setIsExportingOrg] = useState(false);

  // Crop state (mm)
  const [cropTop, setCropTop] = useState(10);
  const [cropRight, setCropRight] = useState(10);
  const [cropBottom, setCropBottom] = useState(10);
  const [cropLeft, setCropLeft] = useState(10);
  const [isCropping, setIsCropping] = useState(false);

  // Watermark / Header / Footer / Logo / BG state
  const [wmText, setWmText] = useState('CONFIDENTIAL · 僅供內部閱覽');
  const [wmOpacity, setWmOpacity] = useState(0.22);
  const [wmFontSize, setWmFontSize] = useState(32);
  const [wmColor, setWmColor] = useState('#171614');
  const [wmPosition, setWmPosition] = useState<WatermarkPosition>('diagonal');
  const [pageNumberPos, setPageNumberPos] =
    useState<PageNumberPosition>('bottom-center');
  const [headerText, setHeaderText] = useState('');
  const [footerText, setFooterText] = useState('');
  const [bgColorHex, setBgColorHex] = useState('none');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [logoScale, setLogoScale] = useState(0.25);
  const [logoOpacity, setLogoOpacity] = useState(0.22);
  const [isStamping, setIsStamping] = useState(false);

  // Bates numbering state
  const [batesFiles, setBatesFiles] = useState<File[]>([]);
  const [batesPrefix, setBatesPrefix] = useState('PRJ-');
  const [batesSuffix, setBatesSuffix] = useState('');
  const [batesStart, setBatesStart] = useState(1);
  const [batesDigits, setBatesDigits] = useState(4);
  const [batesPos, setBatesPos] = useState<BatesPosition>('bottom-right');
  const [batesColor, setBatesColor] = useState('#171614');
  const [isApplyingBates, setIsApplyingBates] = useState(false);

  // Annotate & Layers state
  const [annSubTool, setAnnSubTool] = useState<AnnotateSubTool>('select');
  const [annKind, setAnnKind] = useState<AnnotationKind>('cloud');
  const [annColor, setAnnColor] = useState('#DC2626');
  const [annHighlightOpacity, setAnnHighlightOpacity] = useState(0.38);
  const [annStrokeWidth, setAnnStrokeWidth] = useState(2.4);
  const [annText, setAnnText] = useState('請確認此處尺寸');
  const [annStamp, setAnnStamp] = useState(STAMP_LABELS[0]);
  const [annTextDefaults, setAnnTextDefaults] = useState<TextAnnotationDefaults>({
    fontSize: 13,
    bold: true,
    bgColor: '#FFFFFF',
    bgOpacity: 0.92,
    borderStyle: 'solid',
    textAlign: 'left',
  });
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [annLayers, setAnnLayers] = useState<PdfLayer[]>([DEFAULT_ANNOTATION_LAYER]);
  const [activeLayerId, setActiveLayerId] = useState<string>(DEFAULT_ANNOTATION_LAYER.id);
  const [nativeLayers, setNativeLayers] = useState<PdfNativeLayer[]>([]);
  const nativeLayerAbortRef = useRef<AbortController | null>(null);
  const [isExportingAnn, setIsExportingAnn] = useState(false);

  // Measure state
  const [measureKind, setMeasureKind] = useState<MeasureKind>('distance');
  const [measureScaleRatio, setMeasureScaleRatio] = useState(100);
  const [measureUnit, setMeasureUnit] = useState<MeasureUnit>('m');
  const [measurements, setMeasurements] = useState<PdfMeasurement[]>([]);
  const [draftMeasurePoints, setDraftMeasurePoints] = useState<MeasurePoint[]>([]);

  // Compare state
  const [compareFileB, setCompareFileB] = useState<File | null>(null);
  const [compareResults, setCompareResults] = useState<ComparedPageResult[]>([]);
  const [compareViewMode, setCompareViewMode] = useState<'diff' | 'side-by-side'>('diff');
  const [isComparing, setIsComparing] = useState(false);
  const [compareProgress, setCompareProgress] = useState('');

  // Image -> PDF state
  const [imgFiles, setImgFiles] = useState<
    Array<{ id: string; file: File; previewUrl: string }>
  >([]);
  const [imgMarginMode, setImgMarginMode] = useState<ImageMarginMode>('editorial');
  const [isBuildingImgPdf, setIsBuildingImgPdf] = useState(false);

  // PDF -> Image state
  const [exportImgFormat, setExportImgFormat] = useState<'png' | 'jpeg'>('jpeg');
  const [renderedImages, setRenderedImages] = useState<RenderedPdfPageImage[]>([]);
  const [isRenderingImages, setIsRenderingImages] = useState(false);
  const [renderImgProgress, setRenderImgProgress] = useState('');

  // Bookmarks, Layers & Search (Ctrl+F) state
  const [docOutline, setDocOutline] = useState<PdfOutlineItem[]>([]);
  const [leftSidebarTab, setLeftSidebarTab] = useState<'pages' | 'bookmarks' | 'layers'>('pages');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatchCursor, setSearchMatchCursor] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Signature & Redaction state
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [activeSignatureDataUrl, setActiveSignatureDataUrl] = useState<string | null>(null);
  const [signatureWidthRatio, setSignatureWidthRatio] = useState(0.24);
  const [placedSignatures, setPlacedSignatures] = useState<PlacedSignature[]>([]);
  const [isExportingSign, setIsExportingSign] = useState(false);
  const [redactions, setRedactions] = useState<RedactionBox[]>([]);
  const [isExportingRedact, setIsExportingRedact] = useState(false);
  const sigUploadInputRef = useRef<HTMLInputElement>(null);

  // Protect / Unlock state
  const [protectPassword, setProtectPassword] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [isProtecting, setIsProtecting] = useState(false);

  // OCR & Word export state
  const [ocrLang, setOcrLang] = useState<OcrLanguage>('chi_tra+eng');
  const [ocrResults, setOcrResults] = useState<OcrPageResult[]>([]);
  const [isRunningOcr, setIsRunningOcr] = useState(false);
  const [isExportingOcrPdf, setIsExportingOcrPdf] = useState(false);
  const [ocrStatusText, setOcrStatusText] = useState('');
  const [ocrProgressPct, setOcrProgressPct] = useState(0);

  // AcroForm interactive form state
  const [formFields, setFormFields] = useState<PdfFormFieldItem[]>([]);
  const [isLoadingForms, setIsLoadingForms] = useState(false);
  const [isExportingForm, setIsExportingForm] = useState(false);
  const [formCreateKind, setFormCreateKind] = useState<FormFieldKind | null>(null);
  const [selectedFormFieldId, setSelectedFormFieldId] = useState<string | null>(null);
  const [flattenFormOnExport, setFlattenFormOnExport] = useState(false);

  // Native PDF text & image editing state (MuPDF)
  const [nativeTextBlocks, setNativeTextBlocks] = useState<NativeTextBlockItem[]>([]);
  const [nativeImageBlocks, setNativeImageBlocks] = useState<NativeImageBlockItem[]>([]);
  const [selectedNativeId, setSelectedNativeId] = useState<string | null>(null);
  const [nativeInsertMode, setNativeInsertMode] = useState<'select' | 'add-text' | 'add-image'>('select');
  const [isScanningNative, setIsScanningNative] = useState(false);
  const [isExportingNative, setIsExportingNative] = useState(false);
  const [nativeExportProgress, setNativeExportProgress] = useState('');
  const scannedNativePagesRef = useRef<Set<number>>(new Set());
  const nativeNewImgInputRef = useRef<HTMLInputElement>(null);
  const pendingNewImagePosRef = useRef<{ pageIndex: number; x: number; y: number } | null>(null);

  // Note reply input draft
  const [noteReplyDraft, setNoteReplyDraft] = useState('');

  // Inline page editing (directly inside thumbnail sidebar & page preview without switching tools)
  const [sidebarDragIndex, setSidebarDragIndex] = useState<number | null>(null);
  const [sidebarDropIndex, setSidebarDropIndex] = useState<number | null>(null);
  const [selectedThumbPages, setSelectedThumbPages] = useState<Set<number>>(() => new Set());
  const [pdfPageUndoStack, setPdfPageUndoStack] = useState<Uint8Array[]>([]);
  const [isMutatingPages, setIsMutatingPages] = useState(false);

  // Translation state
  const [sourceLang, setSourceLang] = useState<string>('auto');
  const [targetLang, setTargetLang] = useState<string>('zh-TW');
  const [autoTranslateSelection, setAutoTranslateSelection] = useState(false);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [translatingKey, setTranslatingKey] = useState<string | null>(null);
  const [translateApiError, setTranslateApiError] = useState<string | null>(null);
  const [selectionTranslateState, setSelectionTranslateState] =
    useState<SelectionTranslationState | null>(null);
  const [selectionPopover, setSelectionPopover] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);
  const [translateBatchProgress, setTranslateBatchProgress] = useState<{
    active: boolean;
    scope: 'page' | 'document';
    done: number;
    total: number;
    currentPageNum: number;
  } | null>(null);
  const [translateSettings, setTranslateSettings] = useState<TranslationSettings>(() =>
    loadTranslationSettings()
  );
  const [quotaStatus, setQuotaStatus] = useState<QuotaStatus>(() =>
    getQuotaStatus(loadTranslationSettings())
  );
  const translateAbortRef = useRef<AbortController | null>(null);
  const selectionTranslateAbortRef = useRef<AbortController | null>(null);
  const docLoadAbortRef = useRef<AbortController | null>(null);
  const activeFileBytesRef = useRef<Uint8Array | null>(null);
  const [baseOrgSourceId, setBaseOrgSourceId] = useState<string | null>(null);

  const refreshQuotaStatus = useCallback((settingsOverride?: TranslationSettings) => {
    setQuotaStatus(getQuotaStatus(settingsOverride ?? translateSettings));
  }, [translateSettings]);

  const handleUpdateTranslateSettings = useCallback((next: TranslationSettings) => {
    setTranslateSettings(next);
    saveTranslationSettings(next);
    setQuotaStatus(getQuotaStatus(next));
    setTranslateApiError(null);
  }, []);

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );

  const openPdfInputRef = useRef<HTMLInputElement>(null);
  const mergePdfInputRef = useRef<HTMLInputElement>(null);
  const inlineMergeInputRef = useRef<HTMLInputElement>(null);
  const batesInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const compareInputRef = useRef<HTMLInputElement>(null);
  const addImagesInputRef = useRef<HTMLInputElement>(null);
  const canvasPageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const openPdfDocument = useCallback(async (file: File) => {
    compressAbortRef.current?.abort();
    translateAbortRef.current?.abort();
    selectionTranslateAbortRef.current?.abort();
    docLoadAbortRef.current?.abort();
    nativeLayerAbortRef.current?.abort();
    const docController = new AbortController();
    docLoadAbortRef.current = docController;
    activeFileBytesRef.current = null;
    setBaseOrgSourceId(null);

    if (activeLoadingTaskRef.current) {
      void activeLoadingTaskRef.current.destroy();
      activeLoadingTaskRef.current = null;
    }

    setActiveFile(file);
    setActivePdfDoc(null);
    setOcgConfig(null);
    setOcgRevision(0);
    setRecentFiles((prev) => [
      file,
      ...prev.filter((f) => f.name !== file.name || f.size !== file.size),
    ].slice(0, 5));
    setDocPages([]);
    setOrgPages([]);
    setOrgSources(new Map());
    setCompressedBlob(null);
    setGlobalError(null);
    setRenderedImages([]);
    setAnnotations([]);
    setSelectedAnnotationId(null);
    setNativeLayers([]);
    setMeasurements([]);
    setDraftMeasurePoints([]);
    setCompareResults([]);
    setPlacedSignatures([]);
    setRedactions([]);
    setOcrResults([]);
    setFormFields([]);
    setFormCreateKind(null);
    setSelectedFormFieldId(null);
    setNativeTextBlocks([]);
    setNativeImageBlocks([]);
    setSelectedNativeId(null);
    scannedNativePagesRef.current = new Set();
    setSelectedThumbPages(new Set());
    setPdfPageUndoStack([]);
    setTranslations({});
    setTranslateApiError(null);
    setSelectionTranslateState(null);
    setSelectionPopover(null);
    setTranslateBatchProgress(null);
    setDocOutline([]);
    setActivePageIndex(0);
    setIsLoadingDoc(true);
    setDocLoadProgress('正在開啟文件...');

    try {
      const session = await openPdfDocumentFast(file);
      if (docController.signal.aborted) {
        void session.loadingTask.destroy();
        return;
      }

      activeLoadingTaskRef.current = session.loadingTask;
      activeFileBytesRef.current = session.rawBytes;
      setActivePdfDoc(session.pdfDoc);
      setDocPages(session.pages);
      setIsLoadingDoc(false);
      setDocLoadProgress('');

      // Load bookmarks & CAD/OCG layers asynchronously so Page 1 appears immediately
      void loadDocumentMetadataAsync(session.pdfDoc)
        .then((meta) => {
          if (docController.signal.aborted) return;
          setDocOutline(meta.outline);
          setNativeLayers(meta.nativeLayers);
          setOcgConfig(meta.ocgConfig);
        })
        .catch(() => {
          // Ignore non-critical metadata failures
        });
    } catch (err) {
      if (!docController.signal.aborted) {
        setGlobalError(err instanceof Error ? err.message : '無法開啟此 PDF 檔案');
      }
      setIsLoadingDoc(false);
      setDocLoadProgress('');
    }
  }, []);

  // Lazily populate Organize mode from already-opened docPages without re-parsing the PDF
  useEffect(() => {
    if (activeTool !== 'organize' || !activeFile) return;
    const rawBytes = activeFileBytesRef.current;
    if (!rawBytes || docPages.length === 0 || orgPages.length > 0) return;

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      const sourceId = baseOrgSourceId ?? crypto.randomUUID();
      setBaseOrgSourceId(sourceId);
      const sourceMap = new Map<string, SourcePdfEntry>();
      sourceMap.set(sourceId, { id: sourceId, name: activeFile.name, bytes: rawBytes });
      setOrgSources(sourceMap);
      setOrgPages(
        docPages.map((p) => ({
          id: crypto.randomUUID(),
          sourceFileId: sourceId,
          sourceFileName: activeFile.name,
          sourcePageIndex: p.pageNumber - 1,
          rotation: 0,
          selected: true,
          thumbnailUrl: p.thumbnailUrl,
        }))
      );
    });

    return () => {
      cancelled = true;
    };
  }, [activeTool, activeFile, docPages, orgPages.length, baseOrgSourceId]);

  const handlePageDataReady = useCallback(
    (
      pageNumber: number,
      data: {
        width: number;
        height: number;
        text: string;
        paragraphs: string[];
        textContent: LoadedDocumentPage['textContent'];
        baseViewport: LoadedDocumentPage['baseViewport'];
      }
    ) => {
      setDocPages((prev) =>
        prev.map((p) =>
          p.pageNumber === pageNumber
            ? {
                ...p,
                width: data.width,
                height: data.height,
                text: data.text,
                paragraphs: data.paragraphs,
                textContent: data.textContent,
                baseViewport: data.baseViewport,
                textLoaded: true,
              }
            : p
        )
      );
    },
    []
  );

  const handleThumbnailReady = useCallback((pageNumber: number, url: string) => {
    setDocPages((prev) =>
      prev.map((p) => (p.pageNumber === pageNumber ? { ...p, thumbnailUrl: url } : p))
    );
    setOrgPages((prev) =>
      prev.map((o) =>
        o.sourceFileId === baseOrgSourceId &&
        o.sourcePageIndex === pageNumber - 1 &&
        !o.thumbnailUrl
          ? { ...o, thumbnailUrl: url }
          : o
      )
    );
  }, [baseOrgSourceId]);

  const closeActiveFile = useCallback(() => {
    docLoadAbortRef.current?.abort();
    nativeLayerAbortRef.current?.abort();
    if (activeLoadingTaskRef.current) {
      void activeLoadingTaskRef.current.destroy();
      activeLoadingTaskRef.current = null;
    }
    activeFileBytesRef.current = null;
    setBaseOrgSourceId(null);
    setActiveFile(null);
    setActivePdfDoc(null);
    setOcgConfig(null);
    setOcgRevision(0);
    setDocPages([]);
    setOrgPages([]);
    setOrgSources(new Map());
    setCompressedBlob(null);
    setRenderedImages([]);
    setAnnotations([]);
    setSelectedAnnotationId(null);
    setNativeLayers([]);
    nativeLayerAbortRef.current?.abort();
    setMeasurements([]);
    setCompareResults([]);
    setPlacedSignatures([]);
    setRedactions([]);
    translateAbortRef.current?.abort();
    selectionTranslateAbortRef.current?.abort();
    setOcrResults([]);
    setFormFields([]);
    setFormCreateKind(null);
    setSelectedFormFieldId(null);
    setNativeTextBlocks([]);
    setNativeImageBlocks([]);
    setSelectedNativeId(null);
    scannedNativePagesRef.current = new Set();
    setSelectedThumbPages(new Set());
    setPdfPageUndoStack([]);
    setTranslations({});
    setTranslateApiError(null);
    setSelectionTranslateState(null);
    setSelectionPopover(null);
    setTranslateBatchProgress(null);
    setDocOutline([]);
    setIsSearchOpen(false);
  }, []);

  const jumpToPage = useCallback((index: number) => {
    setActivePageIndex(index);
    setMobilePane('canvas');
    const el = canvasPageRefs.current.get(index);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const adjustZoomAnchored = useCallback((updater: (prev: number) => number) => {
    setZoom((prev) => {
      const next = Math.min(300, Math.max(30, updater(prev)));
      if (next === prev) return prev;
      const el = canvasContainerRef.current;
      if (el && el.scrollHeight > 0) {
        const ratioY = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight;
        const ratioX = (el.scrollLeft + el.clientWidth / 2) / Math.max(1, el.scrollWidth);
        requestAnimationFrame(() => {
          const c = canvasContainerRef.current;
          if (!c) return;
          c.scrollTop = Math.max(0, ratioY * c.scrollHeight - c.clientHeight / 2);
          c.scrollLeft = Math.max(0, ratioX * c.scrollWidth - c.clientWidth / 2);
        });
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      if (topView !== 'document') return;
      e.preventDefault();
      const step = Math.abs(e.deltaY) < 40 ? 6 : 12;
      adjustZoomAnchored((z) => (e.deltaY < 0 ? z + step : z - step));
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [topView, adjustZoomAnchored]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      const isEditingField =
        targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT';

      if (e.key === 'Escape') {
        setOpenMenu(null);
        setIsToolPickerOpen(false);
        setShowPropertiesModal(false);
        setShowAboutModal(false);
        setShowShortcutsModal(false);
        setIsSearchOpen(false);
        setSelectedAnnotationId(null);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAnnotationId && !isEditingField) {
        e.preventDefault();
        setAnnotations((prev) => prev.filter((a) => a.id !== selectedAnnotationId));
        setSelectedAnnotationId(null);
        return;
      }

      // Single-key reading & navigation shortcuts (when not typing in inputs)
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !isEditingField) {
        const total = activeTool === 'organize' ? orgPages.length : docPages.length;
        if ((e.key === 'PageDown' || e.key === 'ArrowRight') && total > 0) {
          e.preventDefault();
          jumpToPage(Math.min(total - 1, activePageIndex + 1));
          return;
        }
        if ((e.key === 'PageUp' || e.key === 'ArrowLeft') && total > 0) {
          e.preventDefault();
          jumpToPage(Math.max(0, activePageIndex - 1));
          return;
        }
        if (e.key === 'Home' && total > 0) {
          e.preventDefault();
          jumpToPage(0);
          return;
        }
        if (e.key === 'End' && total > 0) {
          e.preventDefault();
          jumpToPage(total - 1);
          return;
        }
        if (e.key.toLowerCase() === 'h' && topView === 'document') {
          e.preventDefault();
          setCanvasToolMode((m) => (m === 'hand' ? 'select' : 'hand'));
          return;
        }
        if (e.key.toLowerCase() === 'v' && activeTool === 'annotate') {
          e.preventDefault();
          setAnnSubTool('select');
          return;
        }
        if (e.key === '?' && topView === 'document') {
          e.preventDefault();
          setShowShortcutsModal((v) => !v);
          return;
        }
      }

      if (!e.ctrlKey && !e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === '=' || key === '+' || e.code === 'NumpadAdd') {
        e.preventDefault();
        adjustZoomAnchored((z) => z + 15);
      } else if (key === '-' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        adjustZoomAnchored((z) => z - 15);
      } else if (key === '0' || e.code === 'Numpad0') {
        e.preventDefault();
        adjustZoomAnchored(() => 100);
      } else if (key === 'f' && activeFile) {
        e.preventDefault();
        setTopView('document');
        setIsSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 50);
      } else if (key === 'o') {
        e.preventDefault();
        openPdfInputRef.current?.click();
      } else if (key === 'w' && activeFile) {
        e.preventDefault();
        closeActiveFile();
      } else if (key === 'd' && activeFile) {
        e.preventDefault();
        setShowPropertiesModal(true);
      } else if (key === 'p' && activeFile) {
        e.preventDefault();
        window.print();
      } else if (key === 'z') {
        e.preventDefault();
        setAnnotations((prev) => prev.slice(0, -1));
      } else if (key === 'h') {
        e.preventDefault();
        const anyOpen = showLeftPane || showRightPane;
        setShowLeftPane(!anyOpen);
        setShowRightPane(!anyOpen);
      } else if (key === 'l') {
        e.preventDefault();
        if (!document.fullscreenElement) {
          void document.documentElement.requestFullscreen?.();
        } else {
          void document.exitFullscreen?.();
        }
      } else if (key === 'a' && orgPages.length > 0) {
        e.preventDefault();
        setOrgPages((prev) => prev.map((p) => ({ ...p, selected: !e.shiftKey })));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeFile,
    activePageIndex,
    activeTool,
    adjustZoomAnchored,
    closeActiveFile,
    docPages.length,
    jumpToPage,
    orgPages.length,
    selectedAnnotationId,
    showLeftPane,
    showRightPane,
    topView,
  ]);

  const runCompressForFile = useCallback(
    async (
      targetFile: File,
      modeToUse: CompressionMode,
      qualityToUse: CompressionQuality,
      sourcePathForAutoSave?: string
    ) => {
      compressAbortRef.current?.abort();
      const controller = new AbortController();
      compressAbortRef.current = controller;

      const preset = QUALITY_PRESETS[qualityToUse];
      setIsCompressing(true);
      setCompressProgress(5);
      setCompressStatusText('初始化引擎...');
      setGlobalError(null);
      setCompressedBlob(null);
      setCompressNotice(null);
      setAutoSavedPath(null);

      try {
        let blob =
          modeToUse === 'smart'
            ? await compressWithGhostscript({
                file: targetFile,
                preset: preset.gsSetting,
                signal: controller.signal,
                onProgress: (p, text) => {
                  setCompressProgress(p);
                  setCompressStatusText(text);
                },
              })
            : await compressWithRaster({
                file: targetFile,
                scale: preset.rasterScale,
                jpegQuality: preset.jpegQuality,
                signal: controller.signal,
                onProgress: (p, text) => {
                  setCompressProgress(p);
                  setCompressStatusText(text);
                },
              });

        if (blob.size >= targetFile.size) {
          if (modeToUse === 'raster') {
            setCompressStatusText('轉圖後體積較大，改試智慧無損最佳化...');
            const smartFallback = await compressWithGhostscript({
              file: targetFile,
              preset: preset.gsSetting,
              signal: controller.signal,
            });
            if (smartFallback.size < targetFile.size) {
              blob = smartFallback;
              setCompressNotice('偵測到此文件為向量/文字型 PDF，轉圖會變大，已自動切換為智慧無損壓縮。');
            } else {
              blob = new Blob([await targetFile.arrayBuffer()], {
                type: 'application/pdf',
              });
              setCompressNotice('此 PDF 原已高度壓縮（如向量 CAD 圖面），為避免越壓越大已保留原檔大小。');
            }
          } else {
            blob = new Blob([await targetFile.arrayBuffer()], {
              type: 'application/pdf',
            });
            setCompressNotice('此 PDF 原已達最佳壓縮狀態，為避免越壓越大已保留原檔大小。');
          }
        }

        setCompressedBlob(blob);
        setCompressProgress(100);
        setCompressStatusText('處理完成');

        if (sourcePathForAutoSave && window.electronAPI?.saveCompressedNextToSource) {
          const saved = await window.electronAPI.saveCompressedNextToSource(
            sourcePathForAutoSave,
            await blob.arrayBuffer()
          );
          setAutoSavedPath(saved);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setGlobalError(err instanceof Error ? err.message : '壓縮失敗');
      } finally {
        setIsCompressing(false);
      }
    },
    []
  );

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    const unsubscribe = api.onOpenPdfFiles((payload) => {
      const first = payload[0];
      if (!first) return;
      const file = new File([first.buffer], first.name, { type: 'application/pdf' });
      setTopView('document');
      if (first.autoCompress) {
        setActiveTool('compress');
        void openPdfDocument(file);
        void runCompressForFile(file, 'smart', 'medium', first.path);
      } else {
        void openPdfDocument(file);
      }
    });
    api.signalReady();
    return unsubscribe;
  }, [openPdfDocument, runCompressForFile]);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') setInstallPrompt(null);
  };

  const handleCompress = async () => {
    if (!activeFile) return;
    await runCompressForFile(activeFile, compressMode, compressQuality);
  };

  const handleAppendPdfToOrganize = async (files: FileList | File[]) => {
    const pdfs = Array.from(files).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length === 0) return;

    setIsLoadingDoc(true);
    setGlobalError(null);
    try {
      const nextSources = new Map(orgSources);
      const added: OrganizedPageItem[] = [];
      for (const f of pdfs) {
        const res = await loadPdfPagesForOrganize(f);
        nextSources.set(res.source.id, res.source);
        added.push(...res.pages);
      }
      setOrgSources(nextSources);
      setOrgPages((prev) => [...prev, ...added]);
      if (!activeFile) {
        setActiveFile(pdfs[0]);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '合併載入失敗');
    } finally {
      setIsLoadingDoc(false);
    }
  };

  const handleExportOrganized = async (onlySelected: boolean) => {
    const targets = onlySelected ? orgPages.filter((p) => p.selected) : orgPages;
    if (targets.length === 0) return;
    setIsExportingOrg(true);
    setGlobalError(null);
    try {
      const blob = await exportOrganizedPdf(orgSources, targets);
      const base = (activeFile?.name || targets[0].sourceFileName).replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}${onlySelected ? '_split' : '_edited'}.pdf`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '匯出失敗');
    } finally {
      setIsExportingOrg(false);
    }
  };

  const handleApplyOrganizedToCurrentDoc = async () => {
    if (orgPages.length === 0) return;
    setIsExportingOrg(true);
    setGlobalError(null);
    try {
      const blob = await exportOrganizedPdf(orgSources, orgPages);
      const baseName = activeFile?.name || 'edited.pdf';
      const newFile = new File([await blob.arrayBuffer()], baseName, {
        type: 'application/pdf',
      });
      await openPdfDocument(newFile);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '套用頁面編輯失敗');
    } finally {
      setIsExportingOrg(false);
    }
  };

  const handleSplitByCount = async () => {
    if (!activeFile) return;
    setIsExportingOrg(true);
    setGlobalError(null);
    try {
      const { blob, filename } = await splitPdfByPageCount(activeFile, splitPagesPerFile);
      triggerDownload(blob, filename);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '拆分失敗');
    } finally {
      setIsExportingOrg(false);
    }
  };

  const handleCropPdf = async (onlyCurrentPage: boolean) => {
    if (!activeFile) return;
    setIsCropping(true);
    setGlobalError(null);
    try {
      const blob = await cropPdfPages(
        activeFile,
        { top: cropTop, right: cropRight, bottom: cropBottom, left: cropLeft },
        onlyCurrentPage ? activePageIndex : undefined
      );
      const base = activeFile.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}_cropped.pdf`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '裁切失敗');
    } finally {
      setIsCropping(false);
    }
  };

  const handleApplyWatermark = async () => {
    if (!activeFile) return;
    setIsStamping(true);
    setGlobalError(null);
    try {
      const blob = await applyWatermarkAndPageNumbers(activeFile, {
        text: wmText,
        opacity: wmOpacity,
        fontSize: wmFontSize,
        colorHex: wmColor,
        position: wmPosition,
        pageNumberPos,
        headerText,
        footerText,
        bgColorHex,
        logoFile,
        logoScale,
        logoOpacity,
      });
      const base = activeFile.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}_stamped.pdf`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '套用浮水印失敗');
    } finally {
      setIsStamping(false);
    }
  };

  const handleApplyBates = async () => {
    const targets = batesFiles.length > 0 ? batesFiles : activeFile ? [activeFile] : [];
    if (targets.length === 0) return;
    setIsApplyingBates(true);
    setGlobalError(null);
    try {
      const { blob, filename } = await applyBatesNumbering(targets, {
        prefix: batesPrefix,
        suffix: batesSuffix,
        startNumber: batesStart,
        digits: batesDigits,
        fontSize: 10,
        position: batesPos,
        colorHex: batesColor,
      });
      triggerDownload(blob, filename);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '貝氏編號套用失敗');
    } finally {
      setIsApplyingBates(false);
    }
  };

  const handleExportAnnotations = async () => {
    if (!activeFile || annotations.length === 0) return;
    setIsExportingAnn(true);
    setGlobalError(null);
    try {
      const blob = await exportAnnotatedPdf(activeFile, annotations, annLayers);
      const base = activeFile.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}_annotated.pdf`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '匯出標註 PDF 失敗');
    } finally {
      setIsExportingAnn(false);
    }
  };

  const handleUpdateAnnotation = useCallback((id: string, patch: Partial<PdfAnnotation>) => {
    setAnnotations((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  }, []);

  const handleDeleteAnnotation = useCallback((id: string) => {
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
    setSelectedAnnotationId((prev) => (prev === id ? null : prev));
  }, []);

  const applyNativeLayersVisibility = useCallback(
    (nextLayers: PdfNativeLayer[]) => {
      setNativeLayers(nextLayers);
      if (ocgConfig) {
        for (const l of nextLayers) {
          try {
            ocgConfig.setVisibility(l.id, l.visible);
          } catch {
            // Ignore unknown group
          }
        }
      }
      setDocPages((prev) => prev.map((p) => ({ ...p, thumbnailUrl: '' })));
      setOcgRevision((r) => r + 1);
    },
    [ocgConfig]
  );

  const handleToggleNativeLayer = useCallback(
    (layerId: string) => {
      const nextLayers = nativeLayers.map((l) =>
        l.id === layerId ? { ...l, visible: !l.visible } : l
      );
      applyNativeLayersVisibility(nextLayers);
    },
    [nativeLayers, applyNativeLayersVisibility]
  );

  const handleSetAllNativeLayersVisible = useCallback(
    (visible: boolean) => {
      const nextLayers = nativeLayers.map((l) => ({ ...l, visible }));
      applyNativeLayersVisibility(nextLayers);
    },
    [nativeLayers, applyNativeLayersVisibility]
  );

  const handleAddMeasurePoint = (pt: MeasurePoint, pageIdx: number) => {
    const next = [...draftMeasurePoints, pt];
    if (measureKind === 'distance' && next.length === 2) {
      setMeasurements((prev) => [
        ...prev,
        { id: crypto.randomUUID(), pageIndex: pageIdx, kind: 'distance', points: next },
      ]);
      setDraftMeasurePoints([]);
    } else {
      setDraftMeasurePoints(next);
    }
  };

  const handleFinishDraftMeasure = () => {
    if (draftMeasurePoints.length < 2) {
      setDraftMeasurePoints([]);
      return;
    }
    setMeasurements((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        pageIndex: activePageIndex,
        kind: measureKind,
        points: draftMeasurePoints,
      },
    ]);
    setDraftMeasurePoints([]);
  };

  const handleRunCompare = async (fileB: File) => {
    if (!activeFile) return;
    setCompareFileB(fileB);
    setIsComparing(true);
    setGlobalError(null);
    setCompareResults([]);
    try {
      const res = await compareTwoPdfs(activeFile, fileB, (curr, total) => {
        setCompareProgress(`比對第 ${curr} / ${total} 頁...`);
      });
      setCompareResults(res);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '版本比對失敗');
    } finally {
      setIsComparing(false);
      setCompareProgress('');
    }
  };

  const handleExportPdfImages = async () => {
    if (!activeFile) return;
    renderedImages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setRenderedImages([]);
    setIsRenderingImages(true);
    setGlobalError(null);
    try {
      const res = await pdfToImages(activeFile, exportImgFormat, 2.0, (curr, total) => {
        setRenderImgProgress(`轉出第 ${curr} / ${total} 頁...`);
      });
      setRenderedImages(res);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '轉出圖片失敗');
    } finally {
      setIsRenderingImages(false);
      setRenderImgProgress('');
    }
  };

  const handleAddImages = (files: FileList | File[]) => {
    const valid = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) return;
    setImgFiles((prev) => [
      ...prev,
      ...valid.map((file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    ]);
  };

  const handleBuildImagesPdf = async () => {
    if (imgFiles.length === 0) return;
    setIsBuildingImgPdf(true);
    setGlobalError(null);
    try {
      const blob = await imagesToPdf(
        imgFiles.map((i) => i.file),
        imgMarginMode
      );
      triggerDownload(blob, 'studio_images.pdf');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '圖片轉 PDF 失敗');
    } finally {
      setIsBuildingImgPdf(false);
    }
  };

  const handleExportSigned = async () => {
    if (!activeFile || placedSignatures.length === 0) return;
    setIsExportingSign(true);
    setGlobalError(null);
    try {
      const blob = await exportSignedPdf(activeFile, placedSignatures);
      const base = activeFile.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}_signed.pdf`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '簽名匯出失敗');
    } finally {
      setIsExportingSign(false);
    }
  };

  const handleExportRedacted = async () => {
    if (!activeFile || redactions.length === 0) return;
    setIsExportingRedact(true);
    setGlobalError(null);
    try {
      const blob = await exportRedactedPdf(activeFile, redactions);
      const base = activeFile.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}_redacted.pdf`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '塗黑匯出失敗');
    } finally {
      setIsExportingRedact(false);
    }
  };

  const handleProtectPdf = async () => {
    if (!activeFile) return;
    setIsProtecting(true);
    setGlobalError(null);
    try {
      const blob = await protectPdfWithPassword(activeFile, protectPassword);
      const base = activeFile.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}_protected.pdf`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '加密失敗');
    } finally {
      setIsProtecting(false);
    }
  };

  const handleUnlockPdf = async () => {
    if (!activeFile) return;
    setIsProtecting(true);
    setGlobalError(null);
    try {
      const blob = await unlockPdfWithPassword(activeFile, unlockPassword);
      const base = activeFile.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}_unlocked.pdf`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '解密失敗，請確認密碼是否正確');
    } finally {
      setIsProtecting(false);
    }
  };

  const handleRunOcr = async () => {
    if (!activeFile) return;
    setIsRunningOcr(true);
    setOcrResults([]);
    setOcrProgressPct(0);
    setGlobalError(null);
    try {
      const res = await runLocalOcrOnPdf(activeFile, ocrLang, (status, pct) => {
        setOcrStatusText(status);
        setOcrProgressPct(pct);
      });
      setOcrResults(res);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'OCR 辨識失敗');
    } finally {
      setIsRunningOcr(false);
    }
  };

  const handleExportSearchableOcrPdf = async (applyToDoc: boolean) => {
    if (!activeFile) return;
    setIsExportingOcrPdf(true);
    setGlobalError(null);
    try {
      let pagesToEmbed = ocrResults;
      if (pagesToEmbed.length === 0) {
        setIsRunningOcr(true);
        pagesToEmbed = await runLocalOcrOnPdf(activeFile, ocrLang, (status, pct) => {
          setOcrStatusText(status);
          setOcrProgressPct(pct);
        });
        setOcrResults(pagesToEmbed);
        setIsRunningOcr(false);
      }

      const blob = await exportSearchableOcrPdf(activeFile, pagesToEmbed, (status, pct) => {
        setOcrStatusText(status);
        setOcrProgressPct(pct);
      });

      if (applyToDoc) {
        const ocrFile = new File([await blob.arrayBuffer()], activeFile.name, {
          type: 'application/pdf',
        });
        await openPdfDocument(ocrFile);
      } else {
        const base = activeFile.name.replace(/\.pdf$/i, '');
        triggerDownload(blob, `${base}_ocr.pdf`);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '建立可搜尋 PDF 失敗');
    } finally {
      setIsRunningOcr(false);
      setIsExportingOcrPdf(false);
    }
  };

  // --- AcroForm Handlers ---
  const handleScanFormFields = useCallback(async () => {
    if (!activeFile) return;
    setIsLoadingForms(true);
    setGlobalError(null);
    try {
      const detected = await extractPdfFormFields(activeFile);
      setFormFields(detected);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '掃描表單欄位失敗');
    } finally {
      setIsLoadingForms(false);
    }
  }, [activeFile]);

  useEffect(() => {
    if (activeTool === 'forms' && activeFile && formFields.length === 0 && !isLoadingForms) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) void handleScanFormFields();
      });
      return () => {
        cancelled = true;
      };
    }
  }, [activeTool, activeFile, formFields.length, isLoadingForms, handleScanFormFields]);

  const handleCreateFormFieldAt = (
    pageIndex: number,
    nx: number,
    ny: number,
    kind: FormFieldKind
  ) => {
    const id = `new-form-${crypto.randomUUID()}`;
    const count = formFields.length + 1;
    const item: PdfFormFieldItem = {
      id,
      name: kind === 'checkbox' ? `check_${count}` : kind === 'dropdown' ? `select_${count}` : `field_${count}`,
      kind,
      pageIndex,
      x: nx,
      y: ny,
      w: kind === 'checkbox' ? 0.035 : 0.22,
      h: kind === 'checkbox' ? 0.028 : 0.038,
      value: kind === 'checkbox' ? false : '',
      options: kind === 'dropdown' ? ['Option A', 'Option B', 'Option C'] : undefined,
      isNew: true,
    };
    setFormFields((prev) => [...prev, item]);
    setSelectedFormFieldId(id);
    setFormCreateKind(null);
  };

  const handleExportForm = async (applyToDoc: boolean) => {
    if (!activeFile) return;
    setIsExportingForm(true);
    setGlobalError(null);
    try {
      const blob = await exportFormPdf(activeFile, formFields, flattenFormOnExport);
      if (applyToDoc) {
        const nextFile = new File([await blob.arrayBuffer()], activeFile.name, {
          type: 'application/pdf',
        });
        await openPdfDocument(nextFile);
      } else {
        const base = activeFile.name.replace(/\.pdf$/i, '');
        triggerDownload(blob, `${base}_form.pdf`);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '匯出表單 PDF 失敗');
    } finally {
      setIsExportingForm(false);
    }
  };

  // --- Native Content Editing Handlers (MuPDF) ---
  const handleScanNativePage = useCallback(
    async (pageIdx: number, force = false) => {
      if (!activeFile) return;
      if (!force && scannedNativePagesRef.current.has(pageIdx)) return;
      setIsScanningNative(true);
      setGlobalError(null);
      try {
        const { textBlocks, imageBlocks } = await extractNativeEditablePage(activeFile, pageIdx);
        scannedNativePagesRef.current.add(pageIdx);
        setNativeTextBlocks((prev) => [
          ...prev.filter((t) => t.pageIndex !== pageIdx || t.isNew),
          ...textBlocks,
        ]);
        setNativeImageBlocks((prev) => [
          ...prev.filter((im) => im.pageIndex !== pageIdx || im.isNew),
          ...imageBlocks,
        ]);
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : '掃描原頁文字/圖片失敗');
      } finally {
        setIsScanningNative(false);
      }
    },
    [activeFile]
  );

  useEffect(() => {
    if (activeTool === 'edit-content' && activeFile && docPages.length > 0) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) void handleScanNativePage(activePageIndex);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [activeTool, activeFile, docPages.length, activePageIndex, handleScanNativePage]);

  const handleAddNewNativeTextAt = (pageIndex: number, nx: number, ny: number) => {
    const id = `nat-new-txt-${crypto.randomUUID()}`;
    setNativeTextBlocks((prev) => [
      ...prev,
      {
        id,
        pageIndex,
        x: nx,
        y: ny,
        w: 0.28,
        h: 0.05,
        originalText: '',
        editedText: '新增文字內容',
        fontSize: 13,
        colorHex: '#111827',
        deleted: false,
        isNew: true,
      },
    ]);
    setSelectedNativeId(id);
    setNativeInsertMode('select');
  };

  const handleReplaceNativeImage = async (id: string, imgFile: File) => {
    const bytes = new Uint8Array(await imgFile.arrayBuffer());
    const previewUrl = URL.createObjectURL(imgFile);
    setNativeImageBlocks((prev) =>
      prev.map((im) =>
        im.id === id
          ? {
              ...im,
              replacementBytes: bytes,
              replacementPreviewUrl: previewUrl,
              replacementName: imgFile.name,
              deleted: false,
            }
          : im
      )
    );
  };

  const handleInsertNewNativeImage = async (imgFile: File) => {
    const pos = pendingNewImagePosRef.current;
    pendingNewImagePosRef.current = null;
    if (!pos) return;
    const bytes = new Uint8Array(await imgFile.arrayBuffer());
    const previewUrl = URL.createObjectURL(imgFile);
    const id = `nat-new-img-${crypto.randomUUID()}`;
    setNativeImageBlocks((prev) => [
      ...prev,
      {
        id,
        pageIndex: pos.pageIndex,
        x: pos.x,
        y: pos.y,
        w: 0.28,
        h: 0.2,
        pixelWidth: 0,
        pixelHeight: 0,
        replacementBytes: bytes,
        replacementPreviewUrl: previewUrl,
        replacementName: imgFile.name,
        deleted: false,
        isNew: true,
      },
    ]);
    setSelectedNativeId(id);
    setNativeInsertMode('select');
  };

  const handleExportNativeEdited = async (applyToDoc: boolean) => {
    if (!activeFile) return;
    setIsExportingNative(true);
    setNativeExportProgress('正在準備寫入...');
    setGlobalError(null);
    try {
      const blob = await exportNativeEditedPdf(
        activeFile,
        nativeTextBlocks,
        nativeImageBlocks,
        (msg) => setNativeExportProgress(msg)
      );
      if (applyToDoc) {
        const nextFile = new File([await blob.arrayBuffer()], activeFile.name, {
          type: 'application/pdf',
        });
        await openPdfDocument(nextFile);
      } else {
        const base = activeFile.name.replace(/\.pdf$/i, '');
        triggerDownload(blob, `${base}_content_edited.pdf`);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '寫入原頁內容失敗');
    } finally {
      setIsExportingNative(false);
      setNativeExportProgress('');
    }
  };

  const getExportableTextPages = async () => {
    if (ocrResults.length > 0) return ocrResults;
    if (!activePdfDoc) {
      return docPages.map((p) => ({ pageNumber: p.pageNumber, text: p.text }));
    }
    const collected: Array<{ pageNumber: number; text: string }> = [];
    for (const p of docPages) {
      if (p.textLoaded) {
        collected.push({ pageNumber: p.pageNumber, text: p.text });
      } else {
        const data = await extractPageDataOnDemand(activePdfDoc, p.pageNumber);
        handlePageDataReady(p.pageNumber, data);
        collected.push({ pageNumber: p.pageNumber, text: data.text });
      }
    }
    return collected;
  };

  const handleExportDocx = async () => {
    if (!activeFile) return;
    const pages = await getExportableTextPages();
    const blob = await exportPagesTextToDocx(pages);
    const base = activeFile.name.replace(/\.pdf$/i, '');
    triggerDownload(blob, `${base}.docx`);
  };

  const handleExportTxt = async () => {
    if (!activeFile) return;
    const pages = await getExportableTextPages();
    const content = pages
      .map((p) => `=== 第 ${p.pageNumber} 頁 ===\n${p.text}`)
      .join('\n\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const base = activeFile.name.replace(/\.pdf$/i, '');
    triggerDownload(blob, `${base}.txt`);
  };

  const getPageSourceParagraphs = useCallback(
    (pageIndex: number): { paragraphs: string[]; usingOcr: boolean } => {
      const page = docPages[pageIndex];
      if (!page) return { paragraphs: [], usingOcr: false };
      if (page.paragraphs.length > 0) {
        return { paragraphs: page.paragraphs, usingOcr: false };
      }
      const ocrMatch = ocrResults.find((r) => r.pageNumber === page.pageNumber);
      if (ocrMatch && ocrMatch.text.trim()) {
        const ocrParas = ocrMatch.text
          .split(/\n\s*\n/)
          .map((s) => s.trim())
          .filter(Boolean);
        return { paragraphs: ocrParas, usingOcr: true };
      }
      return { paragraphs: [], usingOcr: false };
    },
    [docPages, ocrResults]
  );

  const makeTranslationKey = useCallback(
    (pageNumber: number, idx: number, src: string, tgt: string) =>
      `${pageNumber}:${idx}:${src}:${tgt}`,
    []
  );

  const getParagraphTranslation = useCallback(
    (pageNumber: number, idx: number) =>
      translations[makeTranslationKey(pageNumber, idx, sourceLang, targetLang)],
    [translations, makeTranslationKey, sourceLang, targetLang]
  );

  const handleSelectTranslate = useCallback(
    async (text: string) => {
      selectionTranslateAbortRef.current?.abort();
      const controller = new AbortController();
      selectionTranslateAbortRef.current = controller;

      setTopView('document');
      setActiveTool('translate');
      setShowRightPane(true);
      setMobilePane('inspector');
      setSelectionPopover(null);
      setSelectionTranslateState({
        sourceText: text,
        translatedText: '',
        loading: true,
        error: null,
      });

      try {
        const translated = await translateText(text, sourceLang, targetLang, {
          signal: controller.signal,
          settings: translateSettings,
          onQuotaChange: () => refreshQuotaStatus(),
        });
        refreshQuotaStatus();
        setSelectionTranslateState({
          sourceText: text,
          translatedText: translated,
          loading: false,
          error: null,
        });
      } catch (err) {
        refreshQuotaStatus();
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSelectionTranslateState({
          sourceText: text,
          translatedText: '',
          loading: false,
          error: err instanceof Error ? err.message : '選取文字翻譯失敗',
        });
      }
    },
    [sourceLang, targetLang, translateSettings, refreshQuotaStatus]
  );

  const handleTranslateParagraph = useCallback(
    async (pageNumber: number, idx: number, text: string) => {
      const key = `${pageNumber}:${idx}`;
      setTranslatingKey(key);
      setTranslateApiError(null);

      try {
        const translated = await translateText(text, sourceLang, targetLang, {
          settings: translateSettings,
          onQuotaChange: () => refreshQuotaStatus(),
        });
        refreshQuotaStatus();
        const storeKey = makeTranslationKey(pageNumber, idx, sourceLang, targetLang);
        setTranslations((prev) => ({ ...prev, [storeKey]: translated }));
      } catch (err) {
        refreshQuotaStatus();
        setTranslateApiError(err instanceof Error ? err.message : '段落翻譯失敗');
      } finally {
        setTranslatingKey((prev) => (prev === key ? null : prev));
      }
    },
    [sourceLang, targetLang, makeTranslationKey, translateSettings, refreshQuotaStatus]
  );

  const handleTranslatePage = useCallback(async () => {
    const page = docPages[activePageIndex];
    if (!page) return;
    const { paragraphs } = getPageSourceParagraphs(activePageIndex);
    if (paragraphs.length === 0) return;

    translateAbortRef.current?.abort();
    const controller = new AbortController();
    translateAbortRef.current = controller;
    setTranslateApiError(null);
    setTranslateBatchProgress({
      active: true,
      scope: 'page',
      done: 0,
      total: paragraphs.length,
      currentPageNum: page.pageNumber,
    });

    try {
      for (let idx = 0; idx < paragraphs.length; idx++) {
        if (controller.signal.aborted) break;
        const storeKey = makeTranslationKey(page.pageNumber, idx, sourceLang, targetLang);
        if (!translations[storeKey]) {
          const translated = await translateText(paragraphs[idx], sourceLang, targetLang, {
            signal: controller.signal,
            settings: translateSettings,
            onQuotaChange: () => refreshQuotaStatus(),
          });
          setTranslations((prev) => ({ ...prev, [storeKey]: translated }));
        }
        setTranslateBatchProgress({
          active: true,
          scope: 'page',
          done: idx + 1,
          total: paragraphs.length,
          currentPageNum: page.pageNumber,
        });
      }
      refreshQuotaStatus();
    } catch (err) {
      refreshQuotaStatus();
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setTranslateApiError(
        err instanceof TranslationQuotaError || err instanceof Error
          ? err.message
          : '整頁翻譯中斷'
      );
    } finally {
      setTranslateBatchProgress(null);
    }
  }, [
    docPages,
    activePageIndex,
    getPageSourceParagraphs,
    makeTranslationKey,
    sourceLang,
    targetLang,
    translations,
    translateSettings,
    refreshQuotaStatus,
  ]);

  // Lazily extract text across pages only when user enters a Ctrl+F search query
  useEffect(() => {
    if (!isSearchOpen || !searchQuery.trim() || !activePdfDoc) return;
    let cancelled = false;

    const indexMissingText = async () => {
      for (const p of docPages) {
        if (cancelled) return;
        if (p.textLoaded) continue;
        try {
          const data = await extractPageDataOnDemand(activePdfDoc, p.pageNumber);
          if (!cancelled) {
            handlePageDataReady(p.pageNumber, data);
          }
        } catch {
          // Ignore extraction error on page
        }
        await new Promise<void>((r) => setTimeout(r, 0));
      }
    };

    void indexMissingText();
    return () => {
      cancelled = true;
    };
  }, [isSearchOpen, searchQuery, activePdfDoc, docPages, handlePageDataReady]);

  // Lazily extract active page paragraphs when user opens Translate tool
  useEffect(() => {
    if (activeTool !== 'translate' || !activePdfDoc) return;
    const page = docPages[activePageIndex];
    if (!page || page.textLoaded) return;
    let cancelled = false;

    void extractPageDataOnDemand(activePdfDoc, page.pageNumber)
      .then((data) => {
        if (!cancelled) {
          handlePageDataReady(page.pageNumber, data);
        }
      })
      .catch(() => {
        // Ignore
      });

    return () => {
      cancelled = true;
    };
  }, [activeTool, activePdfDoc, activePageIndex, docPages, handlePageDataReady]);

  const handleTranslateDocument = useCallback(async () => {
    if (docPages.length === 0) return;
    translateAbortRef.current?.abort();
    const controller = new AbortController();
    translateAbortRef.current = controller;
    setTranslateApiError(null);

    const perPage: string[][] = [];
    for (let i = 0; i < docPages.length; i++) {
      if (controller.signal.aborted) return;
      const p = docPages[i];
      if (!p.textLoaded && activePdfDoc) {
        const data = await extractPageDataOnDemand(activePdfDoc, p.pageNumber);
        handlePageDataReady(p.pageNumber, data);
        if (data.paragraphs.length > 0) {
          perPage.push(data.paragraphs);
        } else {
          const ocrMatch = ocrResults.find((r) => r.pageNumber === p.pageNumber);
          perPage.push(
            ocrMatch?.text.trim()
              ? ocrMatch.text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)
              : []
          );
        }
      } else {
        perPage.push(getPageSourceParagraphs(i).paragraphs);
      }
    }

    const totalParas = perPage.reduce((sum, arr) => sum + arr.length, 0);
    if (totalParas === 0) {
      setTranslateApiError('目前文件沒有可翻譯的文字段落。');
      return;
    }

    let doneCount = 0;
    setTranslateBatchProgress({
      active: true,
      scope: 'document',
      done: 0,
      total: totalParas,
      currentPageNum: 1,
    });

    try {
      for (let pIdx = 0; pIdx < docPages.length; pIdx++) {
        const pageNum = docPages[pIdx].pageNumber;
        const paras = perPage[pIdx];
        for (let idx = 0; idx < paras.length; idx++) {
          if (controller.signal.aborted) return;
          const storeKey = makeTranslationKey(pageNum, idx, sourceLang, targetLang);
          if (!translations[storeKey]) {
            const translated = await translateText(paras[idx], sourceLang, targetLang, {
              signal: controller.signal,
              settings: translateSettings,
              onQuotaChange: () => refreshQuotaStatus(),
            });
            setTranslations((prev) => ({ ...prev, [storeKey]: translated }));
          }
          doneCount += 1;
          setTranslateBatchProgress({
            active: true,
            scope: 'document',
            done: doneCount,
            total: totalParas,
            currentPageNum: pageNum,
          });
        }
      }
      refreshQuotaStatus();
    } catch (err) {
      refreshQuotaStatus();
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setTranslateApiError(err instanceof Error ? err.message : '整份文件翻譯失敗');
    } finally {
      setTranslateBatchProgress(null);
    }
  }, [
    docPages,
    activePdfDoc,
    ocrResults,
    handlePageDataReady,
    getPageSourceParagraphs,
    makeTranslationKey,
    sourceLang,
    targetLang,
    translations,
    translateSettings,
    refreshQuotaStatus,
  ]);

  const handleStopTranslation = useCallback(() => {
    translateAbortRef.current?.abort();
    setTranslateBatchProgress(null);
  }, []);

  const handleCopyTranslatedPage = useCallback(async (): Promise<boolean> => {
    const page = docPages[activePageIndex];
    if (!page) return false;
    const { paragraphs } = getPageSourceParagraphs(activePageIndex);
    const lines = paragraphs
      .map((_, idx) => getParagraphTranslation(page.pageNumber, idx))
      .filter((v): v is string => Boolean(v));
    if (lines.length === 0) return false;
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      return true;
    } catch {
      return false;
    }
  }, [docPages, activePageIndex, getPageSourceParagraphs, getParagraphTranslation]);

  const handleCopyCurrentPageSource = useCallback(async (): Promise<boolean> => {
    const page = docPages[activePageIndex];
    if (!page) return false;
    const { paragraphs } = getPageSourceParagraphs(activePageIndex);
    if (paragraphs.length === 0) return false;
    try {
      await navigator.clipboard.writeText(paragraphs.join('\n\n'));
      return true;
    } catch {
      return false;
    }
  }, [docPages, activePageIndex, getPageSourceParagraphs]);

  const handleExportTranslatedMarkdown = useCallback(() => {
    if (!activeFile) return;
    const mdLines: string[] = [
      `# ${activeFile.name} — 雙語翻譯`,
      `> 語言：${sourceLang} -> ${targetLang}`,
      '',
    ];

    docPages.forEach((p, pageIdx) => {
      const { paragraphs } = getPageSourceParagraphs(pageIdx);
      if (paragraphs.length === 0) return;
      const hasAny = paragraphs.some((_, idx) =>
        Boolean(getParagraphTranslation(p.pageNumber, idx))
      );
      if (!hasAny && pageIdx !== activePageIndex) return;

      mdLines.push(`## 第 ${p.pageNumber} 頁`, '');
      paragraphs.forEach((src, idx) => {
        const tgt = getParagraphTranslation(p.pageNumber, idx);
        mdLines.push(`### 段落 ${idx + 1}`, '', src, '');
        if (tgt) {
          mdLines.push('**譯文：**', '', tgt, '');
        }
      });
    });

    const blob = new Blob([mdLines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const base = activeFile.name.replace(/\.pdf$/i, '');
    triggerDownload(blob, `${base}_${targetLang}.md`);
  }, [
    activeFile,
    sourceLang,
    targetLang,
    docPages,
    getPageSourceParagraphs,
    getParagraphTranslation,
    activePageIndex,
  ]);

  const handleExportTranslatedDocx = useCallback(
    async (includeSource: boolean) => {
      if (!activeFile) return;
      const exportPages = docPages
        .map((p, pageIdx) => {
          const { paragraphs } = getPageSourceParagraphs(pageIdx);
          return {
            pageNumber: p.pageNumber,
            items: paragraphs.map((src, idx) => ({
              source: src,
              translated: getParagraphTranslation(p.pageNumber, idx),
            })),
          };
        })
        .filter((p) => p.items.length > 0);

      const blob = await exportBilingualToDocx(exportPages, includeSource);
      const base = activeFile.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}_${targetLang}.docx`);
    },
    [activeFile, docPages, getPageSourceParagraphs, getParagraphTranslation, targetLang]
  );

  const reloadMutatedPdfInPlace = useCallback(
    async (newBytes: Uint8Array, nextActiveIndex?: number, skipUndo = false) => {
      if (!activeFile) return;
      const prevBytes = activeFileBytesRef.current;
      if (!skipUndo && prevBytes) {
        setPdfPageUndoStack((u) => [...u.slice(-14), prevBytes]);
      }

      if (activeLoadingTaskRef.current) {
        void activeLoadingTaskRef.current.destroy();
        activeLoadingTaskRef.current = null;
      }

      const nextFile = new File([newBytes.slice().buffer], activeFile.name, {
        type: 'application/pdf',
      });
      const session = await openPdfDocumentFast(nextFile);
      activeLoadingTaskRef.current = session.loadingTask;
      activeFileBytesRef.current = session.rawBytes;
      setActiveFile(nextFile);
      setActivePdfDoc(session.pdfDoc);
      setDocPages(session.pages);
      setOrgPages([]);
      setOrgSources(new Map());
      setFormFields([]);
      setNativeTextBlocks([]);
      setNativeImageBlocks([]);
      scannedNativePagesRef.current = new Set();
      setSelectedThumbPages(new Set());
      setActivePageIndex((prev) => {
        const target = nextActiveIndex !== undefined ? nextActiveIndex : prev;
        return Math.min(Math.max(0, session.pages.length - 1), Math.max(0, target));
      });
    },
    [activeFile]
  );

  const runDirectPageMutation = useCallback(
    async (
      mutate: (bytes: Uint8Array) => Promise<Uint8Array>,
      nextActiveIndex?: number
    ) => {
      const bytes = activeFileBytesRef.current;
      if (!bytes || isMutatingPages) return;
      setIsMutatingPages(true);
      setGlobalError(null);
      try {
        const nextBytes = await mutate(bytes);
        await reloadMutatedPdfInPlace(nextBytes, nextActiveIndex);
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : '頁面編輯失敗');
      } finally {
        setIsMutatingPages(false);
      }
    },
    [isMutatingPages, reloadMutatedPdfInPlace]
  );

  const handleUndoDirectPageMutation = useCallback(async () => {
    if (pdfPageUndoStack.length === 0 || isMutatingPages) return;
    const previousBytes = pdfPageUndoStack[pdfPageUndoStack.length - 1];
    setPdfPageUndoStack((u) => u.slice(0, -1));
    setIsMutatingPages(true);
    setGlobalError(null);
    try {
      await reloadMutatedPdfInPlace(previousBytes, undefined, true);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '復原頁面失敗');
    } finally {
      setIsMutatingPages(false);
    }
  }, [pdfPageUndoStack, isMutatingPages, reloadMutatedPdfInPlace]);

  const handleInlineExtractSelected = useCallback(async () => {
    const bytes = activeFileBytesRef.current;
    if (!bytes || !activeFile || selectedThumbPages.size === 0) return;
    setIsMutatingPages(true);
    setGlobalError(null);
    try {
      const sortedIndices = Array.from(selectedThumbPages).sort((a, b) => a - b);
      const blob = await extractPdfPagesToBlob(bytes, sortedIndices);
      const base = activeFile.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${base}_extracted.pdf`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '拆分匯出失敗');
    } finally {
      setIsMutatingPages(false);
    }
  }, [activeFile, selectedThumbPages]);

  const handleDownloadActivePdf = useCallback(() => {
    const bytes = activeFileBytesRef.current;
    if (!bytes || !activeFile) return;
    const blob = new Blob([bytes.slice().buffer], { type: 'application/pdf' });
    triggerDownload(blob, activeFile.name);
  }, [activeFile]);

  const searchMatches = searchQuery.trim()
    ? docPages
        .map((p, idx) => ({
          idx,
          matched: p.text.toLowerCase().includes(searchQuery.trim().toLowerCase()),
        }))
        .filter((x) => x.matched)
        .map((x) => x.idx)
    : [];

  const compressedFilename = activeFile ? getCompressedFilename(activeFile.name) : '';
  const savedPercent =
    activeFile && compressedBlob && activeFile.size > 0
      ? Math.round(((activeFile.size - compressedBlob.size) / activeFile.size) * 100)
      : 0;

  const isOrganizeMode = activeTool === 'organize';
  const totalSidebarPages = isOrganizeMode ? orgPages.length : docPages.length;
  const activeOrgPage = orgPages[activePageIndex];
  const selectedOrgCount = orgPages.filter((p) => p.selected).length;

  return (
    <div className="h-dvh flex flex-col bg-[#F3F4F6] text-[#1F2937] select-none">
      {/* Hidden File Inputs */}
      <input
        ref={openPdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void openPdfDocument(f);
          e.target.value = '';
        }}
      />
      <input
        ref={mergePdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleAppendPdfToOrganize(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={inlineMergeInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files
            ? Array.from(e.target.files).filter(
                (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
              )
            : [];
          if (files.length > 0) {
            void runDirectPageMutation((bytes) => mergePdfFilesIntoBytes(bytes, files));
          }
          e.target.value = '';
        }}
      />
      <input
        ref={nativeNewImgInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleInsertNewNativeImage(f);
          e.target.value = '';
        }}
      />
      <input
        ref={batesInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            setBatesFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={logoInputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl);
            setLogoFile(f);
            setLogoPreviewUrl(URL.createObjectURL(f));
          }
          e.target.value = '';
        }}
      />
      <input
        ref={compareInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleRunCompare(f);
          e.target.value = '';
        }}
      />
      <input
        ref={addImagesInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) handleAddImages(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={sigUploadInputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                setActiveSignatureDataUrl(reader.result);
              }
            };
            reader.readAsDataURL(f);
          }
          e.target.value = '';
        }}
      />

      {/* 0. Mobile App Top Bar (< lg) — Clean Icon-First Header + Mobile Quick Icon Strip */}
      <header className="lg:hidden shrink-0 bg-white border-b border-[#E5E7EB]">
        <div className="h-12 px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="./icon-192.png"
              alt="SnapPDF"
              className="h-6 w-6 rounded-md shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[#111827] leading-tight">
                {activeFile ? activeFile.name : 'SnapPDF'}
              </div>
              <div className="text-[10px] text-[#C81432] font-medium leading-tight">
                {TOOL_RIBBON.find((t) => t.id === activeTool)?.label}
                {totalSidebarPages > 0 ? ` · ${activePageIndex + 1}/${totalSidebarPages} 頁` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {activeFile && (
              <>
                <button
                  type="button"
                  title="下載目前 PDF"
                  onClick={handleDownloadActivePdf}
                  className="p-1.5 rounded-full text-[#4B5563] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="搜尋內文"
                  onClick={() => {
                    setTopView('document');
                    setIsSearchOpen((v) => !v);
                    setTimeout(() => searchInputRef.current?.focus(), 50);
                  }}
                  className="p-1.5 rounded-full text-[#4B5563] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <Search className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="關閉檔案"
                  onClick={closeActiveFile}
                  className="p-1.5 rounded-full text-[#6B7280] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </>
            )}
            <button
              type="button"
              title="開啟 PDF"
              onClick={() => openPdfInputRef.current?.click()}
              className="brass-btn rounded-full px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              開啟
            </button>
          </div>
        </div>

        {/* Mobile Pure-Icon Strip (Left Drawer Triggers + Direct In-Preview Tool Triggers) */}
        <div className="h-10 px-2 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center gap-1 overflow-x-auto no-scrollbar">
          {/* Left drawer icons: Thumbnails / Bookmarks / Layers */}
          {(
            [
              { id: 'pages', label: '頁面縮圖', icon: Copy },
              { id: 'bookmarks', label: '書籤目錄', icon: Bookmark },
              { id: 'layers', label: '圖層管理', icon: Layers },
            ] as const
          ).map((rail) => {
            const Icon = rail.icon;
            const active = topView === 'document' && showLeftPane && leftSidebarTab === rail.id;
            return (
              <button
                key={rail.id}
                type="button"
                title={rail.label}
                onClick={() => {
                  setTopView('document');
                  if (showLeftPane && leftSidebarTab === rail.id) {
                    setShowLeftPane(false);
                  } else {
                    setLeftSidebarTab(rail.id);
                    setShowLeftPane(true);
                    setShowRightPane(false);
                  }
                }}
                className={`shrink-0 w-8 h-8 rounded-xs flex items-center justify-center cursor-pointer ${
                  active
                    ? 'bg-[#FDF2F4] text-[#C81432] border border-[#C81432]/40'
                    : 'text-[#4B5563] hover:bg-[#E5E7EB]'
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}

          <div className="h-5 w-px bg-[#D1D5DB] mx-1 shrink-0" />

          {/* All Tool Icons directly callable on preview */}
          {TOOL_RIBBON.map((t) => {
            const Icon = t.icon;
            const isActive = topView === 'document' && activeTool === t.id;
            const isCanvasDirectTool =
              t.id === 'edit-content' ||
              t.id === 'forms' ||
              t.id === 'annotate' ||
              t.id === 'sign' ||
              t.id === 'redact' ||
              t.id === 'measure';
            return (
              <button
                key={t.id}
                type="button"
                title={t.label}
                onClick={() => {
                  setTopView('document');
                  setShowLeftPane(false);
                  if (isActive) {
                    setShowRightPane((v) => !v);
                  } else {
                    setActiveTool(t.id);
                    // Canvas-direct tools keep full preview unobstructed until user taps an item or toolbar action
                    setShowRightPane(!isCanvasDirectTool);
                  }
                }}
                className={`shrink-0 w-8 h-8 rounded-xs flex items-center justify-center cursor-pointer ${
                  isActive
                    ? 'bg-[#C81432] text-white'
                    : 'text-[#4B5563] hover:bg-[#E5E7EB]'
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      </header>

      {/* 1. Desktop Top Menu & File Bar (Adobe-style, lg+) */}
      <header className="hidden lg:flex h-9 shrink-0 bg-[#F8F9FA] border-b border-[#E5E7EB] px-3 items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative flex items-center gap-0.5 text-[11px] text-[#4B5563]">
            {openMenu && (
              <div
                onClick={() => setOpenMenu(null)}
                className="fixed inset-0 z-30"
              />
            )}

            {/* 檔案(F) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
                className={`px-2 py-0.5 rounded-xs cursor-pointer ${
                  openMenu === 'file'
                    ? 'bg-[#C81432] text-white font-medium'
                    : 'hover:bg-[#E5E7EB]'
                }`}
              >
                檔案(F)
              </button>
              {openMenu === 'file' && (
                <div className="absolute left-0 top-full mt-1 z-40 w-64 bg-white border border-[#CBD5E1] shadow-2xl rounded-xs py-1 text-xs text-[#1F2937]">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      openPdfInputRef.current?.click();
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <FolderOpen className="h-3.5 w-3.5 text-[#C81432]" />
                      開啟(O)...
                    </span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+O</span>
                  </button>

                  <button
                    type="button"
                    disabled={!activeFile}
                    onClick={() => {
                      setOpenMenu(null);
                      if (compressedBlob) {
                        triggerDownload(compressedBlob, compressedFilename);
                      } else {
                        setTopView('document');
                        setMobilePane('inspector');
                      }
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Save className="h-3.5 w-3.5 text-[#C81432]" />
                      儲存 / 匯出(S)
                    </span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+S</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setTopView('document');
                      setActiveTool('pdf-to-img');
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <span className="pl-5">儲存為圖片(I)...</span>
                  </button>

                  <div className="my-1 border-t border-[#E2E8F0]" />

                  <button
                    type="button"
                    disabled={!activeFile}
                    onClick={() => {
                      setOpenMenu(null);
                      closeActiveFile();
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    <span className="pl-5">關閉(C)</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+W</span>
                  </button>

                  <button
                    type="button"
                    disabled={!activeFile}
                    onClick={() => {
                      setOpenMenu(null);
                      setShowPropertiesModal(true);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    <span className="pl-5">內容(E)...</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+D</span>
                  </button>

                  <div className="my-1 border-t border-[#E2E8F0]" />

                  <button
                    type="button"
                    disabled={!activeFile}
                    onClick={() => {
                      setOpenMenu(null);
                      window.print();
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Printer className="h-3.5 w-3.5 text-[#C81432]" />
                      列印(P)...
                    </span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+P</span>
                  </button>

                  {recentFiles.length > 0 && (
                    <>
                      <div className="my-1 border-t border-[#E2E8F0]" />
                      <div className="px-3 py-1 font-mono text-[10px] text-[#6B7280]">
                        最近使用的檔案
                      </div>
                      {recentFiles.map((rf, i) => (
                        <button
                          key={`${rf.name}-${rf.size}`}
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            void openPdfDocument(rf);
                          }}
                          className="w-full px-3 py-1 text-left truncate hover:bg-[#F1F5F9] text-[11px] text-[#374151] cursor-pointer"
                        >
                          {i + 1}. {rf.name}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 編輯(E) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'edit' ? null : 'edit'))}
                className={`px-2 py-0.5 rounded-xs cursor-pointer ${
                  openMenu === 'edit'
                    ? 'bg-[#C81432] text-white font-medium'
                    : 'hover:bg-[#E5E7EB]'
                }`}
              >
                編輯(E)
              </button>
              {openMenu === 'edit' && (
                <div className="absolute left-0 top-full mt-1 z-40 w-60 bg-white border border-[#CBD5E1] shadow-2xl rounded-xs py-1 text-xs text-[#1F2937]">
                  <button
                    type="button"
                    disabled={annotations.length === 0}
                    onClick={() => {
                      setAnnotations((prev) => prev.slice(0, -1));
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    <span>復原(U)</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+Z</span>
                  </button>
                  <button
                    type="button"
                    disabled={annotations.length === 0}
                    onClick={() => {
                      setAnnotations([]);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    刪除全部標註(D)
                  </button>
                  <div className="my-1 border-t border-[#E2E8F0]" />
                  <button
                    type="button"
                    disabled={orgPages.length === 0}
                    onClick={() => {
                      setOrgPages((prev) => prev.map((p) => ({ ...p, selected: true })));
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    <span>全選頁面(L)</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+A</span>
                  </button>
                  <button
                    type="button"
                    disabled={orgPages.length === 0}
                    onClick={() => {
                      setOrgPages((prev) => prev.map((p) => ({ ...p, selected: false })));
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    <span>取消全選(E)</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Shift+Ctrl+A</span>
                  </button>
                  <div className="my-1 border-t border-[#E2E8F0]" />
                  <button
                    type="button"
                    disabled={!activeFile}
                    onClick={() => {
                      setTopView('document');
                      setIsSearchOpen(true);
                      setOpenMenu(null);
                      setTimeout(() => searchInputRef.current?.focus(), 50);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    <span>尋找(F)...</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+F</span>
                  </button>
                  <button
                    type="button"
                    disabled={!activePdfDoc || !docPages[activePageIndex]}
                    onClick={() => {
                      const page = docPages[activePageIndex];
                      if (page && activePdfDoc) {
                        void renderPageSnapshotDataUrl(
                          activePdfDoc,
                          page.pageNumber,
                          ocgConfig
                        ).then((url) => {
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `snapshot_page_${page.pageNumber}.png`;
                          a.click();
                        });
                      }
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    拍攝快照(A)（儲存本頁影像）
                  </button>
                  <div className="my-1 border-t border-[#E2E8F0]" />
                  {(
                    [
                      { id: 'organize', label: '合併與拆分頁面(M)' },
                      { id: 'crop', label: '裁切頁面白邊(C)' },
                      { id: 'watermark', label: '浮水印 / 頁首頁尾(W)' },
                      { id: 'bates', label: '貝氏編號(B)' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTopView('document');
                        setActiveTool(item.id);
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 檢視(V) */}
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'view' ? null : 'view'))}
                className={`px-2 py-0.5 rounded-xs cursor-pointer ${
                  openMenu === 'view'
                    ? 'bg-[#C81432] text-white font-medium'
                    : 'hover:bg-[#E5E7EB]'
                }`}
              >
                檢視(V)
              </button>
              {openMenu === 'view' && (
                <div className="absolute left-0 top-full mt-1 z-40 w-60 bg-white border border-[#CBD5E1] shadow-2xl rounded-xs py-1 text-xs text-[#1F2937]">
                  <button
                    type="button"
                    onClick={() => {
                      setViewRotation((r) => (r + 90) % 360);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    旋轉視圖 — 順時針 90°
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewRotation((r) => (r + 270) % 360);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    旋轉視圖 — 逆時針 90°
                  </button>
                  <div className="my-1 border-t border-[#E2E8F0]" />
                  <button
                    type="button"
                    disabled={totalSidebarPages === 0}
                    onClick={() => {
                      jumpToPage(0);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    頁面導覽 — 第一頁
                  </button>
                  <button
                    type="button"
                    disabled={totalSidebarPages === 0}
                    onClick={() => {
                      jumpToPage(Math.max(0, totalSidebarPages - 1));
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer"
                  >
                    頁面導覽 — 最末頁
                  </button>
                  <div className="my-1 border-t border-[#E2E8F0]" />
                  <button
                    type="button"
                    onClick={() => {
                      adjustZoomAnchored((z) => z + 15);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <span>放大畫面 (+15%)</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl++</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      adjustZoomAnchored((z) => z - 15);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <span>縮小畫面 (-15%)</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+-</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      adjustZoomAnchored(() => 100);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <span>實際大小 (100%)</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+0</span>
                  </button>
                  <div className="my-1 border-t border-[#E2E8F0]" />
                  <button
                    type="button"
                    onClick={() => {
                      setTopView('document');
                      setShowLeftPane((v) => !v);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    {showLeftPane ? '✓ ' : ''}顯示左側頁面縮圖列
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTopView('document');
                      setShowRightPane((v) => !v);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    {showRightPane ? '✓ ' : ''}顯示右側工具屬性面板
                  </button>
                  <div className="my-1 border-t border-[#E2E8F0]" />
                  <button
                    type="button"
                    onClick={() => {
                      const anyOpen = showLeftPane || showRightPane;
                      setShowLeftPane(!anyOpen);
                      setShowRightPane(!anyOpen);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <span>閱讀模式(D)</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+H</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!document.fullscreenElement) {
                        void document.documentElement.requestFullscreen?.();
                      } else {
                        void document.exitFullscreen?.();
                      }
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <span>全螢幕模式(F)</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">Ctrl+L</span>
                  </button>
                </div>
              )}
            </div>

            {/* 視窗(W) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'window' ? null : 'window'))}
                className={`px-2 py-0.5 rounded-xs cursor-pointer ${
                  openMenu === 'window'
                    ? 'bg-[#C81432] text-white font-medium'
                    : 'hover:bg-[#E5E7EB]'
                }`}
              >
                視窗(W)
              </button>
              {openMenu === 'window' && (
                <div className="absolute left-0 top-full mt-1 z-40 w-44 bg-white border border-[#CBD5E1] shadow-2xl rounded-xs py-1 text-xs text-[#1F2937]">
                  <button
                    type="button"
                    onClick={() => {
                      setTopView('home');
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    首頁工作區
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTopView('tools');
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    工具中心
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTopView('document');
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    文件編輯器
                  </button>
                </div>
              )}
            </div>

            {/* 說明(H) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'help' ? null : 'help'))}
                className={`px-2 py-0.5 rounded-xs cursor-pointer ${
                  openMenu === 'help'
                    ? 'bg-[#C81432] text-white font-medium'
                    : 'hover:bg-[#E5E7EB]'
                }`}
              >
                說明(H)
              </button>
              {openMenu === 'help' && (
                <div className="absolute left-0 top-full mt-1 z-40 w-48 bg-white border border-[#CBD5E1] shadow-2xl rounded-xs py-1 text-xs text-[#1F2937]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowShortcutsModal(true);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <span>快捷鍵一覽</span>
                    <span className="font-mono text-[10px] text-[#6B7280]">?</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAboutModal(true);
                      setOpenMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    關於 SnapPDF
                  </button>
                </div>
              )}
            </div>
          </div>

          {activeFile && (
            <div className="flex items-center gap-2 bg-[#F1F5F9] border border-[#D1D5DB] rounded-xs px-2 py-0.5 min-w-0 max-w-[180px] sm:max-w-xs">
              <span className="truncate text-[11px] text-[#1F2937]">{activeFile.name}</span>
              <button
                type="button"
                aria-label="關閉檔案"
                onClick={() => {
                  setActiveFile(null);
                  setDocPages([]);
                  setOrgPages([]);
                  setOrgSources(new Map());
                  setCompressedBlob(null);
                  setRenderedImages([]);
                  setAnnotations([]);
                  setMeasurements([]);
                  setCompareResults([]);
                }}
                className="text-[#6B7280] hover:text-[#111827] cursor-pointer shrink-0"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            title="切換左側頁面縮圖"
            onClick={() => setShowLeftPane((v) => !v)}
            className={`hidden lg:inline-flex p-1 rounded-xs border cursor-pointer ${
              showLeftPane
                ? 'bg-[#E5E7EB] border-[#CBD5E1] text-[#A80F28]'
                : 'border-transparent text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <PanelLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            title="切換右側工具面板"
            onClick={() => setShowRightPane((v) => !v)}
            className={`hidden lg:inline-flex p-1 rounded-xs border cursor-pointer ${
              showRightPane
                ? 'bg-[#E5E7EB] border-[#CBD5E1] text-[#A80F28]'
                : 'border-transparent text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
          </button>

          {installPrompt && (
            <button
              type="button"
              onClick={handleInstallApp}
              className="brass-btn rounded-xs px-2 py-0.5 font-mono text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Smartphone className="h-3 w-3" />
              <span className="hidden sm:inline">安裝 App</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Desktop Adobe Acrobat Style Primary Toolbar (lg+) */}
      <nav
        aria-label="主工具列"
        className="hidden lg:flex h-11 shrink-0 bg-white border-b border-[#D1D5DB] px-3 items-center justify-between gap-3 relative z-30"
      >
        <div className="flex items-center gap-1 shrink-0 h-full">
          {(
            [
              { id: 'home', label: '首頁' },
              { id: 'tools', label: '工具' },
              { id: 'document', label: '文件' },
            ] as const
          ).map((tab) => {
            const active = topView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTopView(tab.id)}
                className={`relative h-full px-3.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-[#111827]'
                    : 'text-[#6B7280] hover:text-[#1F2937]'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute bottom-0 inset-x-2 h-[2px] bg-[#C81432]" />
                )}
              </button>
            );
          })}

          <div className="h-5 w-px bg-[#D1D5DB] mx-2" />

          {/* Quick File & Print Icons */}
          <button
            type="button"
            title="開啟 PDF"
            onClick={() => openPdfInputRef.current?.click()}
            className="p-1.5 rounded-xs text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827] cursor-pointer"
          >
            <FolderOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="下載儲存目前 PDF"
            disabled={!activeFile}
            onClick={handleDownloadActivePdf}
            className="p-1.5 rounded-xs text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827] disabled:opacity-30 cursor-pointer"
          >
            <Save className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="列印"
            disabled={!activeFile}
            onClick={() => window.print()}
            className="hidden sm:inline-flex p-1.5 rounded-xs text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827] disabled:opacity-30 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
          </button>

          <div className="h-5 w-px bg-[#D1D5DB] mx-1.5" />

          {/* Zoom Controls */}
          <button
            type="button"
            title="縮小 (Ctrl+- / Ctrl+滾輪)"
            onClick={() => adjustZoomAnchored((z) => z - 15)}
            className="p-1.5 rounded-xs text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827] cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="重設為 100% (Ctrl+0)"
            onClick={() => adjustZoomAnchored(() => 100)}
            className="font-mono text-[11px] w-11 text-center text-[#A80F28] hover:bg-[#E5E7EB] rounded-xs py-0.5 cursor-pointer"
          >
            {zoom}%
          </button>
          <button
            type="button"
            title="放大 (Ctrl++ / Ctrl+滾輪)"
            onClick={() => adjustZoomAnchored((z) => z + 15)}
            className="p-1.5 rounded-xs text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827] cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <div className="h-5 w-px bg-[#D1D5DB] mx-1.5" />

          {/* Page Navigation (↑ ↓ 1 / N) */}
          <button
            type="button"
            title="上一頁"
            disabled={activePageIndex <= 0}
            onClick={() => jumpToPage(Math.max(0, activePageIndex - 1))}
            className="p-1 rounded-xs text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827] disabled:opacity-30 cursor-pointer"
          >
            <ArrowUpCircle className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="下一頁"
            disabled={activePageIndex >= totalSidebarPages - 1}
            onClick={() =>
              jumpToPage(Math.min(Math.max(0, totalSidebarPages - 1), activePageIndex + 1))
            }
            className="p-1 rounded-xs text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827] disabled:opacity-30 cursor-pointer"
          >
            <ArrowDownCircle className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-1.5 px-1 font-mono text-xs text-[#6B7280]">
            <span className="inline-block min-w-[26px] text-center bg-[#F8F9FA] border border-[#CBD5E1] rounded-xs px-1.5 py-0.5 text-[#111827]">
              {totalSidebarPages > 0 ? activePageIndex + 1 : 0}
            </span>
            <span>/ {totalSidebarPages}</span>
          </div>

          <div className="h-5 w-px bg-[#D1D5DB] mx-1.5 hidden sm:block" />

          {/* Quick Comment & Highlighter */}
          <button
            type="button"
            title="新增註解文字"
            onClick={() => {
              setTopView('document');
              setActiveTool('annotate');
              setAnnKind('text');
              setAnnSubTool('text');
              setShowRightPane(true);
              setMobilePane('canvas');
            }}
            className={`hidden sm:inline-flex p-1.5 rounded-xs cursor-pointer ${
              topView === 'document' && activeTool === 'annotate' && annSubTool === 'text'
                ? 'bg-[#E2E8F0] text-[#A80F28]'
                : 'text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827]'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="螢光筆"
            onClick={() => {
              setTopView('document');
              setActiveTool('annotate');
              setAnnKind('highlight');
              setAnnSubTool('highlight');
              setShowRightPane(true);
              setMobilePane('canvas');
            }}
            className={`hidden sm:inline-flex p-1.5 rounded-xs cursor-pointer ${
              topView === 'document' && activeTool === 'annotate' && annSubTool === 'highlight'
                ? 'bg-[#E2E8F0] text-[#A80F28]'
                : 'text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827]'
            }`}
          >
            <Highlighter className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="編輯原文字 / 圖片"
            onClick={() => {
              setTopView('document');
              setActiveTool('edit-content');
              setShowRightPane(true);
              setMobilePane('canvas');
            }}
            className={`hidden sm:inline-flex p-1.5 rounded-xs cursor-pointer ${
              topView === 'document' && activeTool === 'edit-content'
                ? 'bg-[#FDF2F4] text-[#A80F28]'
                : 'text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827]'
            }`}
          >
            <Type className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="表單填寫 / 建立"
            onClick={() => {
              setTopView('document');
              setActiveTool('forms');
              setShowRightPane(true);
              setMobilePane('canvas');
            }}
            className={`hidden sm:inline-flex p-1.5 rounded-xs cursor-pointer ${
              topView === 'document' && activeTool === 'forms'
                ? 'bg-[#FDF2F4] text-[#A80F28]'
                : 'text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827]'
            }`}
          >
            <CheckSquare className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="手寫電子簽名"
            onClick={() => {
              setTopView('document');
              setActiveTool('sign');
              setShowRightPane(true);
              setMobilePane('canvas');
            }}
            className={`hidden sm:inline-flex p-1.5 rounded-xs cursor-pointer ${
              topView === 'document' && activeTool === 'sign'
                ? 'bg-[#FDF2F4] text-[#A80F28]'
                : 'text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827]'
            }`}
          >
            <PenLine className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="翻譯 PDF 內容"
            onClick={() => {
              setTopView('document');
              setActiveTool('translate');
              setShowRightPane(true);
              setMobilePane('inspector');
            }}
            className={`hidden sm:inline-flex p-1.5 rounded-xs cursor-pointer ${
              topView === 'document' && activeTool === 'translate'
                ? 'bg-[#FDF2F4] text-[#A80F28]'
                : 'text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827]'
            }`}
          >
            <Languages className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="搜尋內文 (Ctrl+F)"
            disabled={!activeFile}
            onClick={() => {
              setTopView('document');
              setIsSearchOpen((v) => !v);
              setTimeout(() => searchInputRef.current?.focus(), 50);
            }}
            className={`hidden sm:inline-flex p-1.5 rounded-xs disabled:opacity-30 cursor-pointer ${
              isSearchOpen
                ? 'bg-[#E2E8F0] text-[#A80F28]'
                : 'text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827]'
            }`}
          >
            <Search className="h-4 w-4" />
          </button>
        </div>

        {/* Right side of primary toolbar: minimal icon-only active tool switcher */}
        <div className="hidden md:flex items-center gap-1 shrink-0 relative">
          {(() => {
            const activeItem = TOOL_RIBBON.find((t) => t.id === activeTool);
            const ActiveIcon = activeItem?.icon ?? SlidersHorizontal;
            return (
              <button
                type="button"
                title={`目前工具：${activeItem?.label ?? ''}（點擊切換更多工具）`}
                onClick={() => setIsTopToolMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xs border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#E2E8F0] px-2 py-1 text-[#A80F28] cursor-pointer"
              >
                <ActiveIcon className="h-4 w-4" />
                <ChevronDown className="h-3 w-3 text-[#6B7280]" />
              </button>
            );
          })()}

          {isTopToolMenuOpen && (
            <div className="absolute right-0 top-full mt-1 z-50 w-48 bg-white border border-[#CBD5E1] shadow-2xl rounded-sm py-1 max-h-[70vh] overflow-y-auto">
              {TOOL_RIBBON.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTopView('document');
                      setActiveTool(t.id);
                      setShowRightPane(true);
                      setIsTopToolMenuOpen(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left text-xs flex items-center gap-2 cursor-pointer ${
                      activeTool === t.id
                        ? 'bg-[#FDF2F4] text-[#A80F28] font-semibold'
                        : 'text-[#374151] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 text-[#C81432]" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      {/* VIEW A: HOME */}
      {topView === 'home' && (
        <div className="flex-1 overflow-y-auto bg-[#F3F4F6] p-6 sm:p-10">
          <div className="mx-auto max-w-4xl space-y-8">
            <div className="bg-[#F9FAFB] border border-[#E2E8F0] rounded-sm p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C81432]">
                  LOCAL OFFLINE PDF WORKSPACE
                </p>
                <h1 className="text-xl sm:text-2xl font-semibold text-[#111827]">
                  歡迎使用 SnapPDF
                </h1>
                <p className="text-xs text-[#6B7280]">
                  所有壓縮、合併、貝氏編號、標註與比例尺測量皆在您的裝置本機執行。
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setTopView('document');
                    openPdfInputRef.current?.click();
                  }}
                  className="brass-btn rounded-sm px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  開啟 PDF
                </button>
                <button
                  type="button"
                  onClick={() => setTopView('tools')}
                  className="rounded-sm border border-[#CBD5E1] bg-[#E5E7EB] px-4 py-2 text-xs text-[#1F2937] hover:bg-[#E2E8F0] cursor-pointer"
                >
                  瀏覽全部工具
                </button>
              </div>
            </div>

            {activeFile && (
              <div className="space-y-3">
                <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#6B7280]">
                  目前開啟的文件
                </h2>
                <button
                  type="button"
                  onClick={() => setTopView('document')}
                  className="w-full bg-[#F9FAFB] border border-[#E2E8F0] hover:border-[#C81432] rounded-sm p-4 flex items-center justify-between text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="h-5 w-5 text-[#C81432] shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{activeFile.name}</p>
                      <p className="font-mono text-[11px] text-[#6B7280]">
                        {formatBytes(activeFile.size)} · {docPages.length} 頁
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-[#C81432]">繼續編輯 →</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW B: TOOLS CENTER (Adobe Tools Grid) */}
      {topView === 'tools' && (
        <div className="flex-1 overflow-y-auto bg-[#F3F4F6] p-6 sm:p-10">
          <div className="mx-auto max-w-5xl space-y-8">
            <div className="border-b border-[#D1D5DB] pb-3">
              <h1 className="text-lg font-semibold text-[#111827]">工具中心</h1>
              <p className="text-xs text-[#6B7280] mt-0.5">
                選擇任一工具立即進入文件編輯器
              </p>
            </div>

            {TOOL_GROUPS.map((group) => (
              <div key={group.title} className="space-y-3">
                <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#C81432]">
                  {group.title}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isSelected = activeTool === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTool(item.id);
                          setTopView('document');
                          const isCanvasTool =
                            item.id === 'annotate' ||
                            item.id === 'measure' ||
                            item.id === 'sign' ||
                            item.id === 'redact' ||
                            item.id === 'compare';
                          setMobilePane(
                            isCanvasTool && activeFile ? 'canvas' : 'inspector'
                          );
                        }}
                        className={`text-left rounded-sm border p-4 transition-all flex items-start gap-3.5 cursor-pointer ${
                          isSelected
                            ? 'bg-[#FDF2F4] border-[#C81432]'
                            : 'bg-[#F9FAFB] border-[#E2E8F0] hover:border-[#94A3B8] hover:bg-[#E2E8F0]'
                        }`}
                      >
                        <div className="h-9 w-9 shrink-0 rounded-sm bg-[#E5E7EB] border border-[#CBD5E1] flex items-center justify-center text-[#C81432]">
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#111827]">
                            {item.label}
                          </div>
                          <p className="mt-1 text-xs text-[#6B7280] leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW C: DOCUMENT 3-PANE EDITOR */}
      {topView === 'document' && (
        <>
      {/* 3. Main Workspace with Acrobat-Style Left & Right Icon Rails */}
      <div className="flex-1 min-h-0 flex relative">
        {/* LEFT ICON RAIL (always visible on desktop) */}
        <div
          aria-label="左側導覽圖標列"
          className="hidden lg:flex w-10 shrink-0 flex-col items-center py-2 gap-1 bg-[#F3F4F6] border-r border-[#D1D5DB]"
        >
          {(
            [
              {
                id: 'pages',
                label: isOrganizeMode ? '頁面調序' : '頁面縮圖',
                icon: Copy,
                badge: totalSidebarPages,
              },
              {
                id: 'bookmarks',
                label: '書籤目錄',
                icon: Bookmark,
                badge: docOutline.length,
              },
              {
                id: 'layers',
                label: '圖層管理',
                icon: Layers,
                badge: annLayers.length + nativeLayers.length,
              },
            ] as const
          ).map((rail) => {
            const Icon = rail.icon;
            const isActive = showLeftPane && leftSidebarTab === rail.id;
            return (
              <button
                key={rail.id}
                type="button"
                title={`${rail.label} (${rail.badge})`}
                onClick={() => {
                  if (showLeftPane && leftSidebarTab === rail.id) {
                    setShowLeftPane(false);
                  } else {
                    setLeftSidebarTab(rail.id);
                    setShowLeftPane(true);
                  }
                }}
                className={`relative w-8 h-8 rounded-xs flex items-center justify-center transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#C81432] shadow-2xs border border-[#CBD5E1]'
                    : 'text-[#6B7280] hover:bg-[#E5E7EB] hover:text-[#111827]'
                }`}
              >
                {isActive && (
                  <span className="absolute -left-1 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[#C81432]" />
                )}
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>

        {/* LEFT PANE: Slide-over Drawer on mobile (< lg), Docked Sidebar on desktop (lg+) */}
        {showLeftPane && (
          <>
            <div
              onClick={() => setShowLeftPane(false)}
              className="lg:hidden fixed inset-0 z-30 bg-black/35"
            />
            <aside
              className={`fixed inset-y-0 left-0 z-40 w-64 shadow-2xl lg:static lg:z-auto lg:shadow-none flex ${
                leftSidebarTab === 'pages' ? 'lg:w-48' : 'lg:w-68 xl:w-72'
              } shrink-0 flex-col bg-[#F9FAFB] border-r border-[#D1D5DB] transition-[width] duration-150`}
            >
              <div className="h-9 shrink-0 bg-white border-b border-[#E5E7EB] px-3 flex items-center justify-between">
                <span className="text-xs font-medium text-[#374151]">
                  {leftSidebarTab === 'pages'
                    ? isOrganizeMode
                      ? '調序'
                      : '頁面縮圖'
                    : leftSidebarTab === 'bookmarks'
                      ? '書籤'
                      : '圖層'}
                </span>
                <div className="flex items-center gap-0.5">
                  {leftSidebarTab === 'pages' && !isOrganizeMode && docPages.length > 0 && (
                    <>
                      <button
                        type="button"
                        title="合併其他 PDF"
                        disabled={isMutatingPages}
                        onClick={() => inlineMergeInputRef.current?.click()}
                        className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#C81432] disabled:opacity-35 cursor-pointer"
                      >
                        <FileUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="插入空白頁"
                        disabled={isMutatingPages}
                        onClick={() =>
                          void runDirectPageMutation(
                            (bytes) => insertBlankPdfPageBytes(bytes, activePageIndex),
                            activePageIndex + 1
                          )
                        }
                        className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#C81432] disabled:opacity-35 cursor-pointer"
                      >
                        <FilePlus2 className="h-3.5 w-3.5" />
                      </button>
                      {pdfPageUndoStack.length > 0 && (
                        <button
                          type="button"
                          title={`復原頁面編輯 (${pdfPageUndoStack.length})`}
                          disabled={isMutatingPages}
                          onClick={() => void handleUndoDirectPageMutation()}
                          className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#111827] disabled:opacity-35 cursor-pointer"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {selectedThumbPages.size > 0 && (
                        <button
                          type="button"
                          title={`拆分匯出已勾選的 ${selectedThumbPages.size} 頁`}
                          disabled={isMutatingPages}
                          onClick={() => void handleInlineExtractSelected()}
                          className="p-1 rounded-xs bg-[#FDF2F4] text-[#C81432] hover:bg-[#FCE7EB] disabled:opacity-35 cursor-pointer"
                        >
                          <Scissors className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    title="關閉左側面板"
                    onClick={() => setShowLeftPane(false)}
                    className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#111827] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {leftSidebarTab === 'layers' ? (
                <LayersPanel
                  layers={annLayers}
                  activeLayerId={activeLayerId}
                  currentPageIndex={activePageIndex}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  nativeLayers={nativeLayers}
                  isUpdatingNativeLayers={false}
                  onSelectActiveLayer={setActiveLayerId}
                  onAddLayer={(name) => {
                    const id = crypto.randomUUID();
                    setAnnLayers((prev) => [
                      ...prev,
                      { id, name, visible: true, locked: false, opacity: 1 },
                    ]);
                    setActiveLayerId(id);
                  }}
                  onRenameLayer={(id, name) =>
                    setAnnLayers((prev) =>
                      prev.map((l) => (l.id === id ? { ...l, name } : l))
                    )
                  }
                  onToggleLayerVisible={(id) =>
                    setAnnLayers((prev) =>
                      prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l))
                    )
                  }
                  onSetAllLayersVisible={(visible) =>
                    setAnnLayers((prev) => prev.map((l) => ({ ...l, visible })))
                  }
                  onToggleLayerLocked={(id) =>
                    setAnnLayers((prev) =>
                      prev.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l))
                    )
                  }
                  onChangeLayerOpacity={(id, opacity) =>
                    setAnnLayers((prev) =>
                      prev.map((l) => (l.id === id ? { ...l, opacity } : l))
                    )
                  }
                  onMoveLayer={(id, dir) =>
                    setAnnLayers((prev) => {
                      const idx = prev.findIndex((l) => l.id === id);
                      if (idx < 0) return prev;
                      const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
                      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
                      const copy = [...prev];
                      const [moved] = copy.splice(idx, 1);
                      copy.splice(targetIdx, 0, moved);
                      return copy;
                    })
                  }
                  onDeleteLayer={(id) => {
                    if (annLayers.length <= 1) return;
                    const fallback = annLayers.find((l) => l.id !== id) ?? DEFAULT_ANNOTATION_LAYER;
                    setAnnLayers((prev) => prev.filter((l) => l.id !== id));
                    setAnnotations((prev) =>
                      prev.filter((a) => (a.layerId ?? DEFAULT_ANNOTATION_LAYER.id) !== id)
                    );
                    if (activeLayerId === id) {
                      setActiveLayerId(fallback.id);
                    }
                  }}
                  onSelectAnnotationItem={(ann) => {
                    setActiveTool('annotate');
                    setAnnSubTool('select');
                    setSelectedAnnotationId(ann.id);
                    setShowRightPane(true);
                    jumpToPage(ann.pageIndex);
                  }}
                  onDeleteAnnotationItem={handleDeleteAnnotation}
                  onToggleNativeLayer={(id) => void handleToggleNativeLayer(id)}
                  onSetAllNativeLayersVisible={(vis) =>
                    void handleSetAllNativeLayersVisible(vis)
                  }
                />
              ) : leftSidebarTab === 'bookmarks' ? (
                <BookmarksPanel
                  outline={docOutline}
                  activePageIndex={activePageIndex}
                  onJumpToPage={jumpToPage}
                />
              ) : totalSidebarPages === 0 ? (
                <p className="text-center text-xs text-[#9CA3AF] py-8">尚未開啟 PDF</p>
              ) : isOrganizeMode ? (
                orgPages.map((p, idx) => (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={() => setDragThumbIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragThumbIndex === null || dragThumbIndex === idx) return;
                      setOrgPages((prev) => {
                        const copy = [...prev];
                        const [moved] = copy.splice(dragThumbIndex, 1);
                        copy.splice(idx, 0, moved);
                        return copy;
                      });
                      setActivePageIndex(idx);
                      setDragThumbIndex(null);
                    }}
                    onClick={() => jumpToPage(idx)}
                    className={`p-2 rounded-sm border transition-all cursor-grab active:cursor-grabbing ${
                      activePageIndex === idx
                        ? 'border-[#C81432] bg-[#E5E7EB]'
                        : 'border-[#E5E7EB] bg-[#F1F5F9] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-mono text-[10px] text-[#C81432]">
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOrgPages((prev) =>
                            prev.map((item) =>
                              item.id === p.id
                                ? { ...item, selected: !item.selected }
                                : item
                            )
                          );
                        }}
                        className={`h-3.5 w-3.5 rounded-xs border flex items-center justify-center cursor-pointer ${
                          p.selected
                            ? 'bg-[#C81432] border-[#D8BE88] text-[#141517]'
                            : 'border-[#52535A]'
                        }`}
                      >
                        {p.selected && <Check className="h-2.5 w-2.5" />}
                      </button>
                    </div>
                    <div className="aspect-[3/4] bg-[#E5E7EB] flex items-center justify-center overflow-hidden p-1">
                      <div
                        className="w-full h-full flex items-center justify-center transition-transform"
                        style={{ transform: `rotate(${p.rotation}deg)` }}
                      >
                        <VirtualThumbnail
                          pdfDoc={
                            p.sourceFileId === baseOrgSourceId
                              ? activePdfDoc
                              : null
                          }
                          pageNumber={p.sourcePageIndex + 1}
                          cachedUrl={p.thumbnailUrl}
                          ocgConfig={ocgConfig}
                          ocgRevision={ocgRevision}
                          alt={`Page ${idx + 1}`}
                          onThumbnailReady={handleThumbnailReady}
                        />
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="space-y-2">
                  {docPages.map((p, idx) => {
                    const isChecked = selectedThumbPages.has(idx);
                    const isDropTarget =
                      sidebarDropIndex === idx &&
                      sidebarDragIndex !== null &&
                      sidebarDragIndex !== idx;

                    return (
                      <div
                        key={p.pageNumber}
                        draggable={!isMutatingPages}
                        onDragStart={() => setSidebarDragIndex(idx)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (sidebarDragIndex !== null) setSidebarDropIndex(idx);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const from = sidebarDragIndex;
                          setSidebarDragIndex(null);
                          setSidebarDropIndex(null);
                          if (from !== null && from !== idx) {
                            void runDirectPageMutation(
                              (bytes) => reorderPdfPageBytes(bytes, from, idx),
                              idx
                            );
                          }
                        }}
                        onDragEnd={() => {
                          setSidebarDragIndex(null);
                          setSidebarDropIndex(null);
                        }}
                        onClick={() => jumpToPage(idx)}
                        className={`group relative w-full p-2 rounded-sm border transition-all cursor-grab active:cursor-grabbing ${
                          activePageIndex === idx
                            ? 'border-[#C81432] bg-[#E5E7EB]'
                            : 'border-[#E5E7EB] bg-[#F1F5F9] hover:border-[#94A3B8]'
                        } ${isDropTarget ? 'border-t-4 border-t-[#C81432]' : ''}`}
                      >
                        {/* Hover/Checked Mini Controls */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute top-2.5 right-2.5 z-10 flex items-center gap-0.5 rounded-xs bg-white/95 border border-[#CBD5E1] px-1 py-0.5 shadow-xs transition-opacity ${
                            isChecked
                              ? 'opacity-100'
                              : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <button
                            type="button"
                            title="旋轉 90°"
                            disabled={isMutatingPages}
                            onClick={() =>
                              void runDirectPageMutation((bytes) =>
                                rotatePdfPageBytes(bytes, idx, 90)
                              )
                            }
                            className="p-0.5 rounded-xs text-[#6B7280] hover:text-[#111827] disabled:opacity-30 cursor-pointer"
                          >
                            <RotateCw className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title="刪除此頁"
                            disabled={isMutatingPages || docPages.length <= 1}
                            onClick={() =>
                              void runDirectPageMutation(
                                (bytes) => deletePdfPageBytes(bytes, idx),
                                Math.max(0, idx - 1)
                              )
                            }
                            className="p-0.5 rounded-xs text-[#6B7280] hover:text-rose-600 disabled:opacity-25 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title="勾選以便拆分"
                            onClick={() =>
                              setSelectedThumbPages((prev) => {
                                const next = new Set(prev);
                                if (next.has(idx)) next.delete(idx);
                                else next.add(idx);
                                return next;
                              })
                            }
                            className={`ml-0.5 h-3.5 w-3.5 rounded-xs border flex items-center justify-center cursor-pointer ${
                              isChecked
                                ? 'bg-[#C81432] border-[#C81432] text-white'
                                : 'border-[#CBD5E1] bg-white'
                            }`}
                          >
                            {isChecked && <Check className="h-2.5 w-2.5" />}
                          </button>
                        </div>

                        <div className="aspect-[3/4] bg-[#E5E7EB] flex items-center justify-center overflow-hidden p-1">
                          <VirtualThumbnail
                            pdfDoc={activePdfDoc}
                            pageNumber={p.pageNumber}
                            cachedUrl={p.thumbnailUrl}
                            ocgConfig={ocgConfig}
                            ocgRevision={ocgRevision}
                            alt={`Page ${p.pageNumber}`}
                            onThumbnailReady={handleThumbnailReady}
                          />
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-center text-[#6B7280]">
                          {p.pageNumber}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
          </>
        )}

        {/* CENTER PANE: Document Canvas (Always visible on both mobile and desktop) */}
        <main
          ref={canvasContainerRef}
          onPointerDown={(e) => {
            if (
              canvasToolMode !== 'hand' ||
              activeTool === 'annotate' ||
              activeTool === 'measure' ||
              e.button !== 0
            ) {
              return;
            }
            const el = canvasContainerRef.current;
            if (!el) return;
            panStateRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              scrollLeft: el.scrollLeft,
              scrollTop: el.scrollTop,
            };
          }}
          onPointerMove={(e) => {
            const pan = panStateRef.current;
            const el = canvasContainerRef.current;
            if (!pan || !el) return;
            el.scrollLeft = pan.scrollLeft - (e.clientX - pan.startX);
            el.scrollTop = pan.scrollTop - (e.clientY - pan.startY);
          }}
          onPointerUp={() => {
            panStateRef.current = null;
          }}
          onPointerLeave={() => {
            panStateRef.current = null;
          }}
          onScroll={() => {
            if (selectionPopover) setSelectionPopover(null);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const files = e.dataTransfer.files;
            if (!files || files.length === 0) return;
            if (activeTool === 'img-to-pdf') {
              handleAddImages(files);
            } else if (activeTool === 'organize' && activeFile) {
              void handleAppendPdfToOrganize(files);
            } else {
              const firstPdf = Array.from(files).find(
                (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
              );
              if (firstPdf) void openPdfDocument(firstPdf);
            }
          }}
          className={`flex flex-1 min-w-0 flex-col bg-[#E5E7EB] overflow-auto relative ${
            canvasToolMode === 'hand' &&
            activeTool !== 'annotate' &&
            activeTool !== 'measure'
              ? 'cursor-grab active:cursor-grabbing'
              : ''
          } ${isDragging ? 'ring-2 ring-inset ring-[#C81432]' : ''}`}
        >
          {/* Floating Ctrl+F Search Bar */}
          {isSearchOpen && (
            <div className="sticky top-3 ml-auto mr-4 z-30 bg-white/95 backdrop-blur-md border border-[#CBD5E1] rounded-sm px-3 py-2 shadow-2xl flex items-center gap-2 w-72 sm:w-80">
              <Search className="h-3.5 w-3.5 text-[#C81432] shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchMatchCursor(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchMatches.length > 0) {
                    const next = (searchMatchCursor + 1) % searchMatches.length;
                    setSearchMatchCursor(next);
                    jumpToPage(searchMatches[next]);
                  }
                }}
                placeholder="搜尋 PDF 內文關鍵字..."
                className="flex-1 min-w-0 bg-transparent text-xs text-[#111827] focus:outline-none"
              />
              {searchQuery.trim() && (
                <span className="font-mono text-[10px] text-[#C81432] shrink-0">
                  {searchMatches.length > 0
                    ? `${(searchMatchCursor % searchMatches.length) + 1}/${searchMatches.length} 頁`
                    : '0 頁'}
                </span>
              )}
              <button
                type="button"
                disabled={searchMatches.length === 0}
                onClick={() => {
                  if (searchMatches.length === 0) return;
                  const prev =
                    (searchMatchCursor - 1 + searchMatches.length) % searchMatches.length;
                  setSearchMatchCursor(prev);
                  jumpToPage(searchMatches[prev]);
                }}
                className="p-0.5 text-[#6B7280] hover:text-[#111827] disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={searchMatches.length === 0}
                onClick={() => {
                  if (searchMatches.length === 0) return;
                  const next = (searchMatchCursor + 1) % searchMatches.length;
                  setSearchMatchCursor(next);
                  jumpToPage(searchMatches[next]);
                }}
                className="p-0.5 text-[#6B7280] hover:text-[#111827] disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="p-0.5 text-[#6B7280] hover:text-[#111827] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {(isLoadingDoc || isComparing) && (
            <div className="m-auto flex flex-col items-center gap-2 text-xs text-[#A80F28]">
              <Loader2 className="h-6 w-6 animate-spin" />
              <span className="font-mono">
                {compareProgress || docLoadProgress || '處理中...'}
              </span>
            </div>
          )}

          {/* Empty Workspace State */}
          {!isLoadingDoc &&
            !isComparing &&
            activeTool !== 'img-to-pdf' &&
            (isOrganizeMode ? orgPages.length === 0 : docPages.length === 0) && (
              <div className="m-auto max-w-md w-full px-6">
                <div className="bg-white border border-[#CBD5E1] rounded-sm p-8 text-center space-y-4 shadow-xl">
                  <div className="mx-auto h-12 w-12 rounded-sm bg-[#FDF2F4] border border-[#CBD5E1] flex items-center justify-center text-[#C81432]">
                    <FileText className="h-6 w-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-[#111827]">
                      開啟 PDF 文件開始編輯
                    </h2>
                    <p className="text-xs text-[#6B7280]">
                      拖放 PDF 到此畫布，或點擊下方按鈕選取檔案（100% 本機離線處理）
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => openPdfInputRef.current?.click()}
                      className="brass-btn rounded-sm px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      開啟 PDF 檔案
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void createDemoSamplePdfFile().then((demoFile) =>
                          openPdfDocument(demoFile)
                        );
                      }}
                      className="rounded-sm border border-[#C81432] bg-[#FDF2F4] px-4 py-2 text-xs font-semibold text-[#A80F28] hover:bg-[#FCE7EB] cursor-pointer"
                    >
                      載入範例 PDF 試用
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTool('img-to-pdf');
                        setMobilePane('inspector');
                      }}
                      className="rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] px-4 py-2 text-xs text-[#374151] hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      圖片轉 PDF
                    </button>
                  </div>
                </div>
              </div>
            )}

          {/* Compare View on Center Canvas */}
          {!isLoadingDoc &&
            !isComparing &&
            activeTool === 'compare' &&
            compareResults.length > 0 && (
              <div className="p-6 sm:p-8 flex flex-col items-center gap-6">
                {compareResults.map((res) => (
                  <div
                    key={res.pageNumber}
                    className="w-full max-w-4xl bg-white border border-[#CBD5E1] p-4 rounded-sm space-y-3"
                  >
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="text-[#C81432]">第 {res.pageNumber} 頁比對</span>
                      <span
                        className={
                          res.changedPercent > 0 ? 'text-rose-600' : 'text-emerald-400'
                        }
                      >
                        差異像素：{res.changedPercent}%
                      </span>
                    </div>

                    {compareViewMode === 'diff' ? (
                      <div className="bg-white p-1">
                        <img
                          src={res.diffOverlayUrl}
                          alt={`Diff page ${res.pageNumber}`}
                          className="w-full h-auto block"
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="bg-white p-1 relative">
                          <span className="absolute top-2 left-2 bg-black/75 text-white font-mono text-[10px] px-1.5 py-0.5">
                            V1 原版
                          </span>
                          <img
                            src={res.imgAUrl}
                            alt={`V1 page ${res.pageNumber}`}
                            className="w-full h-auto block"
                          />
                        </div>
                        <div className="bg-white p-1 relative">
                          <span className="absolute top-2 left-2 bg-black/75 text-[#A80F28] font-mono text-[10px] px-1.5 py-0.5">
                            V2 修訂版
                          </span>
                          <img
                            src={res.imgBUrl}
                            alt={`V2 page ${res.pageNumber}`}
                            className="w-full h-auto block"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

          {/* Image -> PDF Canvas Preview */}
          {!isLoadingDoc && activeTool === 'img-to-pdf' && (
            <div className="p-6 sm:p-8 flex flex-col items-center gap-6">
              {imgFiles.length === 0 ? (
                <div className="m-auto mt-16 bg-white border border-[#CBD5E1] rounded-sm p-8 text-center space-y-3 max-w-sm">
                  <p className="text-sm font-medium">尚未加入圖片</p>
                  <button
                    type="button"
                    onClick={() => addImagesInputRef.current?.click()}
                    className="brass-btn rounded-sm px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    選取 JPG / PNG 圖片
                  </button>
                </div>
              ) : (
                imgFiles.map((item, idx) => (
                  <div
                    key={item.id}
                    style={{ width: `${Math.round((560 * zoom) / 100)}px`, maxWidth: '100%' }}
                    className={`bg-white shadow-2xl relative ${
                      imgMarginMode === 'editorial' ? 'p-8' : 'p-0'
                    }`}
                  >
                    <span className="absolute top-2 left-2 bg-black/70 text-white font-mono text-[10px] px-1.5 py-0.5">
                      #{idx + 1}
                    </span>
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="w-full h-auto block"
                    />
                  </div>
                ))
              )}
            </div>
          )}

          {/* Active PDF Pages Canvas */}
          {!isLoadingDoc &&
            !isComparing &&
            activeTool !== 'img-to-pdf' &&
            !(activeTool === 'compare' && compareResults.length > 0) &&
            !isOrganizeMode &&
            docPages.length > 0 && (
              <div className="p-6 sm:p-8 flex flex-col items-center gap-6">
                {docPages.map((page, idx) => (
                  <div
                    key={page.pageNumber}
                    ref={(el) => {
                      if (el) canvasPageRefs.current.set(idx, el);
                      else canvasPageRefs.current.delete(idx);
                    }}
                    onClick={() => setActivePageIndex(idx)}
                    style={{
                      width: `${Math.round((page.width * zoom) / 100)}px`,
                      maxWidth: '100%',
                    }}
                    className={`relative bg-white shadow-[0_4px_20px_rgba(0,0,0,0.12)] transition-shadow ${
                      activePageIndex === idx ? 'ring-2 ring-[#C81432]' : ''
                    }`}
                  >
                    {/* Background color preview tint in Watermark mode */}
                    {activeTool === 'watermark' && bgColorHex !== 'none' && (
                      <div
                        className="pointer-events-none absolute inset-0 mix-blend-multiply"
                        style={{ backgroundColor: bgColorHex }}
                      />
                    )}

                    {activePdfDoc && (
                      <VirtualPdfPageCanvas
                        pdfDoc={activePdfDoc}
                        pageNumber={page.pageNumber}
                        baseWidthPt={page.width}
                        baseHeightPt={page.height}
                        zoom={zoom}
                        rotation={viewRotation}
                        ocgConfig={ocgConfig}
                        ocgRevision={ocgRevision}
                        textLoaded={Boolean(page.textLoaded)}
                        onPageDataReady={handlePageDataReady}
                      />
                    )}

                    {/* Selectable PDF TextLayer for direct highlight-to-translate */}
                    {canvasToolMode === 'select' &&
                      viewRotation % 360 === 0 &&
                      page.textContent &&
                      activeTool !== 'annotate' &&
                      activeTool !== 'measure' &&
                      activeTool !== 'sign' &&
                      activeTool !== 'redact' && (
                        <PdfTextLayerOverlay
                          textContent={page.textContent}
                          baseViewport={page.baseViewport}
                          pageWidthPt={page.width}
                          rotation={viewRotation}
                          onSelectText={(text, x, y) => {
                            if (activeTool === 'translate' && autoTranslateSelection) {
                              void handleSelectTranslate(text);
                            } else {
                              setSelectionPopover({ text, x, y });
                            }
                          }}
                        />
                      )}

                    {/* Crop Guide Overlay */}
                    {activeTool === 'crop' && (
                      <div
                        style={{
                          top: `${Math.min(40, (cropTop / 297) * 100)}%`,
                          right: `${Math.min(40, (cropRight / 210) * 100)}%`,
                          bottom: `${Math.min(40, (cropBottom / 297) * 100)}%`,
                          left: `${Math.min(40, (cropLeft / 210) * 100)}%`,
                        }}
                        className="pointer-events-none absolute border-2 border-dashed border-rose-500 bg-rose-500/5"
                      />
                    )}

                    {/* Live Watermark / Logo / Header / Footer Overlay */}
                    {activeTool === 'watermark' && (
                      <>
                        {logoPreviewUrl && (
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                            <img
                              src={logoPreviewUrl}
                              alt="Logo preview"
                              style={{
                                width: `${logoScale * 100}%`,
                                opacity: logoOpacity,
                              }}
                            />
                          </div>
                        )}
                        {wmText.trim() && (
                          <div
                            className={`pointer-events-none absolute inset-0 flex justify-center px-6 text-center font-medium ${
                              wmPosition === 'footer' ? 'items-end pb-8' : 'items-center'
                            }`}
                          >
                            <span
                              style={{
                                color: wmColor,
                                opacity: wmOpacity,
                                fontSize: `${Math.max(12, Math.round((wmFontSize * zoom) / 100))}px`,
                                transform:
                                  wmPosition === 'diagonal' ? 'rotate(-38deg)' : 'none',
                              }}
                            >
                              {wmText}
                            </span>
                          </div>
                        )}
                        {headerText.trim() && (
                          <div className="pointer-events-none absolute top-2.5 inset-x-0 text-center text-[11px] text-stone-700">
                            {headerText}
                          </div>
                        )}
                        {footerText.trim() && (
                          <div className="pointer-events-none absolute bottom-2.5 left-5 text-[11px] text-stone-700">
                            {footerText}
                          </div>
                        )}
                        {pageNumberPos !== 'none' && (
                          <div
                            className={`pointer-events-none absolute font-mono text-xs text-stone-700 ${
                              pageNumberPos === 'bottom-center'
                                ? 'bottom-3 inset-x-0 text-center'
                                : pageNumberPos === 'bottom-right'
                                  ? 'bottom-3 right-4'
                                  : 'top-3 right-4'
                            }`}
                          >
                            {page.pageNumber} / {docPages.length}
                          </div>
                        )}
                      </>
                    )}

                    {/* Live Bates Numbering Preview */}
                    {activeTool === 'bates' && (
                      <div
                        style={{ color: batesColor }}
                        className={`pointer-events-none absolute font-mono text-xs font-bold ${
                          batesPos === 'top-right'
                            ? 'top-3 right-4'
                            : batesPos === 'bottom-left'
                              ? 'bottom-3 left-4'
                              : batesPos === 'bottom-center'
                                ? 'bottom-3 inset-x-0 text-center'
                                : 'bottom-3 right-4'
                        }`}
                      >
                        {`${batesPrefix}${String(batesStart + idx).padStart(batesDigits, '0')}${batesSuffix}`}
                      </div>
                    )}

                    {/* Interactive Annotate, Measure, Sign & Redact Canvas Overlay */}
                    {(activeTool === 'annotate' ||
                      activeTool === 'measure' ||
                      activeTool === 'sign' ||
                      activeTool === 'redact') && (
                      <CanvasOverlay
                        mode={activeTool}
                        pageIndex={idx}
                        pageWidthPt={page.width}
                        pageHeightPt={page.height}
                        annSubTool={annSubTool}
                        activeAnnotationColor={annColor}
                        activeHighlightOpacity={annHighlightOpacity}
                        activeStrokeWidth={annStrokeWidth}
                        activeTextValue={annText}
                        activeStampLabel={annStamp}
                        textDefaults={annTextDefaults}
                        annotations={annotations}
                        layers={annLayers}
                        activeLayerId={activeLayerId}
                        selectedAnnotationId={selectedAnnotationId}
                        onSelectAnnotation={(annId) => {
                          setSelectedAnnotationId(annId);
                          if (
                            annId &&
                            typeof window !== 'undefined' &&
                            window.innerWidth < 1024
                          ) {
                            const target = annotations.find((a) => a.id === annId);
                            if (
                              annSubTool === 'select' ||
                              !target ||
                              target.kind === 'text' ||
                              target.kind === 'note' ||
                              target.kind === 'link' ||
                              target.kind === 'stamp'
                            ) {
                              setShowRightPane(true);
                            }
                          }
                        }}
                        onAddAnnotation={(ann) => {
                          setAnnotations((prev) => [...prev, ann]);
                          if (
                            typeof window !== 'undefined' &&
                            window.innerWidth < 1024 &&
                            (ann.kind === 'text' || ann.kind === 'note' || ann.kind === 'link')
                          ) {
                            setShowRightPane(true);
                          }
                        }}
                        onUpdateAnnotation={handleUpdateAnnotation}
                        onDeleteAnnotation={handleDeleteAnnotation}
                        activeMeasureKind={measureKind}
                        measureScaleRatio={measureScaleRatio}
                        measureUnit={measureUnit}
                        measurements={measurements}
                        draftMeasurePoints={
                          activePageIndex === idx ? draftMeasurePoints : []
                        }
                        onAddMeasurePoint={(pt) => handleAddMeasurePoint(pt, idx)}
                        onFinishMeasure={handleFinishDraftMeasure}
                        activeSignatureDataUrl={activeSignatureDataUrl}
                        signatureWidthRatio={signatureWidthRatio}
                        signatures={placedSignatures}
                        onAddSignature={(sig) =>
                          setPlacedSignatures((prev) => [...prev, sig])
                        }
                        redactions={redactions}
                        onAddRedaction={(box) =>
                          setRedactions((prev) => [...prev, box])
                        }
                        onJumpToPage={jumpToPage}
                      />
                    )}

                    {/* Interactive AcroForm Overlay */}
                    {activeTool === 'forms' && (
                      <FormPageOverlay
                        pageIndex={idx}
                        fields={formFields}
                        createKind={formCreateKind}
                        selectedFieldId={selectedFormFieldId}
                        onSelectField={setSelectedFormFieldId}
                        onUpdateFieldValue={(id, val) =>
                          setFormFields((prev) =>
                            prev.map((f) => (f.id === id ? { ...f, value: val } : f))
                          )
                        }
                        onCreateFieldAt={handleCreateFormFieldAt}
                      />
                    )}

                    {/* Interactive Native Text & Image Edit Overlay */}
                    {activeTool === 'edit-content' && (
                      <NativeEditOverlay
                        pageIndex={idx}
                        textBlocks={nativeTextBlocks}
                        imageBlocks={nativeImageBlocks}
                        selectedItemId={selectedNativeId}
                        insertMode={nativeInsertMode}
                        onSelectItem={(itemId) => {
                          setSelectedNativeId(itemId);
                          if (
                            itemId &&
                            typeof window !== 'undefined' &&
                            window.innerWidth < 1024
                          ) {
                            setShowRightPane(true);
                          }
                        }}
                        onAddNewTextAt={(pageIdx, nx, ny) => {
                          handleAddNewNativeTextAt(pageIdx, nx, ny);
                          if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                            setShowRightPane(true);
                          }
                        }}
                        onRequestInsertImageAt={(pageIdx, nx, ny) => {
                          pendingNewImagePosRef.current = { pageIndex: pageIdx, x: nx, y: ny };
                          nativeNewImgInputRef.current?.click();
                        }}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

          {/* Organize Mode Center Canvas (Full Interactive Grid Editor) */}
          {!isLoadingDoc && isOrganizeMode && orgPages.length > 0 && (
            <OrganizeGridCanvas
              pages={orgPages}
              activePageIndex={activePageIndex}
              baseOrgSourceId={baseOrgSourceId}
              activePdfDoc={activePdfDoc}
              ocgConfig={ocgConfig}
              ocgRevision={ocgRevision}
              zoom={zoom}
              isExporting={isExportingOrg}
              onSetPages={setOrgPages}
              onSelectActiveIndex={setActivePageIndex}
              onAddMorePdfs={() => mergePdfInputRef.current?.click()}
              onExportPdf={(onlySelected) => void handleExportOrganized(onlySelected)}
              onApplyToCurrentDoc={handleApplyOrganizedToCurrentDoc}
              onThumbnailReady={handleThumbnailReady}
            />
          )}

          {/* Mobile In-Preview Floating Action Bar for Canvas Tools (< lg, never covers PDF center) */}
          {activeFile && !isOrganizeMode && (
            <div className="lg:hidden sticky bottom-3 mx-auto z-20 mt-auto pb-1.5 px-2 pointer-events-none max-w-full">
              <div className="pointer-events-auto flex items-center gap-1 bg-[#2D2E32]/92 backdrop-blur-md border border-[#42434A] rounded-full px-2.5 py-1.5 shadow-xl text-[#ECE8E0] overflow-x-auto no-scrollbar">
                {activeTool === 'edit-content' && (
                  <>
                    <button
                      type="button"
                      title="點選改原字/圖"
                      onClick={() => setNativeInsertMode('select')}
                      className={`p-1.5 rounded-full cursor-pointer ${nativeInsertMode === 'select' ? 'bg-[#C81432] text-white' : 'text-[#C8C3B8]'}`}
                    >
                      <MousePointer className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="點擊頁面插入文字"
                      onClick={() => setNativeInsertMode('add-text')}
                      className={`p-1.5 rounded-full cursor-pointer ${nativeInsertMode === 'add-text' ? 'bg-[#C81432] text-white' : 'text-[#C8C3B8]'}`}
                    >
                      <Type className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="點擊頁面插入圖片"
                      onClick={() => setNativeInsertMode('add-image')}
                      className={`p-1.5 rounded-full cursor-pointer ${nativeInsertMode === 'add-image' ? 'bg-[#C81432] text-white' : 'text-[#C8C3B8]'}`}
                    >
                      <FileImage className="h-4 w-4" />
                    </button>
                  </>
                )}

                {activeTool === 'annotate' && (
                  <>
                    {(
                      [
                        { id: 'select', label: '選取', icon: MousePointer },
                        { id: 'highlight', label: '螢光筆', icon: Highlighter },
                        { id: 'pen', label: '畫筆', icon: PenTool },
                        { id: 'text', label: '文字', icon: Type },
                        { id: 'note', label: '便利貼', icon: MessageSquare },
                        { id: 'stamp', label: '圖章', icon: Stamp },
                      ] as const
                    ).map((sub) => {
                      const SIcon = sub.icon;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          title={sub.label}
                          onClick={() => {
                            setAnnSubTool(sub.id);
                            if (sub.id !== 'select') setAnnKind(sub.id);
                          }}
                          className={`p-1.5 rounded-full cursor-pointer ${annSubTool === sub.id ? 'bg-[#C81432] text-white' : 'text-[#C8C3B8]'}`}
                        >
                          <SIcon className="h-4 w-4" />
                        </button>
                      );
                    })}
                  </>
                )}

                {activeTool === 'forms' && (
                  <>
                    <button
                      type="button"
                      title="新增文字欄"
                      onClick={() => setFormCreateKind((k) => (k === 'text' ? null : 'text'))}
                      className={`p-1.5 rounded-full cursor-pointer ${formCreateKind === 'text' ? 'bg-[#C81432] text-white' : 'text-[#C8C3B8]'}`}
                    >
                      <Type className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="新增核取方塊"
                      onClick={() => setFormCreateKind((k) => (k === 'checkbox' ? null : 'checkbox'))}
                      className={`p-1.5 rounded-full cursor-pointer ${formCreateKind === 'checkbox' ? 'bg-[#C81432] text-white' : 'text-[#C8C3B8]'}`}
                    >
                      <CheckSquare className="h-4 w-4" />
                    </button>
                  </>
                )}

                {activeTool === 'sign' && (
                  <button
                    type="button"
                    title="開啟手寫簽名板"
                    onClick={() => setShowSignaturePad(true)}
                    className="p-1.5 rounded-full bg-[#C81432] text-white cursor-pointer"
                  >
                    <PenLine className="h-4 w-4" />
                  </button>
                )}

                {(activeTool === 'edit-content' ||
                  activeTool === 'annotate' ||
                  activeTool === 'forms' ||
                  activeTool === 'sign') && <div className="h-4 w-px bg-[#484A52] mx-0.5" />}

                <button
                  type="button"
                  title="縮小"
                  onClick={() => adjustZoomAnchored((z) => z - 15)}
                  className="p-1.5 rounded-full text-[#C8C3B8] cursor-pointer"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="font-mono text-[10px] px-1 text-[#F3EDE2]">{zoom}%</span>
                <button
                  type="button"
                  title="放大"
                  onClick={() => adjustZoomAnchored((z) => z + 15)}
                  className="p-1.5 rounded-full text-[#C8C3B8] cursor-pointer"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>

                <div className="h-4 w-px bg-[#484A52] mx-0.5" />

                <button
                  type="button"
                  title={showRightPane ? '收合工具抽屜' : '展開工具選項／匯出'}
                  onClick={() => setShowRightPane((v) => !v)}
                  className={`p-1.5 rounded-full cursor-pointer ${showRightPane ? 'bg-white text-[#C81432]' : 'text-[#C8C3B8]'}`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Adobe-style Floating Canvas HUD Pill (Desktop lg+) */}
          {(docPages.length > 0 || orgPages.length > 0 || imgFiles.length > 0) && (
            <div className="hidden lg:block sticky bottom-4 mx-auto z-20 mt-auto pb-2 px-3 pointer-events-none">
              <div className="pointer-events-auto relative flex items-center gap-1 bg-[#2D2E32]/92 backdrop-blur-md border border-[#42434A] rounded-md px-2.5 py-1.5 shadow-[0_8px_28px_rgba(0,0,0,0.5)] text-[#ECE8E0]">
                {/* Select & Hand Pan */}
                <button
                  type="button"
                  title="選取模式"
                  onClick={() => setCanvasToolMode('select')}
                  className={`p-1.5 rounded-xs cursor-pointer transition-colors ${
                    canvasToolMode === 'select'
                      ? 'text-[#38BDF8] bg-white/10'
                      : 'text-[#C8C3B8] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <MousePointer className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="手形平移（拖曳捲動頁面）"
                  onClick={() => setCanvasToolMode('hand')}
                  className={`p-1.5 rounded-xs cursor-pointer transition-colors ${
                    canvasToolMode === 'hand'
                      ? 'text-[#38BDF8] bg-white/10'
                      : 'text-[#C8C3B8] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Hand className="h-4 w-4" />
                </button>

                <div className="h-4 w-px bg-[#484A52] mx-1" />

                {/* Zoom - / + / Dropdown */}
                <button
                  type="button"
                  title="縮小 (Ctrl+- / Ctrl+滾輪)"
                  onClick={() => adjustZoomAnchored((z) => z - 15)}
                  className="p-1.5 rounded-xs text-[#C8C3B8] hover:text-white hover:bg-white/5 cursor-pointer"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="放大 (Ctrl++ / Ctrl+滾輪)"
                  onClick={() => adjustZoomAnchored((z) => z + 15)}
                  className="p-1.5 rounded-xs text-[#C8C3B8] hover:text-white hover:bg-white/5 cursor-pointer"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsZoomMenuOpen((v) => !v)}
                    className="flex items-center gap-1.5 bg-[#1B1C20] border border-[#42434A] rounded-xs px-2 py-1 font-mono text-xs text-[#F3EDE2] hover:border-[#C81432] cursor-pointer"
                  >
                    <span>{zoom}%</span>
                    <ChevronDown className="h-3 w-3 text-[#8E8A82]" />
                  </button>

                  {isZoomMenuOpen && (
                    <div className="absolute bottom-full mb-2 left-0 w-28 bg-[#1B1C20] border border-[#3E4047] rounded-xs shadow-2xl py-1 font-mono text-xs">
                      {[50, 75, 100, 125, 150, 200, 250].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => {
                            adjustZoomAnchored(() => val);
                            setIsZoomMenuOpen(false);
                          }}
                          className={`w-full px-3 py-1.5 text-left hover:bg-[#2A2B31] cursor-pointer ${
                            zoom === val ? 'text-[#C81432]' : 'text-[#ECE8E0]'
                          }`}
                        >
                          {val}%
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="h-4 w-px bg-[#484A52] mx-1 hidden sm:block" />

                {/* Fit Width / Fit Page / Fullscreen */}
                <button
                  type="button"
                  title="適合寬度"
                  onClick={() => {
                    const el = canvasContainerRef.current;
                    const page = docPages[activePageIndex];
                    if (!el || !page) return;
                    const fit = Math.round(((el.clientWidth - 72) / page.width) * 100);
                    adjustZoomAnchored(() => fit);
                  }}
                  className="hidden sm:inline-flex px-2 py-1 rounded-xs text-[11px] text-[#C8C3B8] hover:text-white hover:bg-white/5 cursor-pointer"
                >
                  適寬
                </button>
                <button
                  type="button"
                  title="適合整頁"
                  onClick={() => {
                    const el = canvasContainerRef.current;
                    const page = docPages[activePageIndex];
                    if (!el || !page) return;
                    const fit = Math.round(((el.clientHeight - 72) / page.height) * 100);
                    adjustZoomAnchored(() => fit);
                  }}
                  className="hidden sm:inline-flex px-2 py-1 rounded-xs text-[11px] text-[#C8C3B8] hover:text-white hover:bg-white/5 cursor-pointer"
                >
                  整頁
                </button>
                <button
                  type="button"
                  title="專注閱讀（切換左右面板）"
                  onClick={() => {
                    const bothOpen = showLeftPane || showRightPane;
                    setShowLeftPane(!bothOpen);
                    setShowRightPane(!bothOpen);
                  }}
                  className="hidden lg:inline-flex p-1.5 rounded-xs text-[#C8C3B8] hover:text-white hover:bg-white/5 cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </main>

        {/* RIGHT PANE: Bottom Sheet Drawer on mobile (< lg, preview stays visible above!), Docked Sidebar on desktop (lg+) */}
        {showRightPane && (
          <aside
            className={`fixed inset-x-0 bottom-0 z-40 max-h-[48vh] rounded-t-xl shadow-[0_-8px_32px_rgba(0,0,0,0.22)] border-t border-[#CBD5E1] lg:static lg:z-auto lg:max-h-none lg:rounded-none lg:shadow-none lg:border-t-0 flex ${
              activeTool === 'translate' ? 'lg:w-[430px] xl:w-[470px]' : 'lg:w-80'
            } shrink-0 flex-col bg-white lg:border-l lg:border-[#D1D5DB]`}
          >
            <div className="lg:hidden flex justify-center pt-1.5 pb-0.5">
              <span className="h-1 w-10 rounded-full bg-[#CBD5E1]" />
            </div>
            <div className="relative h-9 shrink-0 px-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#A80F28]">
                {TOOL_RIBBON.find((t) => t.id === activeTool)?.label}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="切換工具"
                  onClick={() => setIsToolPickerOpen((v) => !v)}
                  className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#111827] cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="收合面板"
                  onClick={() => setShowRightPane(false)}
                  className="p-1 rounded-xs text-[#6B7280] hover:bg-[#F1F5F9] hover:text-[#111827] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {isToolPickerOpen && (
                <div className="absolute right-3 top-9 z-30 w-48 bg-[#F9FAFB] border border-[#CBD5E1] shadow-xl rounded-sm py-1 max-h-[70vh] overflow-y-auto">
                  {TOOL_RIBBON.map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setActiveTool(t.id);
                          setIsToolPickerOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left text-xs flex items-center gap-2 cursor-pointer ${
                          activeTool === t.id
                            ? 'bg-[#E5E7EB] text-[#A80F28]'
                            : 'text-[#374151] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 text-[#C81432]" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {globalError && (
                <div className="flex items-start gap-2 border border-rose-500/40 bg-rose-50 p-3 rounded-sm text-xs text-rose-700">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{globalError}</span>
                </div>
              )}

              {/* INSPECTOR 1: COMPRESS */}
              {activeTool === 'compress' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B7280]">
                      壓縮模式
                    </label>
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={() => setCompressMode('smart')}
                        className={`p-3 rounded-sm border text-left cursor-pointer ${
                          compressMode === 'smart'
                            ? 'bg-[#FDF2F4] border-[#C81432] text-[#111827]'
                            : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                        }`}
                      >
                        <div className="text-xs font-semibold">智慧壓縮（保留文字）</div>
                        <div className="text-[11px] opacity-75 mt-0.5">
                          Ghostscript WASM，可選取與搜尋文字
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCompressMode('raster')}
                        className={`p-3 rounded-sm border text-left cursor-pointer ${
                          compressMode === 'raster'
                            ? 'bg-[#FDF2F4] border-[#C81432] text-[#111827]'
                            : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                        }`}
                      >
                        <div className="text-xs font-semibold">極致壓縮（轉圖重壓）</div>
                        <div className="text-[11px] opacity-75 mt-0.5">
                          逐頁轉 JPEG，掃描檔與簡報體積最小
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B7280]">
                      壓縮強度
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['low', 'medium', 'high'] as const).map((qKey) => {
                        const p = QUALITY_PRESETS[qKey];
                        const active = compressQuality === qKey;
                        return (
                          <button
                            key={qKey}
                            type="button"
                            onClick={() => setCompressQuality(qKey)}
                            className={`py-2 px-1.5 rounded-sm border text-center cursor-pointer ${
                              active
                                ? 'bg-[#C81432]/15 border-[#C81432] text-[#A80F28]'
                                : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                            }`}
                          >
                            <div className="text-xs font-semibold">{p.label}</div>
                            <div className="font-mono text-[9px] mt-0.5 opacity-80">
                              {qKey === 'low' ? '72 DPI' : qKey === 'medium' ? '150 DPI' : '300 DPI'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!activeFile || isCompressing}
                    onClick={handleCompress}
                    className="brass-btn w-full rounded-sm py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.12em] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isCompressing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        壓縮中 ({compressProgress}%)
                      </>
                    ) : (
                      '開始壓縮 PDF'
                    )}
                  </button>

                  {isCompressing && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-[#C81432]">{compressStatusText}</div>
                      <div className="h-1.5 bg-[#E5E7EB] overflow-hidden rounded-xs">
                        <div
                          className="h-full bg-[#C81432] transition-all duration-300"
                          style={{ width: `${compressProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {compressedBlob && activeFile && (
                    <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-sm p-3.5 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#6B7280]">壓縮結果</span>
                        {savedPercent > 0 ? (
                          <span className="font-mono text-[#A80F28] font-semibold">
                            減少 {savedPercent}%
                          </span>
                        ) : (
                          <span className="font-mono text-amber-700 text-[11px]">
                            已達極限
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-xs text-[#1F2937]">
                        {formatBytes(activeFile.size)} →{' '}
                        <strong className="text-[#A80F28]">
                          {formatBytes(compressedBlob.size)}
                        </strong>
                      </div>
                      {compressNotice && (
                        <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xs px-2.5 py-1.5 leading-relaxed">
                          {compressNotice}
                        </div>
                      )}
                      {autoSavedPath && (
                        <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xs px-2.5 py-1.5 break-all">
                          已自動儲存至：{autoSavedPath}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => triggerDownload(compressedBlob, compressedFilename)}
                          className="brass-btn flex-1 rounded-sm py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          儲存 PDF
                        </button>
                        {canShareFiles(compressedBlob, compressedFilename) && (
                          <button
                            type="button"
                            onClick={() =>
                              void sharePdfFile(compressedBlob, compressedFilename)
                            }
                            className="rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-2 text-xs text-[#A80F28] cursor-pointer"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* INSPECTOR 2: ORGANIZE & SPLIT */}
              {activeTool === 'organize' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => mergePdfInputRef.current?.click()}
                    className="w-full rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] hover:bg-[#E2E8F0] py-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#C81432]" />
                    加入更多 PDF 合併
                  </button>

                  {activeOrgPage ? (
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-3.5 space-y-3">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#C81432]">
                        <span>第 {activePageIndex + 1} 頁（左側可拖曳排序）</span>
                        <span>ROT: {activeOrgPage.rotation}°</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setOrgPages((prev) =>
                              prev.map((p, idx) =>
                                idx === activePageIndex
                                  ? { ...p, rotation: (p.rotation + 270) % 360 }
                                  : p
                              )
                            )
                          }
                          className="rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-2 text-xs inline-flex items-center justify-center gap-1.5 hover:border-[#C81432] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          左轉 90°
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setOrgPages((prev) =>
                              prev.map((p, idx) =>
                                idx === activePageIndex
                                  ? { ...p, rotation: (p.rotation + 90) % 360 }
                                  : p
                              )
                            )
                          }
                          className="rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-2 text-xs inline-flex items-center justify-center gap-1.5 hover:border-[#C81432] cursor-pointer"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                          右轉 90°
                        </button>
                        <button
                          type="button"
                          disabled={activePageIndex === 0}
                          onClick={() => {
                            if (activePageIndex === 0) return;
                            setOrgPages((prev) => {
                              const copy = [...prev];
                              const [m] = copy.splice(activePageIndex, 1);
                              copy.splice(activePageIndex - 1, 0, m);
                              return copy;
                            });
                            setActivePageIndex((i) => i - 1);
                          }}
                          className="rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-2 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                          上移一頁
                        </button>
                        <button
                          type="button"
                          disabled={activePageIndex >= orgPages.length - 1}
                          onClick={() => {
                            if (activePageIndex >= orgPages.length - 1) return;
                            setOrgPages((prev) => {
                              const copy = [...prev];
                              const [m] = copy.splice(activePageIndex, 1);
                              copy.splice(activePageIndex + 1, 0, m);
                              return copy;
                            });
                            setActivePageIndex((i) => i + 1);
                          }}
                          className="rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-2 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                          下移一頁
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setOrgPages((prev) =>
                            prev.filter((_, idx) => idx !== activePageIndex)
                          );
                          setActivePageIndex((i) => Math.max(0, i - 1));
                        }}
                        className="w-full rounded-sm border border-rose-500/30 bg-rose-50 py-2 text-xs text-rose-700 inline-flex items-center justify-center gap-1.5 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        刪除此頁
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[#6B7280]">請先開啟或加入 PDF 檔案。</p>
                  )}

                  {orgPages.length > 0 && (
                    <div className="space-y-2.5 pt-2 border-t border-[#D1D5DB]">
                      {selectedOrgCount > 0 && selectedOrgCount < orgPages.length && (
                        <button
                          type="button"
                          disabled={isExportingOrg}
                          onClick={() => void handleExportOrganized(true)}
                          className="w-full rounded-sm border border-[#C81432] py-2 text-xs text-[#A80F28] hover:bg-[#C81432]/10 cursor-pointer"
                        >
                          僅擷取已勾選頁面 ({selectedOrgCount})
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isExportingOrg}
                        onClick={() => void handleExportOrganized(false)}
                        className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {isExportingOrg ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        匯出完整 PDF ({orgPages.length} 頁)
                      </button>

                      {/* Split by N pages */}
                      {activeFile && (
                        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-3 space-y-2">
                          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#6B7280]">
                            依頁數自動拆分成多檔 (.zip)
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs">每</span>
                            <input
                              type="number"
                              min={1}
                              max={500}
                              value={splitPagesPerFile}
                              onChange={(e) =>
                                setSplitPagesPerFile(Math.max(1, Number(e.target.value)))
                              }
                              className="w-16 rounded-sm bg-[#F3F4F6] border border-[#CBD5E1] px-2 py-1 text-xs font-mono text-center"
                            />
                            <span className="text-xs">頁拆一份</span>
                            <button
                              type="button"
                              disabled={isExportingOrg}
                              onClick={() => void handleSplitByCount()}
                              className="ml-auto rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1 text-xs text-[#A80F28] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Scissors className="h-3 w-3" />
                              拆分
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* INSPECTOR 3: CROP */}
              {activeTool === 'crop' && (
                <div className="space-y-4">
                  <p className="text-xs text-[#6B7280]">
                    設定上下左右裁切邊距（公釐 mm），中央畫布紅色虛線框為裁切後範圍。
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { label: '上邊距 (mm)', val: cropTop, set: setCropTop },
                        { label: '下邊距 (mm)', val: cropBottom, set: setCropBottom },
                        { label: '左邊距 (mm)', val: cropLeft, set: setCropLeft },
                        { label: '右邊距 (mm)', val: cropRight, set: setCropRight },
                      ] as const
                    ).map((item) => (
                      <div key={item.label} className="space-y-1">
                        <label className="block font-mono text-[10px] text-[#6B7280]">
                          {item.label}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={item.val}
                          onChange={(e) => item.set(Math.max(0, Number(e.target.value)))}
                          className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      disabled={!activeFile || isCropping}
                      onClick={() => void handleCropPdf(false)}
                      className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                    >
                      {isCropping ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Crop className="h-3.5 w-3.5" />
                      )}
                      裁切全部頁面並下載
                    </button>
                    <button
                      type="button"
                      disabled={!activeFile || isCropping}
                      onClick={() => void handleCropPdf(true)}
                      className="w-full rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-2 text-xs text-[#A80F28] disabled:opacity-35 cursor-pointer"
                    >
                      僅裁切目前第 {activePageIndex + 1} 頁
                    </button>
                  </div>
                </div>
              )}

              {/* INSPECTOR 4: WATERMARK, LOGO, HEADER/FOOTER, BG */}
              {activeTool === 'watermark' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#6B7280]">
                      文字浮水印（畫布即時預覽）
                    </label>
                    <input
                      type="text"
                      value={wmText}
                      onChange={(e) => setWmText(e.target.value)}
                      className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-3 py-2 text-xs text-[#1F2937] focus:border-[#C81432] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'diagonal', label: '斜角' },
                        { id: 'center', label: '置中' },
                        { id: 'footer', label: '頁尾' },
                      ] as const
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setWmPosition(pos.id)}
                        className={`py-1.5 rounded-sm border text-xs cursor-pointer ${
                          wmPosition === pos.id
                            ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                            : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#6B7280]">文字色調</span>
                    <div className="flex items-center gap-2">
                      {WATERMARK_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          title={c.label}
                          onClick={() => setWmColor(c.hex)}
                          className={`h-5 w-5 rounded-full border cursor-pointer ${
                            wmColor === c.hex ? 'ring-2 ring-[#C81432]' : 'border-white/25'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 rounded-sm">
                    <div className="flex justify-between font-mono text-[10px] text-[#6B7280]">
                      <span>透明度 {Math.round(wmOpacity * 100)}%</span>
                      <span>字級 {wmFontSize}pt</span>
                    </div>
                    <input
                      type="range"
                      min={0.08}
                      max={0.75}
                      step={0.02}
                      value={wmOpacity}
                      onChange={(e) => setWmOpacity(Number(e.target.value))}
                      className="w-full accent-[#C81432]"
                    />
                    <input
                      type="range"
                      min={16}
                      max={64}
                      step={2}
                      value={wmFontSize}
                      onChange={(e) => setWmFontSize(Number(e.target.value))}
                      className="w-full accent-[#C81432]"
                    />
                  </div>

                  {/* Logo Watermark */}
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-3 rounded-sm space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-[#C81432]">
                        公司 LOGO 圖片浮水印
                      </span>
                      {logoFile && (
                        <button
                          type="button"
                          onClick={() => {
                            if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl);
                            setLogoFile(null);
                            setLogoPreviewUrl(null);
                          }}
                          className="text-[10px] text-rose-600 cursor-pointer"
                        >
                          移除
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="w-full rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-1.5 text-xs cursor-pointer"
                    >
                      {logoFile ? logoFile.name : '上傳 PNG / JPG Logo'}
                    </button>
                    {logoFile && (
                      <div className="space-y-1">
                        <div className="flex justify-between font-mono text-[10px] text-[#6B7280]">
                          <span>大小 {Math.round(logoScale * 100)}%</span>
                          <span>透明 {Math.round(logoOpacity * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={0.6}
                          step={0.02}
                          value={logoScale}
                          onChange={(e) => setLogoScale(Number(e.target.value))}
                          className="w-full accent-[#C81432]"
                        />
                        <input
                          type="range"
                          min={0.05}
                          max={0.8}
                          step={0.05}
                          value={logoOpacity}
                          onChange={(e) => setLogoOpacity(Number(e.target.value))}
                          className="w-full accent-[#C81432]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Header, Footer & Background Tint */}
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={headerText}
                      onChange={(e) => setHeaderText(e.target.value)}
                      placeholder="頁首文字（選填）"
                      className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={footerText}
                      onChange={(e) => setFooterText(e.target.value)}
                      placeholder="頁尾文字（選填）"
                      className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-3 py-1.5 text-xs"
                    />
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono text-[10px] text-[#6B7280]">頁面底色</span>
                      <div className="flex items-center gap-1.5">
                        {BG_TINTS.map((bg) => (
                          <button
                            key={bg.hex}
                            type="button"
                            title={bg.label}
                            onClick={() => setBgColorHex(bg.hex)}
                            className={`px-2 py-0.5 rounded-xs border text-[10px] cursor-pointer ${
                              bgColorHex === bg.hex
                                ? 'border-[#C81432] text-[#A80F28]'
                                : 'border-[#CBD5E1] text-[#6B7280]'
                            }`}
                          >
                            {bg.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Page Numbers */}
                  <div className="grid grid-cols-2 gap-1.5">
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
                        className={`py-1.5 rounded-sm border text-xs cursor-pointer ${
                          pageNumberPos === item.id
                            ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                            : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={!activeFile || isStamping}
                    onClick={handleApplyWatermark}
                    className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                  >
                    {isStamping ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    套用並匯出 PDF
                  </button>
                </div>
              )}

              {/* INSPECTOR 5: BATES NUMBERING */}
              {activeTool === 'bates' && (
                <div className="space-y-4">
                  <p className="text-xs text-[#6B7280]">
                    工程標案、合約與法律文件專用：自動為單份或跨多份 PDF 編上連續專屬識別碼。
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] text-[#6B7280]">
                        前綴 (Prefix)
                      </label>
                      <input
                        type="text"
                        value={batesPrefix}
                        onChange={(e) => setBatesPrefix(e.target.value)}
                        className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] text-[#6B7280]">
                        後綴 (Suffix)
                      </label>
                      <input
                        type="text"
                        value={batesSuffix}
                        onChange={(e) => setBatesSuffix(e.target.value)}
                        className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] text-[#6B7280]">
                        起始號碼
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={batesStart}
                        onChange={(e) => setBatesStart(Math.max(0, Number(e.target.value)))}
                        className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] text-[#6B7280]">
                        補零位數
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={batesDigits}
                        onChange={(e) =>
                          setBatesDigits(Math.min(8, Math.max(1, Number(e.target.value))))
                        }
                        className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'top-right', label: '頁首右上' },
                        { id: 'bottom-right', label: '頁尾右下' },
                        { id: 'bottom-left', label: '頁尾左下' },
                        { id: 'bottom-center', label: '頁尾置中' },
                      ] as const
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setBatesPos(pos.id)}
                        className={`py-1.5 rounded-sm border text-xs cursor-pointer ${
                          batesPos === pos.id
                            ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                            : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#6B7280]">編號色調</span>
                    <div className="flex gap-2">
                      {WATERMARK_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => setBatesColor(c.hex)}
                          className={`h-5 w-5 rounded-full border cursor-pointer ${
                            batesColor === c.hex ? 'ring-2 ring-[#C81432]' : 'border-white/25'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-3 rounded-sm space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#6B7280]">批次跨檔案（選填）</span>
                      {batesFiles.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setBatesFiles([])}
                          className="text-[11px] text-rose-600 cursor-pointer"
                        >
                          清除
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => batesInputRef.current?.click()}
                      className="w-full rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-1.5 text-xs cursor-pointer"
                    >
                      {batesFiles.length > 0
                        ? `已加入 ${batesFiles.length} 份 PDF 連續編號`
                        : '+ 加入多份 PDF 連續編號'}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={(!activeFile && batesFiles.length === 0) || isApplyingBates}
                    onClick={() => void handleApplyBates()}
                    className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                  >
                    {isApplyingBates ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    套用貝氏編號並匯出
                  </button>
                </div>
              )}

              {/* INSPECTOR 6: ANNOTATE */}
              {activeTool === 'annotate' && (() => {
                const selectedAnn =
                  annotations.find((a) => a.id === selectedAnnotationId) ?? null;
                const activeLayerObj =
                  annLayers.find((l) => l.id === activeLayerId) ?? annLayers[0];
                const effectiveKind: AnnotationKind = selectedAnn
                  ? selectedAnn.kind
                  : annSubTool === 'select'
                    ? annKind
                    : annSubTool;
                const currentColor = selectedAnn ? selectedAnn.color : annColor;
                const currentFontSize = selectedAnn?.fontSize ?? annTextDefaults.fontSize;
                const currentBold = selectedAnn?.bold ?? annTextDefaults.bold;
                const currentBgColor = selectedAnn?.bgColor ?? annTextDefaults.bgColor;
                const currentBorderStyle =
                  selectedAnn?.borderStyle ?? annTextDefaults.borderStyle;
                const currentTextAlign =
                  selectedAnn?.textAlign ?? annTextDefaults.textAlign;
                const currentHighlightOpacity =
                  selectedAnn?.opacity ?? annHighlightOpacity;
                const currentStrokeWidth =
                  selectedAnn?.strokeWidth ?? annStrokeWidth;

                const updateSelectedOrDefaultColor = (hex: string) => {
                  setAnnColor(hex);
                  if (selectedAnn) {
                    handleUpdateAnnotation(selectedAnn.id, { color: hex });
                  }
                };

                return (
                  <div className="space-y-3.5">
                    {/* Active Layer Quick Bar */}
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="font-mono text-[#6B7280]">目前繪製圖層</span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowLeftPane(true);
                            setLeftSidebarTab('layers');
                            setMobilePane('pages');
                          }}
                          className="text-[#A80F28] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Layers className="h-3 w-3" />
                          管理圖層 ({annLayers.length})
                        </button>
                      </div>
                      <select
                        value={activeLayerId}
                        onChange={(e) => setActiveLayerId(e.target.value)}
                        className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2 py-1 text-xs text-[#111827]"
                      >
                        {annLayers.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                            {l.locked ? ' [已鎖定]' : ''}
                            {!l.visible ? ' [已隱藏]' : ''}
                          </option>
                        ))}
                      </select>
                      {activeLayerObj?.locked && (
                        <p className="text-[10.5px] text-amber-700">
                          此圖層已鎖定，請先於「管理圖層」解鎖後再新增或編輯。
                        </p>
                      )}
                    </div>

                    {/* Tool Picker including Select/Edit */}
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'select', label: '選取 / 編輯移動' },
                          { id: 'highlight', label: '螢光筆' },
                          { id: 'pen', label: '自由畫筆' },
                          { id: 'text', label: '文字方塊' },
                          { id: 'note', label: '便利貼註解' },
                          { id: 'arrow', label: '箭頭 Arrow' },
                          { id: 'cloud', label: '雲朵框 Cloud' },
                          { id: 'link', label: '超連結 Link' },
                          { id: 'stamp', label: '工程圖章' },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setAnnSubTool(item.id);
                            if (item.id !== 'select') {
                              setAnnKind(item.id);
                            }
                          }}
                          className={`py-1.5 px-2 rounded-sm border text-xs cursor-pointer ${
                            annSubTool === item.id
                              ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28] font-semibold'
                              : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    {/* Selected Object Info Banner */}
                    {selectedAnn && (
                      <div className="bg-blue-50 border border-blue-200 rounded-sm p-2.5 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-blue-900">
                            已選取：{
                              selectedAnn.kind === 'highlight'
                                ? '螢光筆'
                                : selectedAnn.kind === 'text'
                                  ? '文字方塊'
                                  : selectedAnn.kind === 'arrow'
                                    ? '箭頭'
                                    : selectedAnn.kind === 'cloud'
                                      ? '雲朵框'
                                      : selectedAnn.kind === 'pen'
                                        ? '自由畫筆'
                                        : selectedAnn.kind === 'note'
                                          ? '便利貼註解'
                                          : selectedAnn.kind === 'link'
                                            ? '超連結'
                                            : '工程圖章'
                            } (P.{selectedAnn.pageIndex + 1})
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const cloneId = crypto.randomUUID();
                                setAnnotations((prev) => [
                                  ...prev,
                                  {
                                    ...selectedAnn,
                                    id: cloneId,
                                    x: Math.min(0.92, selectedAnn.x + 0.025),
                                    y: Math.min(0.92, selectedAnn.y + 0.025),
                                    x2:
                                      selectedAnn.x2 !== undefined
                                        ? Math.min(0.95, selectedAnn.x2 + 0.025)
                                        : undefined,
                                    y2:
                                      selectedAnn.y2 !== undefined
                                        ? Math.min(0.95, selectedAnn.y2 + 0.025)
                                        : undefined,
                                  },
                                ]);
                                setSelectedAnnotationId(cloneId);
                              }}
                              className="px-1.5 py-0.5 rounded-xs bg-white border border-blue-300 text-[10.5px] text-blue-800 cursor-pointer"
                            >
                              複製
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAnnotation(selectedAnn.id)}
                              className="px-1.5 py-0.5 rounded-xs bg-white border border-rose-300 text-[10.5px] text-rose-700 cursor-pointer"
                            >
                              刪除
                            </button>
                          </div>
                        </div>
                        <p className="text-[10.5px] text-blue-700 leading-snug">
                          可直接拖曳畫布上的物件移動位置，或拖拉藍色／圓形控制點調整長短大小（按 Delete 刪除）。
                        </p>
                      </div>
                    )}

                    {/* Detailed Text Box Controls */}
                    {effectiveKind === 'text' && (
                      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-2.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] text-[#6B7280]">
                            文字內容（支援多行・雙擊畫布可直接編輯）
                          </span>
                        </div>
                        <textarea
                          rows={3}
                          value={selectedAnn ? selectedAnn.text ?? '' : annText}
                          onChange={(e) => {
                            if (selectedAnn) {
                              handleUpdateAnnotation(selectedAnn.id, { text: e.target.value });
                            } else {
                              setAnnText(e.target.value);
                            }
                          }}
                          placeholder="輸入多行標註說明..."
                          className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2.5 py-1.5 text-xs resize-y"
                        />

                        <div className="space-y-1">
                          <div className="flex justify-between font-mono text-[10px] text-[#6B7280]">
                            <span>字體大小</span>
                            <span className="text-[#A80F28]">{currentFontSize} pt</span>
                          </div>
                          <input
                            type="range"
                            min={9}
                            max={32}
                            step={1}
                            value={currentFontSize}
                            onChange={(e) => {
                              const size = Number(e.target.value);
                              setAnnTextDefaults((prev) => ({ ...prev, fontSize: size }));
                              if (selectedAnn) {
                                handleUpdateAnnotation(selectedAnn.id, { fontSize: size });
                              }
                            }}
                            className="w-full accent-[#C81432]"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const nextBold = !currentBold;
                              setAnnTextDefaults((prev) => ({ ...prev, bold: nextBold }));
                              if (selectedAnn) {
                                handleUpdateAnnotation(selectedAnn.id, { bold: nextBold });
                              }
                            }}
                            className={`px-2.5 py-1 rounded-xs border text-xs font-bold cursor-pointer ${
                              currentBold
                                ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                                : 'bg-white border-[#CBD5E1] text-[#6B7280]'
                            }`}
                          >
                            B 粗體
                          </button>

                          <div className="inline-flex rounded-xs border border-[#CBD5E1] bg-white overflow-hidden">
                            {(
                              [
                                { id: 'left', label: '靠左' },
                                { id: 'center', label: '置中' },
                                { id: 'right', label: '靠右' },
                              ] as const
                            ).map((al) => (
                              <button
                                key={al.id}
                                type="button"
                                onClick={() => {
                                  setAnnTextDefaults((prev) => ({
                                    ...prev,
                                    textAlign: al.id,
                                  }));
                                  if (selectedAnn) {
                                    handleUpdateAnnotation(selectedAnn.id, {
                                      textAlign: al.id,
                                    });
                                  }
                                }}
                                className={`px-2 py-1 text-[10.5px] cursor-pointer ${
                                  currentTextAlign === al.id
                                    ? 'bg-[#FDF2F4] text-[#A80F28] font-semibold'
                                    : 'text-[#6B7280]'
                                }`}
                              >
                                {al.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <span className="block font-mono text-[10px] text-[#6B7280]">
                              背景底色
                            </span>
                            <div className="flex items-center gap-1.5">
                              {[
                                { hex: '#FFFFFF', title: '純白' },
                                { hex: '#FEF9C3', title: '便條黃' },
                                { hex: '#EFF6FF', title: '工程藍' },
                                { hex: '#FEE2E2', title: '淡警示紅' },
                                { hex: 'transparent', title: '透明無底' },
                              ].map((bg) => (
                                <button
                                  key={bg.hex}
                                  type="button"
                                  title={bg.title}
                                  onClick={() => {
                                    setAnnTextDefaults((prev) => ({
                                      ...prev,
                                      bgColor: bg.hex,
                                    }));
                                    if (selectedAnn) {
                                      handleUpdateAnnotation(selectedAnn.id, {
                                        bgColor: bg.hex,
                                      });
                                    }
                                  }}
                                  className={`h-5 w-5 rounded-xs border cursor-pointer ${
                                    currentBgColor === bg.hex
                                      ? 'ring-2 ring-[#C81432] border-[#C81432]'
                                      : 'border-[#CBD5E1]'
                                  }`}
                                  style={{
                                    backgroundColor:
                                      bg.hex === 'transparent' ? '#F3F4F6' : bg.hex,
                                    backgroundImage:
                                      bg.hex === 'transparent'
                                        ? 'linear-gradient(45deg, #cbd5e1 25%, transparent 25%, transparent 75%, #cbd5e1 75%)'
                                        : undefined,
                                    backgroundSize: '8px 8px',
                                  }}
                                />
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <span className="block font-mono text-[10px] text-[#6B7280]">
                              框線樣式
                            </span>
                            <select
                              value={currentBorderStyle}
                              onChange={(e) => {
                                const bs = e.target.value as 'solid' | 'dashed' | 'none';
                                setAnnTextDefaults((prev) => ({
                                  ...prev,
                                  borderStyle: bs,
                                }));
                                if (selectedAnn) {
                                  handleUpdateAnnotation(selectedAnn.id, {
                                    borderStyle: bs,
                                  });
                                }
                              }}
                              className="w-full rounded-xs bg-white border border-[#CBD5E1] px-2 py-1 text-[11px]"
                            >
                              <option value="solid">實線外框</option>
                              <option value="dashed">虛線外框</option>
                              <option value="none">無外框</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Highlighter Opacity & Tip */}
                    {effectiveKind === 'highlight' && (
                      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-2.5 space-y-2">
                        <div className="flex justify-between font-mono text-[10px] text-[#6B7280]">
                          <span>螢光筆不透明度</span>
                          <span className="text-[#A80F28]">
                            {Math.round(currentHighlightOpacity * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.15}
                          max={0.75}
                          step={0.05}
                          value={currentHighlightOpacity}
                          onChange={(e) => {
                            const op = Number(e.target.value);
                            setAnnHighlightOpacity(op);
                            if (selectedAnn) {
                              handleUpdateAnnotation(selectedAnn.id, { opacity: op });
                            }
                          }}
                          className="w-full accent-[#C81432]"
                        />
                        <p className="text-[10.5px] text-[#6B7280]">
                          拖曳畫布上螢光筆的左右或上下控制點，即可自由調整長短與寬窄。
                        </p>
                      </div>
                    )}

                    {/* Arrow, Cloud & Pen Stroke Width */}
                    {(effectiveKind === 'arrow' || effectiveKind === 'cloud' || effectiveKind === 'pen') && (
                      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-2.5 space-y-1.5">
                        <div className="flex justify-between font-mono text-[10px] text-[#6B7280]">
                          <span>線條粗細</span>
                          <span className="text-[#A80F28]">{currentStrokeWidth} px</span>
                        </div>
                        <input
                          type="range"
                          min={1.5}
                          max={7}
                          step={0.5}
                          value={currentStrokeWidth}
                          onChange={(e) => {
                            const sw = Number(e.target.value);
                            setAnnStrokeWidth(sw);
                            if (selectedAnn) {
                              handleUpdateAnnotation(selectedAnn.id, { strokeWidth: sw });
                            }
                          }}
                          className="w-full accent-[#C81432]"
                        />
                      </div>
                    )}

                    {/* Sticky Note Thread & Status Controls */}
                    {effectiveKind === 'note' && (
                      <div className="bg-[#FFFBEB] border border-amber-300 rounded-sm p-2.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] text-amber-800">
                            便利貼註解內容
                          </span>
                          {selectedAnn && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateAnnotation(selectedAnn.id, {
                                  status:
                                    selectedAnn.status === 'resolved' ? 'open' : 'resolved',
                                })
                              }
                              className={`px-2 py-0.5 rounded-xs text-[10px] font-semibold cursor-pointer ${
                                selectedAnn.status === 'resolved'
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-amber-200 text-amber-900'
                              }`}
                            >
                              {selectedAnn.status === 'resolved' ? '已解決 ✓' : '標記已解決'}
                            </button>
                          )}
                        </div>
                        <textarea
                          rows={2}
                          value={selectedAnn ? selectedAnn.text ?? '' : annText}
                          onChange={(e) => {
                            if (selectedAnn) {
                              handleUpdateAnnotation(selectedAnn.id, { text: e.target.value });
                            } else {
                              setAnnText(e.target.value);
                            }
                          }}
                          placeholder="輸入便利貼內容..."
                          className="w-full rounded-xs bg-white border border-amber-300 px-2 py-1.5 text-xs"
                        />

                        {selectedAnn && selectedAnn.kind === 'note' && (
                          <div className="space-y-1.5 pt-1 border-t border-amber-200">
                            <div className="font-mono text-[10px] text-amber-800">
                              回覆紀錄 ({selectedAnn.replies?.length ?? 0})
                            </div>
                            {(selectedAnn.replies ?? []).map((rep) => (
                              <div
                                key={rep.id}
                                className="bg-white/90 border border-amber-200 rounded-xs px-2 py-1 text-[11px]"
                              >
                                <div className="flex justify-between text-[9.5px] text-[#6B7280]">
                                  <span>{rep.author}</span>
                                  <span>{rep.createdAt}</span>
                                </div>
                                <div className="text-[#111827] mt-0.5">{rep.text}</div>
                              </div>
                            ))}
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={noteReplyDraft}
                                onChange={(e) => setNoteReplyDraft(e.target.value)}
                                placeholder="新增回覆..."
                                className="flex-1 rounded-xs bg-white border border-amber-300 px-2 py-1 text-xs"
                              />
                              <button
                                type="button"
                                disabled={!noteReplyDraft.trim()}
                                onClick={() => {
                                  if (!noteReplyDraft.trim()) return;
                                  const nextReplies = [
                                    ...(selectedAnn.replies ?? []),
                                    {
                                      id: crypto.randomUUID(),
                                      author: '我',
                                      text: noteReplyDraft.trim(),
                                      createdAt: new Date().toLocaleTimeString('zh-TW', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      }),
                                    },
                                  ];
                                  handleUpdateAnnotation(selectedAnn.id, {
                                    replies: nextReplies,
                                  });
                                  setNoteReplyDraft('');
                                }}
                                className="px-2 py-1 rounded-xs bg-amber-500 text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
                              >
                                送出
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Hyperlink Target Controls */}
                    {effectiveKind === 'link' && (
                      <div className="bg-blue-50 border border-blue-200 rounded-sm p-2.5 space-y-2">
                        <div className="font-mono text-[10px] text-blue-800">
                          超連結目標（外部網址或頁碼跳轉）
                        </div>
                        {selectedAnn && selectedAnn.kind === 'link' ? (
                          <>
                            <input
                              type="url"
                              value={selectedAnn.linkUrl ?? ''}
                              onChange={(e) =>
                                handleUpdateAnnotation(selectedAnn.id, {
                                  linkUrl: e.target.value,
                                  targetPage: undefined,
                                })
                              }
                              placeholder="https://example.com"
                              className="w-full rounded-xs bg-white border border-blue-300 px-2 py-1 text-xs"
                            />
                            <div className="flex items-center gap-2 text-xs">
                              <span className="text-blue-900 shrink-0">或跳至第</span>
                              <input
                                type="number"
                                min={1}
                                max={Math.max(1, docPages.length)}
                                value={selectedAnn.targetPage ?? ''}
                                onChange={(e) => {
                                  const v = Number.parseInt(e.target.value, 10);
                                  handleUpdateAnnotation(selectedAnn.id, {
                                    targetPage: Number.isNaN(v) ? undefined : v,
                                  });
                                }}
                                placeholder="頁碼"
                                className="w-20 rounded-xs bg-white border border-blue-300 px-2 py-1 text-xs"
                              />
                              <span className="text-blue-900">頁</span>
                            </div>
                          </>
                        ) : (
                          <p className="text-[11px] text-blue-700">
                            在左側頁面拖曳框選文字或區域即可建立超連結，並於此設定網址或跳轉頁碼。
                          </p>
                        )}
                      </div>
                    )}

                    {effectiveKind === 'stamp' && (
                      <select
                        value={selectedAnn ? selectedAnn.text ?? annStamp : annStamp}
                        onChange={(e) => {
                          setAnnStamp(e.target.value);
                          if (selectedAnn) {
                            handleUpdateAnnotation(selectedAnn.id, { text: e.target.value });
                          }
                        }}
                        className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-3 py-2 text-xs"
                      >
                        {STAMP_LABELS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-[#6B7280]">標註顏色</span>
                      <div className="flex gap-1.5">
                        {[
                          '#DC2626',
                          '#D97706',
                          '#2563EB',
                          '#16A34A',
                          '#FACC15',
                          '#4ADE80',
                          '#38BDF8',
                          '#F472B6',
                        ].map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => updateSelectedOrDefaultColor(hex)}
                            className={`h-5 w-5 rounded-full border cursor-pointer ${
                              currentColor === hex
                                ? 'ring-2 ring-[#C81432] border-white'
                                : 'border-black/15'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={annotations.length === 0}
                        onClick={() => {
                          const last = annotations[annotations.length - 1];
                          setAnnotations((prev) => prev.slice(0, -1));
                          if (last && selectedAnnotationId === last.id) {
                            setSelectedAnnotationId(null);
                          }
                        }}
                        className="flex-1 rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-1.5 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-30 cursor-pointer"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                        復原
                      </button>
                      <button
                        type="button"
                        disabled={annotations.length === 0}
                        onClick={() => {
                          setAnnotations([]);
                          setSelectedAnnotationId(null);
                        }}
                        className="flex-1 rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-1.5 text-xs text-rose-600 disabled:opacity-30 cursor-pointer"
                      >
                        清空 ({annotations.length})
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={!activeFile || annotations.length === 0 || isExportingAnn}
                      onClick={() => void handleExportAnnotations()}
                      className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                    >
                      {isExportingAnn ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      燒錄顯示圖層標註並匯出 PDF
                    </button>
                  </div>
                );
              })()}

              {/* INSPECTOR 7: MEASURE */}
              {activeTool === 'measure' && (
                <div className="space-y-4">
                  <p className="text-xs text-[#6B7280]">
                    設定圖面比例尺後，直接在畫布上點擊量測距離、周長或面積。
                  </p>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'distance', label: '距離' },
                        { id: 'perimeter', label: '折線周長' },
                        { id: 'area', label: '面積' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMeasureKind(m.id);
                          setDraftMeasurePoints([]);
                        }}
                        className={`py-2 rounded-sm border text-xs cursor-pointer ${
                          measureKind === m.id
                            ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                            : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] text-[#6B7280]">
                        圖面比例 (1 : N)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={measureScaleRatio}
                        onChange={(e) =>
                          setMeasureScaleRatio(Math.max(1, Number(e.target.value)))
                        }
                        className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] text-[#6B7280]">
                        顯示單位
                      </label>
                      <select
                        value={measureUnit}
                        onChange={(e) => setMeasureUnit(e.target.value as MeasureUnit)}
                        className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-xs"
                      >
                        <option value="mm">mm</option>
                        <option value="cm">cm</option>
                        <option value="m">m</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex gap-1.5">
                    {[1, 50, 100, 200].map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setMeasureScaleRatio(ratio)}
                        className={`flex-1 py-1 rounded-xs border font-mono text-[10px] cursor-pointer ${
                          measureScaleRatio === ratio
                            ? 'border-[#C81432] text-[#A80F28]'
                            : 'border-[#CBD5E1] text-[#6B7280]'
                        }`}
                      >
                        1:{ratio}
                      </button>
                    ))}
                  </div>

                  {draftMeasurePoints.length >= 2 && (
                    <button
                      type="button"
                      onClick={handleFinishDraftMeasure}
                      className="brass-btn w-full rounded-sm py-2 text-xs font-semibold cursor-pointer"
                    >
                      完成此段量測 ({draftMeasurePoints.length} 點)
                    </button>
                  )}

                  {measurements.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#6B7280]">
                        <span>量測紀錄 ({measurements.length})</span>
                        <button
                          type="button"
                          onClick={() => setMeasurements([])}
                          className="text-rose-600 cursor-pointer"
                        >
                          清除
                        </button>
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {measurements.map((m, idx) => {
                          const p = docPages[m.pageIndex];
                          const val = p
                            ? computeMeasurementValue(
                                m.points,
                                m.kind,
                                p.width,
                                p.height,
                                measureScaleRatio,
                                measureUnit
                              ).formatted
                            : '-';
                          return (
                            <div
                              key={m.id}
                              className="flex items-center justify-between bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1.5 rounded-sm font-mono text-xs"
                            >
                              <span>
                                #{idx + 1} P.{m.pageIndex + 1}
                              </span>
                              <span className="text-[#A80F28] font-semibold">{val}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* INSPECTOR 8: COMPARE */}
              {activeTool === 'compare' && (
                <div className="space-y-4">
                  <p className="text-xs text-[#6B7280]">
                    以目前開啟的 PDF 作為「V1 原版」，選擇第二份「V2 修訂版」進行像素差異高亮比對（紅色為新增/修改，青色為移除）。
                  </p>

                  <button
                    type="button"
                    disabled={!activeFile || isComparing}
                    onClick={() => compareInputRef.current?.click()}
                    className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                  >
                    <FileDiff className="h-3.5 w-3.5" />
                    {compareFileB ? '更換 V2 修訂版 PDF' : '選擇 V2 修訂版開始比對'}
                  </button>

                  {compareResults.length > 0 && (
                    <div className="space-y-2">
                      <label className="block font-mono text-[10px] text-[#6B7280]">
                        檢視模式
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCompareViewMode('diff')}
                          className={`py-2 rounded-sm border text-xs cursor-pointer ${
                            compareViewMode === 'diff'
                              ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                              : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                          }`}
                        >
                          差異高亮疊圖
                        </button>
                        <button
                          type="button"
                          onClick={() => setCompareViewMode('side-by-side')}
                          className={`py-2 rounded-sm border text-xs cursor-pointer ${
                            compareViewMode === 'side-by-side'
                              ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                              : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                          }`}
                        >
                          左右並排對照
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* INSPECTOR 9: IMAGE -> PDF */}
              {activeTool === 'img-to-pdf' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => addImagesInputRef.current?.click()}
                    className="w-full rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] hover:bg-[#E2E8F0] py-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#C81432]" />
                    加入 JPG / PNG 圖片
                  </button>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setImgMarginMode('editorial')}
                      className={`py-2 rounded-sm border text-xs cursor-pointer ${
                        imgMarginMode === 'editorial'
                          ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                          : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                      }`}
                    >
                      A4 留白
                    </button>
                    <button
                      type="button"
                      onClick={() => setImgMarginMode('none')}
                      className={`py-2 rounded-sm border text-xs cursor-pointer ${
                        imgMarginMode === 'none'
                          ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                          : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                      }`}
                    >
                      原圖滿版
                    </button>
                  </div>

                  {imgFiles.length > 0 && (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {imgFiles.map((item, idx) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1.5 rounded-sm text-xs"
                        >
                          <span className="truncate">
                            {idx + 1}. {item.file.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              URL.revokeObjectURL(item.previewUrl);
                              setImgFiles((prev) =>
                                prev.filter((p) => p.id !== item.id)
                              );
                            }}
                            className="text-[#6B7280] hover:text-rose-600 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={imgFiles.length === 0 || isBuildingImgPdf}
                    onClick={handleBuildImagesPdf}
                    className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                  >
                    {isBuildingImgPdf ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    合成並下載 PDF ({imgFiles.length})
                  </button>
                </div>
              )}

              {/* INSPECTOR 10: PDF -> IMAGE */}
              {activeTool === 'pdf-to-img' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setExportImgFormat('jpeg')}
                      className={`py-2 rounded-sm border font-mono text-xs cursor-pointer ${
                        exportImgFormat === 'jpeg'
                          ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                          : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                      }`}
                    >
                      JPEG
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportImgFormat('png')}
                      className={`py-2 rounded-sm border font-mono text-xs cursor-pointer ${
                        exportImgFormat === 'png'
                          ? 'bg-[#FDF2F4] border-[#C81432] text-[#A80F28]'
                          : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#6B7280]'
                      }`}
                    >
                      PNG
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!activeFile || isRenderingImages}
                    onClick={handleExportPdfImages}
                    className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                  >
                    {isRenderingImages ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {renderImgProgress || '轉換中...'}
                      </>
                    ) : (
                      '產生各頁圖片'
                    )}
                  </button>

                  {renderedImages.length > 0 && (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {renderedImages.map((img) => (
                        <div
                          key={img.pageNumber}
                          className="flex items-center justify-between gap-2 bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 rounded-sm text-xs"
                        >
                          <span className="truncate font-mono text-[11px]">
                            第 {img.pageNumber} 頁 ({exportImgFormat.toUpperCase()})
                          </span>
                          <button
                            type="button"
                            onClick={() => triggerDownload(img.blob, img.filename)}
                            className="text-[#A80F28] hover:underline font-mono text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Download className="h-3 w-3" />
                            下載
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* INSPECTOR 11: SIGN */}
              {activeTool === 'sign' && (
                <div className="space-y-4">
                  <p className="text-xs text-[#6B7280]">
                    建立手寫簽名或上傳簽名圖檔，然後直接點擊左側文件畫布放置。
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSignaturePad(true)}
                      className="brass-btn rounded-sm py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <PenLine className="h-3.5 w-3.5" />
                      手寫簽名
                    </button>
                    <button
                      type="button"
                      onClick={() => sigUploadInputRef.current?.click()}
                      className="rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-2 text-xs text-[#1F2937] cursor-pointer"
                    >
                      上傳簽名圖
                    </button>
                  </div>

                  {activeSignatureDataUrl && (
                    <div className="bg-[#FAF6EE] border border-[#CBD5E1] rounded-sm p-3 flex items-center justify-center">
                      <img
                        src={activeSignatureDataUrl}
                        alt="Active signature"
                        className="max-h-16 object-contain"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <div className="flex justify-between font-mono text-[10px] text-[#6B7280]">
                      <span>簽名寬度比例</span>
                      <span className="text-[#A80F28]">
                        {Math.round(signatureWidthRatio * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.45}
                      step={0.02}
                      value={signatureWidthRatio}
                      onChange={(e) => setSignatureWidthRatio(Number(e.target.value))}
                      className="w-full accent-[#C81432]"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={placedSignatures.length === 0}
                      onClick={() => setPlacedSignatures((prev) => prev.slice(0, -1))}
                      className="flex-1 rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-1.5 text-xs disabled:opacity-30 cursor-pointer"
                    >
                      復原 ({placedSignatures.length})
                    </button>
                    <button
                      type="button"
                      disabled={placedSignatures.length === 0}
                      onClick={() => setPlacedSignatures([])}
                      className="flex-1 rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-1.5 text-xs text-rose-600 disabled:opacity-30 cursor-pointer"
                    >
                      清空
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={
                      !activeFile || placedSignatures.length === 0 || isExportingSign
                    }
                    onClick={() => void handleExportSigned()}
                    className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                  >
                    {isExportingSign ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    燒錄簽名並匯出 PDF
                  </button>
                </div>
              )}

              {/* INSPECTOR 12: REDACT */}
              {activeTool === 'redact' && (
                <div className="space-y-4">
                  <p className="text-xs text-[#6B7280]">
                    在中央畫布拖曳框選機密個資或金額區域，匯出時將徹底銷毀底下可選取文字。
                  </p>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={redactions.length === 0}
                      onClick={() => setRedactions((prev) => prev.slice(0, -1))}
                      className="flex-1 rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-1.5 text-xs disabled:opacity-30 cursor-pointer"
                    >
                      復原 ({redactions.length})
                    </button>
                    <button
                      type="button"
                      disabled={redactions.length === 0}
                      onClick={() => setRedactions([])}
                      className="flex-1 rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-1.5 text-xs text-rose-600 disabled:opacity-30 cursor-pointer"
                    >
                      清空
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!activeFile || redactions.length === 0 || isExportingRedact}
                    onClick={() => void handleExportRedacted()}
                    className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                  >
                    {isExportingRedact ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                    徹底塗黑並匯出 PDF
                  </button>
                </div>
              )}

              {/* INSPECTOR 13: PROTECT / UNLOCK */}
              {activeTool === 'protect' && (
                <div className="space-y-5">
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-3.5 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A80F28]">
                      <Lock className="h-3.5 w-3.5" />
                      設定開啟密碼（128-bit 加密）
                    </div>
                    <input
                      type="password"
                      value={protectPassword}
                      onChange={(e) => setProtectPassword(e.target.value)}
                      placeholder="輸入要設定的開啟密碼..."
                      className="w-full rounded-sm bg-[#F3F4F6] border border-[#CBD5E1] px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!activeFile || !protectPassword.trim() || isProtecting}
                      onClick={() => void handleProtectPdf()}
                      className="brass-btn w-full rounded-sm py-2 text-xs font-semibold disabled:opacity-35 cursor-pointer"
                    >
                      {isProtecting ? '處理中...' : '加密並下載 PDF'}
                    </button>
                  </div>

                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-3.5 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
                      <Unlock className="h-3.5 w-3.5 text-[#C81432]" />
                      移除密碼保護
                    </div>
                    <input
                      type="password"
                      value={unlockPassword}
                      onChange={(e) => setUnlockPassword(e.target.value)}
                      placeholder="輸入原 PDF 開啟密碼（若有）..."
                      className="w-full rounded-sm bg-[#F3F4F6] border border-[#CBD5E1] px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!activeFile || isProtecting}
                      onClick={() => void handleUnlockPdf()}
                      className="w-full rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-2 text-xs text-[#1F2937] disabled:opacity-35 cursor-pointer"
                    >
                      解除密碼並另存新檔
                    </button>
                  </div>
                </div>
              )}

              {/* INSPECTOR 14: OCR & WORD EXPORT */}
              {activeTool === 'ocr-export' && (
                <div className="space-y-4">
                  <p className="text-xs text-[#6B7280]">
                    針對掃描檔執行本機 OCR 文字辨識，或將 PDF 內文匯出為可編輯 Word (.docx) 與純文字 (.txt)。
                  </p>

                  <div className="space-y-1.5">
                    <label className="block font-mono text-[10px] text-[#6B7280]">
                      OCR 辨識語言
                    </label>
                    <select
                      value={ocrLang}
                      onChange={(e) => setOcrLang(e.target.value as OcrLanguage)}
                      className="w-full rounded-sm bg-[#F8FAFC] border border-[#CBD5E1] px-3 py-2 text-xs"
                    >
                      <option value="chi_tra+eng">繁體中文 + 英文</option>
                      <option value="chi_tra">繁體中文</option>
                      <option value="eng">英文 (English)</option>
                      <option value="jpn">日文 (日本語)</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={!activeFile || isRunningOcr}
                    onClick={() => void handleRunOcr()}
                    className="brass-btn w-full rounded-sm py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                  >
                    {isRunningOcr ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {ocrProgressPct}%
                      </>
                    ) : (
                      <>
                        <ScanText className="h-3.5 w-3.5" />
                        開始本地 OCR 辨識
                      </>
                    )}
                  </button>

                  {isRunningOcr && (
                    <div className="space-y-1">
                      <div className="text-[11px] text-[#C81432]">{ocrStatusText}</div>
                      <div className="h-1.5 bg-[#E5E7EB] overflow-hidden rounded-xs">
                        <div
                          className="h-full bg-[#C81432] transition-all duration-300"
                          style={{ width: `${ocrProgressPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {ocrResults.length > 0 && (
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-2.5 max-h-44 overflow-y-auto text-[11px] text-[#374151] space-y-2 select-text">
                      {ocrResults.map((r) => (
                        <div key={r.pageNumber}>
                          <div className="font-mono text-[10px] text-[#C81432]">
                            第 {r.pageNumber} 頁
                          </div>
                          <p className="whitespace-pre-wrap mt-0.5">{r.text || '（無文字）'}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2 pt-2 border-t border-[#D1D5DB]">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!activeFile}
                        onClick={() => void handleExportDocx()}
                        className="rounded-sm border border-[#C81432] bg-[#F1F5F9] py-2 text-xs text-[#A80F28] disabled:opacity-35 cursor-pointer"
                      >
                        匯出 Word (.docx)
                      </button>
                      <button
                        type="button"
                        disabled={!activeFile}
                        onClick={() => void handleExportTxt()}
                        className="rounded-sm border border-[#CBD5E1] bg-[#F1F5F9] py-2 text-xs text-[#1F2937] disabled:opacity-35 cursor-pointer"
                      >
                        匯出純文字 (.txt)
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={!activeFile || isRunningOcr || isExportingOcrPdf}
                      onClick={() => void handleExportSearchableOcrPdf(true)}
                      className="w-full rounded-sm border border-[#C81432] bg-[#FDF2F4] hover:bg-[#FCE7EB] py-2 text-xs font-semibold text-[#A80F28] disabled:opacity-35 cursor-pointer"
                    >
                      {isExportingOcrPdf ? '正在寫入可搜尋文字層...' : '寫入文字層並套用到目前文件'}
                    </button>

                    <button
                      type="button"
                      disabled={!activeFile || isRunningOcr || isExportingOcrPdf}
                      onClick={() => void handleExportSearchableOcrPdf(false)}
                      className="brass-btn w-full rounded-sm py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      匯出可搜尋雙層 PDF
                    </button>
                  </div>
                </div>
              )}

              {/* INSPECTOR 16: FORMS (AcroForm) */}
              {activeTool === 'forms' && (
                <FormInspector
                  hasFile={Boolean(activeFile)}
                  isLoading={isLoadingForms}
                  isExporting={isExportingForm}
                  fields={formFields}
                  createKind={formCreateKind}
                  selectedFieldId={selectedFormFieldId}
                  flattenOnExport={flattenFormOnExport}
                  onSetCreateKind={setFormCreateKind}
                  onReloadFields={() => void handleScanFormFields()}
                  onSelectField={(id) => {
                    setSelectedFormFieldId(id);
                    const found = formFields.find((f) => f.id === id);
                    if (found) jumpToPage(found.pageIndex);
                  }}
                  onUpdateFieldMeta={(id, patch) =>
                    setFormFields((prev) =>
                      prev.map((f) => (f.id === id ? { ...f, ...patch } : f))
                    )
                  }
                  onDeleteField={(id) => {
                    setFormFields((prev) => prev.filter((f) => f.id !== id));
                    if (selectedFormFieldId === id) setSelectedFormFieldId(null);
                  }}
                  onSetFlattenOnExport={setFlattenFormOnExport}
                  onExportForm={(applyToDoc) => void handleExportForm(applyToDoc)}
                />
              )}

              {/* INSPECTOR 17: NATIVE CONTENT EDIT (MuPDF) */}
              {activeTool === 'edit-content' && (
                <NativeEditInspector
                  hasFile={Boolean(activeFile)}
                  activePageNumber={activePageIndex + 1}
                  isScanning={isScanningNative}
                  isExporting={isExportingNative}
                  exportProgress={nativeExportProgress}
                  textBlocks={nativeTextBlocks}
                  imageBlocks={nativeImageBlocks}
                  selectedItemId={selectedNativeId}
                  insertMode={nativeInsertMode}
                  onSetInsertMode={setNativeInsertMode}
                  onRescanPage={() => void handleScanNativePage(activePageIndex, true)}
                  onUpdateTextBlock={(id, patch) =>
                    setNativeTextBlocks((prev) =>
                      prev.map((t) => (t.id === id ? { ...t, ...patch } : t))
                    )
                  }
                  onReplaceImage={(id, f) => void handleReplaceNativeImage(id, f)}
                  onUpdateImageBlock={(id, patch) =>
                    setNativeImageBlocks((prev) =>
                      prev.map((im) => (im.id === id ? { ...im, ...patch } : im))
                    )
                  }
                  onExportEdited={(applyToDoc) => void handleExportNativeEdited(applyToDoc)}
                />
              )}

              {/* INSPECTOR 15: TRANSLATE PDF */}
              {activeTool === 'translate' && (() => {
                const currentPageObj = docPages[activePageIndex];
                const { paragraphs, usingOcr } = getPageSourceParagraphs(activePageIndex);
                const untranslatedPageChars = currentPageObj
                  ? paragraphs.reduce(
                      (sum, p, idx) =>
                        sum +
                        (getParagraphTranslation(currentPageObj.pageNumber, idx)
                          ? 0
                          : p.length),
                      0
                    )
                  : 0;
                const untranslatedDocChars = docPages.reduce((docSum, page, pIdx) => {
                  const { paragraphs: pList } = getPageSourceParagraphs(pIdx);
                  return (
                    docSum +
                    pList.reduce(
                      (pSum, p, idx) =>
                        pSum +
                        (getParagraphTranslation(page.pageNumber, idx) ? 0 : p.length),
                      0
                    )
                  );
                }, 0);

                return (
                  <TranslateInspector
                    hasActiveFile={Boolean(activeFile && docPages.length > 0)}
                    currentPageNumber={currentPageObj?.pageNumber ?? 1}
                    numPages={docPages.length}
                    paragraphs={paragraphs}
                    untranslatedPageChars={untranslatedPageChars}
                    untranslatedDocChars={untranslatedDocChars}
                    usingOcrFallback={usingOcr}
                    sourceLang={sourceLang}
                    targetLang={targetLang}
                    autoTranslateSelection={autoTranslateSelection}
                    settings={translateSettings}
                    quotaStatus={quotaStatus}
                    onSourceLangChange={setSourceLang}
                    onTargetLangChange={setTargetLang}
                    onToggleAutoTranslate={setAutoTranslateSelection}
                    onUpdateSettings={handleUpdateTranslateSettings}
                    getParagraphTranslation={getParagraphTranslation}
                    translatingKey={translatingKey}
                    batchProgress={translateBatchProgress}
                    apiError={translateApiError}
                    selectionState={selectionTranslateState}
                    onClearSelection={() => setSelectionTranslateState(null)}
                    onTranslateParagraph={(pNum, idx, txt) =>
                      void handleTranslateParagraph(pNum, idx, txt)
                    }
                    onTranslatePage={() => void handleTranslatePage()}
                    onTranslateDocument={() => void handleTranslateDocument()}
                    onStopTranslation={handleStopTranslation}
                    onDismissError={() => setTranslateApiError(null)}
                    onClearCache={() => {
                      clearTranslationCache();
                      setTranslations({});
                      setTranslateApiError(null);
                    }}
                    onCopyCurrentPage={handleCopyTranslatedPage}
                    onCopyCurrentPageSource={handleCopyCurrentPageSource}
                    onExportMarkdown={handleExportTranslatedMarkdown}
                    onExportDocx={(inc) => void handleExportTranslatedDocx(inc)}
                  />
                );
              })()}
            </div>
          </aside>
        )}

        {/* RIGHT ICON RAIL (Acrobat-style vertical tool icon bar, always visible on desktop) */}
        <div
          aria-label="右側工具圖標列"
          className="hidden lg:flex w-10 shrink-0 flex-col items-center py-2 gap-1 bg-[#F3F4F6] border-l border-[#D1D5DB] overflow-y-auto no-scrollbar"
        >
          {TOOL_RIBBON.map((t) => {
            const Icon = t.icon;
            const isActive = showRightPane && activeTool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                title={t.label}
                onClick={() => {
                  if (showRightPane && activeTool === t.id) {
                    setShowRightPane(false);
                  } else {
                    setActiveTool(t.id);
                    setShowRightPane(true);
                  }
                }}
                className={`relative w-8 h-8 shrink-0 rounded-xs flex items-center justify-center transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#C81432] shadow-2xs border border-[#CBD5E1]'
                    : 'text-[#6B7280] hover:bg-[#E5E7EB] hover:text-[#111827]'
                }`}
              >
                {isActive && (
                  <span className="absolute -right-1 top-1.5 bottom-1.5 w-[2.5px] rounded-l bg-[#C81432]" />
                )}
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Floating Text Selection Translate Popover */}
      {selectionPopover && (
        <div
          style={{ left: selectionPopover.x, top: selectionPopover.y }}
          className="fixed z-50 -translate-x-1/2 -translate-y-full flex items-center gap-1.5 rounded-md bg-[#1F2937] text-white px-2 py-1.5 shadow-2xl border border-[#374151]"
          role="dialog"
          aria-label="選取文字翻譯"
        >
          <button
            type="button"
            onClick={() => void handleSelectTranslate(selectionPopover.text)}
            className="inline-flex items-center gap-1.5 rounded-xs bg-[#C81432] hover:bg-[#A80F28] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
          >
            <Languages className="h-3.5 w-3.5" />
            翻譯選取文字
          </button>
          <button
            type="button"
            onClick={() => setSelectionPopover(null)}
            className="p-1 text-gray-400 hover:text-white cursor-pointer"
            aria-label="關閉翻譯提示"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
        </>
      )}

      {/* Signature Pad Modal */}
      {showSignaturePad && (
        <SignaturePadModal
          onSave={(dataUrl) => {
            setActiveSignatureDataUrl(dataUrl);
            setShowSignaturePad(false);
          }}
          onClose={() => setShowSignaturePad(false)}
        />
      )}

      {/* Document Properties Modal (Ctrl+D) */}
      {showPropertiesModal && activeFile && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#CBD5E1] rounded-sm shadow-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h3 className="font-semibold text-sm text-[#A80F28]">文件內容 (Properties)</h3>
              <button
                type="button"
                onClick={() => setShowPropertiesModal(false)}
                className="text-[#6B7280] hover:text-[#111827] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 font-mono">
              <div className="flex justify-between gap-4">
                <span className="text-[#6B7280]">檔案名稱</span>
                <span className="truncate text-right text-[#111827]">{activeFile.name}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#6B7280]">檔案大小</span>
                <span className="text-[#111827]">{formatBytes(activeFile.size)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#6B7280]">總頁數</span>
                <span className="text-[#111827]">{docPages.length} 頁</span>
              </div>
              {docPages[0] && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#6B7280]">頁面尺寸</span>
                  <span className="text-[#111827]">
                    {Math.round((docPages[0].width * 25.4) / 72)} ×{' '}
                    {Math.round((docPages[0].height * 25.4) / 72)} mm
                  </span>
                </div>
              )}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowPropertiesModal(false)}
                className="brass-btn rounded-xs px-4 py-1.5 font-semibold cursor-pointer"
              >
                確定
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal (?) */}
      {showShortcutsModal && (
        <div
          onClick={() => setShowShortcutsModal(false)}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#CBD5E1] rounded-sm shadow-2xl p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
              <h3 className="font-semibold text-sm text-[#A80F28]">SnapPDF 快捷鍵一覽</h3>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="text-[#6B7280] hover:text-[#111827] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              {[
                ['Ctrl + 滾輪', '放大 / 縮小 PDF（30%–300%）'],
                ['Ctrl + + / - / 0', '放大 / 縮小 / 重設 100%'],
                ['PageUp / PageDown 或 ← / →', '切換上一頁 / 下一頁'],
                ['Home / End', '跳至第一頁 / 最末頁'],
                ['H', '切換手形平移 / 選取游標'],
                ['V', '標註模式下切換「選取與編輯移動」'],
                ['Delete / Backspace', '刪除目前選取的標註物件'],
                ['Ctrl + F', '搜尋 PDF 內文關鍵字'],
                ['Ctrl + O / Ctrl + W', '開啟 PDF / 關閉檔案'],
                ['Ctrl + H / Ctrl + L', '專注閱讀模式 / 全螢幕'],
                ['Ctrl + Z', '復原最後一筆標註'],
              ].map(([keys, desc]) => (
                <div
                  key={keys}
                  className="flex items-center justify-between gap-3 py-1 border-b border-[#F1F5F9]"
                >
                  <span className="text-[#374151]">{desc}</span>
                  <kbd className="font-mono text-[10.5px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xs px-1.5 py-0.5 text-[#A80F28] shrink-0">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="brass-btn rounded-xs px-4 py-1.5 font-semibold cursor-pointer"
              >
                關閉
              </button>
            </div>
          </div>
        </div>
      )}

      {/* About Modal */}
      {showAboutModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border border-[#CBD5E1] rounded-sm shadow-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center gap-3">
              <img src="./icon-192.png" alt="SnapPDF" className="h-10 w-10 rounded-sm" />
              <div>
                <h3 className="text-sm font-bold text-[#111827]">SnapPDF v1.0.0</h3>
                <p className="text-[11px] text-[#C81432]">100% 本機離線 PDF 工具</p>
              </div>
            </div>
            <p className="text-[#6B7280] leading-relaxed">
              整合 Ghostscript WASM、pdf.js、pdf-lib 與 Tesseract.js 引擎，提供壓縮、合併拆分、貝氏編號、裁切白邊、審閱雲朵框、比例尺測量、版本比對、手寫簽名、塗黑遮罩與 OCR 辨識。
            </p>
            <p className="text-[11px] text-[#6B7280] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xs p-2.5 leading-relaxed">
              授權條款：AGPL-3.0 開源授權。所有文件皆於您的裝置本機處理，不上傳雲端；重要文件編輯前請自行保留備份。
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAboutModal(false)}
                className="brass-btn rounded-xs px-4 py-1.5 font-semibold cursor-pointer"
              >
                關閉
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Desktop Bottom Status Bar (lg+) */}
      <footer className="hidden lg:flex h-7 shrink-0 bg-[#F8F9FA] border-t border-[#D1D5DB] px-3 items-center justify-between font-mono text-[10px] text-[#6B7280]">
        <div className="flex items-center gap-3">
          <span>
            {totalSidebarPages > 0
              ? `第 ${activePageIndex + 1} / ${totalSidebarPages} 頁`
              : '就緒 · 未開啟文件'}
          </span>
          <span className="hidden sm:inline text-[#CBD5E1]">|</span>
          <span className="hidden sm:inline text-[#C81432]">100% 本機離線處理</span>
        </div>
        <div className="flex items-center gap-3">
          <span>ZOOM {zoom}%</span>
          <span className="hidden sm:inline">GHOSTSCRIPT WASM · PDF-LIB</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
