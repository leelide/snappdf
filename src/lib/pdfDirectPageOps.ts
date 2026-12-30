import { degrees, PDFDocument } from 'pdf-lib';

async function loadEditablePdf(bytes: Uint8Array): Promise<PDFDocument> {
  return PDFDocument.load(bytes, { ignoreEncryption: true });
}

export async function reorderPdfPageBytes(
  bytes: Uint8Array,
  fromIndex: number,
  toIndex: number
): Promise<Uint8Array> {
  if (fromIndex === toIndex) return bytes;
  const src = await loadEditablePdf(bytes);
  const total = src.getPageCount();
  if (fromIndex < 0 || fromIndex >= total || toIndex < 0 || toIndex >= total) {
    return bytes;
  }

  const order = Array.from({ length: total }, (_, i) => i);
  const [moved] = order.splice(fromIndex, 1);
  order.splice(toIndex, 0, moved);

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, order);
  copied.forEach((p) => out.addPage(p));
  return new Uint8Array(await out.save({ useObjectStreams: true }));
}

export async function deletePdfPageBytes(
  bytes: Uint8Array,
  pageIndex: number
): Promise<Uint8Array> {
  const src = await loadEditablePdf(bytes);
  const total = src.getPageCount();
  if (total <= 1 || pageIndex < 0 || pageIndex >= total) {
    throw new Error('PDF 至少必須保留 1 個頁面。');
  }
  const indices = Array.from({ length: total }, (_, i) => i).filter((i) => i !== pageIndex);
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, indices);
  copied.forEach((p) => out.addPage(p));
  return new Uint8Array(await out.save({ useObjectStreams: true }));
}

export async function rotatePdfPageBytes(
  bytes: Uint8Array,
  pageIndex: number,
  deltaDeg: number
): Promise<Uint8Array> {
  const doc = await loadEditablePdf(bytes);
  const page = doc.getPage(pageIndex);
  const current = ((page.getRotation().angle % 360) + 360) % 360;
  page.setRotation(degrees((current + deltaDeg + 360) % 360));
  return new Uint8Array(await doc.save({ useObjectStreams: true }));
}

export async function duplicatePdfPageBytes(
  bytes: Uint8Array,
  pageIndex: number
): Promise<Uint8Array> {
  const src = await loadEditablePdf(bytes);
  const total = src.getPageCount();
  if (pageIndex < 0 || pageIndex >= total) return bytes;

  const out = await PDFDocument.create();
  const order: number[] = [];
  for (let i = 0; i < total; i++) {
    order.push(i);
    if (i === pageIndex) order.push(i);
  }
  const copied = await out.copyPages(src, order);
  copied.forEach((p) => out.addPage(p));
  return new Uint8Array(await out.save({ useObjectStreams: true }));
}

export async function insertBlankPdfPageBytes(
  bytes: Uint8Array,
  afterIndex: number,
  width = 595.28,
  height = 841.89
): Promise<Uint8Array> {
  const doc = await loadEditablePdf(bytes);
  const insertAt = Math.min(doc.getPageCount(), Math.max(0, afterIndex + 1));
  doc.insertPage(insertAt, [width, height]);
  return new Uint8Array(await doc.save({ useObjectStreams: true }));
}

export async function mergePdfFilesIntoBytes(
  baseBytes: Uint8Array,
  extraFiles: File[]
): Promise<Uint8Array> {
  const out = await loadEditablePdf(baseBytes);
  for (const file of extraFiles) {
    const extraBytes = new Uint8Array(await file.arrayBuffer());
    const extraDoc = await loadEditablePdf(extraBytes);
    const indices = Array.from({ length: extraDoc.getPageCount() }, (_, i) => i);
    const copied = await out.copyPages(extraDoc, indices);
    copied.forEach((p) => out.addPage(p));
  }
  return new Uint8Array(await out.save({ useObjectStreams: true }));
}

export async function extractPdfPagesToBlob(
  bytes: Uint8Array,
  pageIndices: number[]
): Promise<Blob> {
  const src = await loadEditablePdf(bytes);
  const total = src.getPageCount();
  const valid = pageIndices.filter((i) => i >= 0 && i < total);
  if (valid.length === 0) {
    throw new Error('請至少勾選 1 個有效頁面。');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, valid);
  copied.forEach((p) => out.addPage(p));
  const outBytes = await out.save({ useObjectStreams: true });
  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
}
