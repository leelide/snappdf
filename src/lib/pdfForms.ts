import type * as MuPdfModule from 'mupdf';
import { PDFCheckBox, PDFDocument, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField, rgb } from 'pdf-lib';
import { getMuPdf } from './mupdfHelper';

export type FormFieldKind = 'text' | 'checkbox' | 'dropdown' | 'radio';

export interface PdfFormFieldItem {
  id: string;
  name: string;
  kind: FormFieldKind;
  pageIndex: number; // 0-based
  // Normalized [0..1] visual coords (top-left origin)
  x: number;
  y: number;
  w: number;
  h: number;
  value: string | boolean;
  options?: string[];
  readOnly?: boolean;
  isNew?: boolean;
}

/**
 * Inspects existing AcroForm widgets on every page using MuPDF (accurate visual bounds + CJK values).
 */
export async function extractPdfFormFields(file: File): Promise<PdfFormFieldItem[]> {
  const mupdf = await getMuPdf();
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const doc = mupdf.Document.openDocument(rawBytes, 'application/pdf').asPDF();
  if (!doc) return [];

  const fields: PdfFormFieldItem[] = [];
  const total = doc.countPages();

  for (let pageIdx = 0; pageIdx < total; pageIdx++) {
    const page = doc.loadPage(pageIdx) as MuPdfModule.PDFPage;
    const bounds = page.getBounds();
    const visW = Math.max(1, bounds[2] - bounds[0]);
    const visH = Math.max(1, bounds[3] - bounds[1]);
    const widgets = page.getWidgets();

    for (let wIdx = 0; wIdx < widgets.length; wIdx++) {
      const widget = widgets[wIdx];
      const rect = widget.getBounds(); // already in MuPDF visual coords!
      const nx = Math.max(0, Math.min(1, (rect[0] - bounds[0]) / visW));
      const ny = Math.max(0, Math.min(1, (rect[1] - bounds[1]) / visH));
      const nw = Math.max(0.02, Math.min(1 - nx, (rect[2] - rect[0]) / visW));
      const nh = Math.max(0.018, Math.min(1 - ny, (rect[3] - rect[1]) / visH));

      const rawName = widget.getName() || `field_${pageIdx + 1}_${wIdx + 1}`;
      const rawVal = widget.getValue() ?? '';

      let kind: FormFieldKind = 'text';
      let value: string | boolean = rawVal;
      let options: string[] | undefined;

      if (widget.isCheckbox()) {
        kind = 'checkbox';
        value = Boolean(rawVal && rawVal !== 'Off');
      } else if (widget.isRadioButton()) {
        kind = 'radio';
        value = rawVal;
      } else if (widget.isChoice()) {
        kind = 'dropdown';
        options = widget.getOptions(false) ?? [];
      }

      fields.push({
        id: `existing-${pageIdx}-${wIdx}-${rawName}`,
        name: rawName,
        kind,
        pageIndex: pageIdx,
        x: nx,
        y: ny,
        w: nw,
        h: nh,
        value,
        options,
        readOnly: widget.isReadOnly(),
        isNew: false,
      });
    }
  }

  return fields;
}

/**
 * Saves updated AcroForm field values and newly created form fields back into the PDF.
 * Supports both editable AcroForm preservation and flattened (burned-in) output.
 */
