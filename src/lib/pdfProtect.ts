import type { GsWorkerRequest, GsWorkerResponse } from '../workers/gs.worker';

async function runGhostscriptArgs(file: File, extraArgs: string[]): Promise<Blob> {
  const buffer = await file.arrayBuffer();
  const baseUrl = new URL(`${import.meta.env.BASE_URL}gs/`, window.location.href).href;

  return new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL('../workers/gs.worker.ts', import.meta.url), {
      type: 'module',
    });
    const jobId = crypto.randomUUID();

    worker.onmessage = (event: MessageEvent<GsWorkerResponse>) => {
      const msg = event.data;
      if (msg.id !== jobId) return;
      if (msg.type === 'done') {
        worker.terminate();
        resolve(new Blob([msg.buffer], { type: 'application/pdf' }));
      } else if (msg.type === 'error') {
        worker.terminate();
        reject(new Error(msg.error));
      }
    };

    worker.onerror = (err) => {
      worker.terminate();
      reject(new Error(err.message || 'Ghostscript Worker 錯誤'));
    };

    const req: GsWorkerRequest = {
      id: jobId,
      buffer,
      extraArgs,
      baseUrl,
    };
    worker.postMessage(req, [buffer]);
  });
}

/**
 * Encrypts a PDF with a user open password using Ghostscript 128-bit encryption.
 */
export async function protectPdfWithPassword(
  file: File,
  userPassword: string,
  ownerPassword?: string
): Promise<Blob> {
  if (!userPassword.trim()) {
    throw new Error('請輸入開啟密碼');
  }
  const owner = ownerPassword?.trim() || `${userPassword}_owner`;
  return runGhostscriptArgs(file, [
    `-sOwnerPassword=${owner}`,
    `-sUserPassword=${userPassword}`,
    '-dEncryptionR=3',
    '-dKeyLength=128',
  ]);
}

/**
 * Removes password protection from an encrypted PDF given its known password.
 */
export async function unlockPdfWithPassword(
  file: File,
  knownPassword: string
): Promise<Blob> {
  const args = knownPassword.trim() ? [`-sPDFPassword=${knownPassword}`] : [];
  return runGhostscriptArgs(file, args);
}
