import type { GsWorkerRequest, GsWorkerResponse } from '../workers/gs.worker';

export interface SmartCompressOptions {
  file: File;
  preset: 'screen' | 'ebook' | 'printer';
  onProgress?: (progress: number, statusText: string) => void;
  signal?: AbortSignal;
}

/**
 * Compresses a PDF using Ghostscript WASM inside a dedicated Web Worker.
 * Preserves selectable text and vector graphics while downsampling embedded images.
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

  const buffer = await file.arrayBuffer();
  const baseUrl = new URL(`${import.meta.env.BASE_URL}gs/`, window.location.href).href;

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
        onProgress?.(msg.progress, msg.statusText);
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