export async function exportFormPdf(
  file: File,
  fields: PdfFormFieldItem[],
  flatten: boolean
): Promise<Blob> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());

  // Step 1: Create any newly added fields using pdf-lib
  const newFields = fields.filter((f) => f.isNew);
  let workingBytes = rawBytes;

  if (newFields.length > 0) {
    const pdfDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
    const form = pdfDoc.getForm();
    const pages = pdfDoc.getPages();

    const usedNames = new Set(form.getFields().map((f) => f.getName()));

    for (const item of newFields) {
      const page = pages[item.pageIndex];
      if (!page) continue;

      let uniqueName = item.name.trim() || `field_${Date.now()}`;
      let suffix = 1;
      while (usedNames.has(uniqueName)) {
        uniqueName = `${item.name.trim() || 'field'}_${suffix++}`;
      }
      usedNames.add(uniqueName);

      const { width, height } = page.getSize();
      const px = item.x * width;
      const pw = Math.max(14, item.w * width);
      const ph = Math.max(14, item.h * height);
      const py = height - item.y * height - ph;

      if (item.kind === 'checkbox') {
        const cb = form.createCheckBox(uniqueName);
        cb.addToPage(page, {
          x: px,
          y: py,
          width: Math.min(pw, ph),
          height: Math.min(pw, ph),
          borderWidth: 1,
          borderColor: rgb(0.2, 0.25, 0.35),
          backgroundColor: rgb(1, 1, 1),
        });
        if (item.value === true) cb.check();
      } else if (item.kind === 'dropdown') {
        const dd = form.createDropdown(uniqueName);
        const opts = item.options && item.options.length > 0 ? item.options : ['選項 A', '選項 B'];
        // pdf-lib standard font only supports ASCII/WinAnsi in createDropdown options safely
        const asciiSafe = opts.map((o) => o.replace(/[^\x20-\x7E]/g, '') || 'Option');
        dd.addOptions(asciiSafe);
        dd.addToPage(page, {
          x: px,
          y: py,
          width: pw,
          height: ph,
          borderWidth: 1,
          borderColor: rgb(0.2, 0.25, 0.35),
          backgroundColor: rgb(1, 1, 1),
        });
        if (typeof item.value === 'string' && asciiSafe.includes(item.value)) {
          dd.select(item.value);
        }
      } else {
        const tf = form.createTextField(uniqueName);
        tf.addToPage(page, {
          x: px,
          y: py,
          width: pw,
          height: ph,
          borderWidth: 1,
          borderColor: rgb(0.2, 0.25, 0.35),
          backgroundColor: rgb(1, 1, 1),
        });
        const strVal = typeof item.value === 'string' ? item.value : '';
        if (strVal && /^[\x20-\x7E\r\n]*$/.test(strVal)) {
          tf.setText(strVal);
        }
      }
    }

    workingBytes = new Uint8Array(await pdfDoc.save({ useObjectStreams: true }));
  }

  // Step 2: Apply values to existing/newly-created fields via MuPDF (supports CJK Unicode!)
  const mupdf = await getMuPdf();
  const muDoc = mupdf.Document.openDocument(workingBytes, 'application/pdf').asPDF();
  if (!muDoc) {
    throw new Error('無法載入表單 PDF');
  }

  const byPage = new Map<number, PdfFormFieldItem[]>();
  for (const f of fields) {
    const list = byPage.get(f.pageIndex) ?? [];
    list.push(f);
    byPage.set(f.pageIndex, list);
  }

  for (const [pageIdx, pageFields] of byPage.entries()) {
    if (pageIdx < 0 || pageIdx >= muDoc.countPages()) continue;
    const page = muDoc.loadPage(pageIdx) as MuPdfModule.PDFPage;
    const widgets = page.getWidgets();

    for (const field of pageFields) {
      if (field.readOnly) continue;
      // Match by name first, fallback to nearest widget rect
      let matched = widgets.find((w) => w.getName() === field.name);
      if (!matched && widgets.length > 0) {
        const bounds = page.getBounds();
        const visW = Math.max(1, bounds[2] - bounds[0]);
        const visH = Math.max(1, bounds[3] - bounds[1]);
        const targetX = bounds[0] + field.x * visW;
        const targetY = bounds[1] + field.y * visH;
        let bestDist = 18;
        for (const w of widgets) {
          const r = w.getBounds();
          const d = Math.hypot(r[0] - targetX, r[1] - targetY);
          if (d < bestDist) {
            bestDist = d;
            matched = w;
          }
        }
      }
      if (!matched) continue;

      if (matched.isCheckbox()) {
        const isChecked = Boolean(matched.getValue() && matched.getValue() !== 'Off');
        if (isChecked !== Boolean(field.value)) {
          matched.toggle();
        }
      } else if (matched.isChoice()) {
        if (typeof field.value === 'string' && field.value) {
          matched.setChoiceValue(field.value);
        }
      } else if (matched.isText()) {
        matched.setTextValue(typeof field.value === 'string' ? field.value : '');
      }
      matched.update();
    }
    page.update();
  }

  if (flatten) {
    muDoc.bake(false, true);
  }

  let outBytes = muDoc.saveToBuffer('compress,garbage').asUint8Array();

  // Safety fallback if pdf-lib flatten is needed when MuPDF bake leaves non-widget fields
  if (flatten && newFields.length > 0) {
    try {
      const checkDoc = await PDFDocument.load(outBytes, { ignoreEncryption: true });
      const f = checkDoc.getForm();
      for (const item of f.getFields()) {
        if (
          item instanceof PDFTextField ||
          item instanceof PDFCheckBox ||
          item instanceof PDFDropdown ||
          item instanceof PDFRadioGroup ||
          item instanceof PDFOptionList
        ) {
          // already baked above, skip if empty
        }
      }
      outBytes = new Uint8Array(await checkDoc.save({ useObjectStreams: true }));
    } catch {
      // Keep MuPDF baked bytes
    }
  }

  return new Blob([outBytes.slice().buffer], { type: 'application/pdf' });
}
