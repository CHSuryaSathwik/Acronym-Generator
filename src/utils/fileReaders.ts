declare const pdfjsLib: {
  getDocument: (opts: { data: ArrayBuffer }) => { promise: Promise<PDFDocumentProxy> };
  GlobalWorkerOptions: { workerSrc: string };
};

interface PDFDocumentProxy {
  numPages: number;
  getPage: (n: number) => Promise<PDFPageProxy>;
}

interface PDFPageProxy {
  getTextContent: () => Promise<{ items: { transform: number[]; str: string }[] }>;
}

export function initPdfWorker() {
  if (typeof pdfjsLib !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
}

export async function rdPDF(f: File): Promise<string> {
  const ab = await f.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: ab }).promise;
  let txt = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    const pg = await pdf.getPage(p);
    const c = await pg.getTextContent();
    const lines: Record<number, { x: number; str: string }[]> = {};
    c.items.forEach(it => {
      const y = Math.round(it.transform[5] / 2) * 2;
      if (!lines[y]) lines[y] = [];
      lines[y].push({ x: Math.round(it.transform[4]), str: it.str });
    });
    Object.keys(lines).map(Number).sort((a, b) => b - a).forEach(y => {
      const ln = lines[y].sort((a, b) => a.x - b.x).map(s => s.str).join(' ').trim();
      if (ln) txt += ln + '\n';
    });
  }
  return txt;
}

export async function rdDOCX(f: File): Promise<string> {
  const mammoth = (window as unknown as { mammoth: { extractRawText: (opts: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }> } }).mammoth;
  const ab = await f.arrayBuffer();
  const r = await mammoth.extractRawText({ arrayBuffer: ab });
  return r.value;
}

export async function rdF(f: File): Promise<string> {
  const ext = f.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'txt' || ext === 'csv') return await f.text();
  if (ext === 'pdf') return await rdPDF(f);
  if (ext === 'docx' || ext === 'doc') return await rdDOCX(f);
  return '';
}

export function fileSizeStr(size: number): string {
  return size > 1048576 ? (size / 1048576).toFixed(1) + 'MB' : (size / 1024).toFixed(0) + 'KB';
}

export function fileIconClass(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx' || ext === 'doc') return 'docx';
  return 'txt';
}
