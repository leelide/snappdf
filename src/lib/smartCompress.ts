import type { GsWorkerRequest, GsWorkerResponse } from '../workers/gs.worker';
import { getMuPdf } from './mupdfHelper';

export interface SmartCompressOptions {
  file: File;
  preset: 'screen' | 'ebook' | 'printer';
  onProgress?: (progress: number, statusText: string) => void;
  signal?: AbortSignal;
}

async function runGsWorker(
  buffer: ArrayBuffer,
  preset: 'screen' | 'ebook' | 'printer',
  baseUrl: string,
  onProgress?: (progress: number, statusText: string) => void,
  signal?: AbortSignal
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL('../workers/gs.worker.ts', import.meta.url), {
      type: 'module',
    });

    const jobId = crypto.randomUUID();
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener('abort', handleAbort);
      worker.terminate();
    };

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException('已取消壓縮', 'AbortError'));
    };

    signal?.addEventListener('abort', handleAbort, { once: true });

    worker.onmessage = (event: MessageEvent<GsWorkerResponse>) => {
      const msg = event.data;
      if (msg.id !== jobId) return;

      if (msg.type === 'progress') {
        onProgress?.(Math.min(82, msg.progress), msg.statusText);
        return;
      }

      if (msg.type === 'done') {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(new Blob([msg.buffer], { type: 'application/pdf' }));
        return;
      }

      if (msg.type === 'error') {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(msg.error));
      }
    };

    worker.onerror = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(err.message || 'Ghostscript Worker 發生錯誤'));
    };

    const req: GsWorkerRequest = {
      id: jobId,
      buffer,
      preset,
      baseUrl,
    };
    worker.postMessage(req, [buffer]);
  });
}

async function tryMuPdfLosslessShrink(rawBytes: Uint8Array): Promise<Blob | null> {
  try {
    const mupdf = await getMuPdf();
    const doc = mupdf.Document.openDocument(rawBytes, 'application/pdf').asPDF();
    if (!doc) return null;
    doc.subsetFonts();
    const out = doc
      .saveToBuffer('compress,garbage=4,clean,compress-images')
      .asUint8Array();
    return new Blob([out.slice().buffer], { type: 'application/pdf' });
  } catch {
    return null;
  }
}

/**
 * Compresses a PDF using Ghostscript WASM (PDF 1.5 Object Streams + image downsampling),
 * compares with MuPDF lossless structural shrink, and guarantees the output is NEVER
 * larger than the original file.
 */
export async function compressWithGhostscript({
  file,
  preset,
  onProgress,
  signal,
}: SmartCompressOptions): Promise<Blob> {
  if (signal?.aborted) {
    throw new DOMException('已取消壓縮', 'AbortError');
  }

  const originalBytes = new Uint8Array(await file.arrayBuffer());
  const gsCopy = originalBytes.slice().buffer;
  const baseUrl = new URL(`${import.meta.env.BASE_URL}gs/`, window.location.href).href;

  let gsBlob: Blob | null = null;
  try {
    gsBlob = await runGsWorker(gsCopy, preset, baseUrl, onProgress, signal);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    gsBlob = null;
  }

  if (signal?.aborted) {
    throw new DOMException('已取消壓縮', 'AbortError');
  }

  // Also run MuPDF lossless garbage-collection & stream compression on the original
  // (or on GS output if GS succeeded) whenever GS didn't significantly shrink or grew the file
  let bestBlob: Blob = new Blob([originalBytes.slice().buffer], {
    type: 'application/pdf',
  });

  if (gsBlob && gsBlob.size < bestBlob.size) {
    bestBlob = gsBlob;
  }

  // Try MuPDF lossless structural shrink on original AND on GS result (if GS ran)
  if (bestBlob.size >= originalBytes.length * 0.92 || !gsBlob) {
    onProgress?.(88, '進行 MuPDF 結構與字型無損最佳化...');
    const muOrig = await tryMuPdfLosslessShrink(originalBytes);
    if (muOrig && muOrig.size < bestBlob.size) {
      bestBlob = muOrig;
    }
  }

  if (gsBlob && gsBlob.size > 0) {
    const gsBytes = new Uint8Array(await gsBlob.arrayBuffer());
    const muAfterGs = await tryMuPdfLosslessShrink(gsBytes);
    if (muAfterGs && muAfterGs.size < bestBlob.size) {
      bestBlob = muAfterGs;
    }
  }

  onProgress?.(100, bestBlob.size < originalBytes.length ? '壓縮完成' : '原檔已達最小體積');
  return bestBlob;
}
