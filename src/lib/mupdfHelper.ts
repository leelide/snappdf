import type * as MuPdfModule from 'mupdf';

let mupdfPromise: Promise<typeof MuPdfModule.default> | null = null;

export function getMuPdf(): Promise<typeof MuPdfModule.default> {
  if (!mupdfPromise) {
    mupdfPromise = import('mupdf').then((mod) => mod.default);
  }
  return mupdfPromise;
}

/**
 * Grafts page 0 of a DocumentWriter-produced overlay PDF onto `pageIndex` of `baseDoc`
 * as an isolated Form XObject, preserving rotation and MediaBox offsets.
 */
export function graftOverlayOnPage(
  mupdf: typeof MuPdfModule.default,
  baseDoc: MuPdfModule.PDFDocument,
  pageIndex: number,
  overlayDoc: MuPdfModule.PDFDocument,
  xobjName: string
): void {
  const page = baseDoc.loadPage(pageIndex);
  const bounds = page.getBounds();
  const visW = Math.max(1, bounds[2] - bounds[0]);
  const visH = Math.max(1, bounds[3] - bounds[1]);

  // DocumentWriter page [0, 0, visW, visH] uses bottom-left coords for (0,0)-(visW,visH).
  // Map DocumentWriter bottom-left -> visual top-left -> target page PDF space.
  const mDwToVis: MuPdfModule.Matrix = [1, 0, 0, -1, bounds[0], bounds[3]];
  const invPageTransform = mupdf.Matrix.invert(page.getTransform());
  const cm = mupdf.Matrix.concat(mDwToVis, invPageTransform);

  const targetPageObj = baseDoc.findPage(pageIndex);
  const overlayPageObj = overlayDoc.findPage(0);
  const graftMap = baseDoc.newGraftMap();

  const xobj = baseDoc.newDictionary();
  xobj.put('Type', baseDoc.newName('XObject'));
  xobj.put('Subtype', baseDoc.newName('Form'));
  xobj.put('BBox', [0, 0, visW, visH]);
  xobj.put('Resources', graftMap.graftObject(overlayPageObj.get('Resources')));

  const overlayContents = graftMap.graftObject(overlayPageObj.get('Contents'));
  const streamRef = baseDoc.addRawStream(overlayContents.readRawStream(), xobj);

  let resources = targetPageObj.get('Resources');
  if (resources.isNull()) {
    resources = baseDoc.newDictionary();
    targetPageObj.put('Resources', resources);
  }
  let xobjects = resources.get('XObject');
  if (xobjects.isNull()) {
    xobjects = baseDoc.newDictionary();
    resources.put('XObject', xobjects);
  }
  xobjects.put(xobjName, streamRef);

  const origContents = targetPageObj.get('Contents');
  const newContents = baseDoc.newArray();
  if (origContents.isArray()) {
    for (let i = 0; i < origContents.length; i++) {
      newContents.push(origContents.get(i));
    }
  } else if (!origContents.isNull()) {
    newContents.push(origContents);
  }

  const cmStr = cm.map((n) => Number(n.toFixed(6))).join(' ');
  const drawStream = baseDoc.addStream(`q ${cmStr} cm /${xobjName} Do Q\n`, {});
  newContents.push(drawStream);
  targetPageObj.put('Contents', newContents);
}

export function hexToRgbUnit(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0, 0, 0];
  const num = parseInt(clean, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}
