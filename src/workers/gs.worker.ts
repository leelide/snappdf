/// <reference lib="webworker" />
import { loadGhostscriptWASM } from '@bentopdf/gs-wasm';

export interface GsWorkerRequest {
  id: string;
  buffer: ArrayBuffer;
  preset?: 'screen' | 'ebook' | 'printer';
  extraArgs?: string[];
  baseUrl: string;
}

export type GsWorkerResponse =
  | {
      id: string;
      type: 'progress';
      progress: number;
      statusText: string;
    }
  | {
      id: string;
      type: 'done';
      buffer: ArrayBuffer;
    }
  | {
      id: string;
      type: 'error';
      error: string;
    };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = async (event: MessageEvent<GsWorkerRequest>) => {
  const { id, buffer, preset, extraArgs, baseUrl } = event.data;

  const post = (msg: GsWorkerResponse, transfer?: Transferable[]) => {
    if (transfer) {
      ctx.postMessage(msg, transfer);
    } else {
      ctx.postMessage(msg);
    }
  };

  try {
    post({
      id,
      type: 'progress',
      progress: 15,
      statusText: '載入 Ghostscript 引擎中（首次約 15MB）...',
    });

    const stderrLines: string[] = [];
    const gs = await loadGhostscriptWASM({
      baseUrl,
      printErr: (text: string) => {
        if (text) stderrLines.push(text);
      },
    });

    post({
      id,
      type: 'progress',
      progress: 45,
      statusText: '寫入 PDF 至本機記憶體...',
    });

    const inputData = new Uint8Array(buffer);
    gs.FS.writeFile('/input.pdf', inputData);

    post({
      id,
      type: 'progress',
      progress: 65,
      statusText: extraArgs ? '處理 PDF 安全性設定中...' : '智慧壓縮中（保留可選取文字）...',
    });

    const isCompressionOnly = !extraArgs || extraArgs.length === 0;
    const args = [
      '-sDEVICE=pdfwrite',
      isCompressionOnly ? '-dCompatibilityLevel=1.5' : '-dCompatibilityLevel=1.4',
      ...(preset ? [`-dPDFSETTINGS=/${preset}`] : []),
      ...(isCompressionOnly
        ? [
            '-dDetectDuplicateImages=true',
            '-dCompressFonts=true',
            '-dSubsetFonts=true',
            '-dDownsampleColorImages=true',
            '-dDownsampleGrayImages=true',
            '-dDownsampleMonoImages=true',
          ]
        : []),
      ...(extraArgs ?? []),
      '-dNOPAUSE',
      '-dQUIET',
      '-dBATCH',
      '-dAutoRotatePages=/None',
      '-sOutputFile=/output.pdf',
      '/input.pdf',
    ];

    const exitCode = gs.callMain(args);

    if (exitCode !== 0) {
      throw new Error(
        stderrLines.slice(-3).join('\n') || `Ghostscript 執行失敗 (code ${exitCode})`
      );
    }

    post({
      id,
      type: 'progress',
      progress: 90,
      statusText: '讀取處理結果...',
    });

    const outputBytes = gs.FS.readFile('/output.pdf');
    const outBuffer = outputBytes.slice().buffer;

    try {
      gs.FS.unlink('/input.pdf');
      gs.FS.unlink('/output.pdf');
    } catch {
      // Ignore cleanup errors
    }

    post({ id, type: 'done', buffer: outBuffer }, [outBuffer]);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Ghostscript WASM 處理發生未知錯誤';
    post({ id, type: 'error', error: message });
  }
};
