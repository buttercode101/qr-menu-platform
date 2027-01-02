// Client-side PDF menu extraction.
// Uses pdf.js in the browser so PDFs never hit our serverless function limits,
// and reconstructs lines from positioned text runs so headings + prices survive.

export interface PdfExtractionResult {
  text: string;
  pages: number;
  characters: number;
}

interface TextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  hasEOL?: boolean;
}

export async function extractTextFromPdf(
  file: File | ArrayBuffer,
  onProgress?: (page: number, total: number) => void
): Promise<PdfExtractionResult> {
  const data = file instanceof ArrayBuffer ? file : await file.arrayBuffer();

  // Dynamic import keeps pdf.js out of the initial bundle.
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  let doc;
  try {
    doc = await pdfjs.getDocument({
      data: new Uint8Array(data),
      useSystemFonts: true,
    }).promise;
  } catch (err: unknown) {
    const name = (err as { name?: string })?.name || '';
    if (name === 'PasswordException') {
      throw new Error('This PDF is password-protected. Remove the password and try again, or paste the menu text.');
    }
    throw new Error('We couldn’t read that PDF. Try another file or paste the menu text.');
  }

  const pages = doc.numPages;
  const out: string[] = [];

  for (let pageNumber = 1; pageNumber <= pages; pageNumber++) {
    onProgress?.(pageNumber, pages);
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();

    // Group text items into visual lines by their baseline (y) position.
    type Run = { x: number; y: number; width: number; str: string; height: number };
    const runs: Run[] = [];
    for (const raw of content.items as TextItemLike[]) {
      const str = typeof raw.str === 'string' ? raw.str : '';
      if (!str.trim()) continue;
      const t = raw.transform || [1, 0, 0, 1, 0, 0];
      runs.push({
        x: t[4] ?? 0,
        y: t[5] ?? 0,
        width: raw.width ?? 0,
        height: Math.abs(raw.height ?? t[3] ?? 10),
        str,
      });
    }

    runs.sort((a, b) => b.y - a.y || a.x - b.x);

    const lines: Run[][] = [];
    for (const run of runs) {
      const tolerance = Math.max(3, run.height * 0.55);
      const line = lines.find(l => Math.abs(l[0].y - run.y) <= tolerance);
      if (line) line.push(run);
      else lines.push([run]);
    }

    const pageLines: string[] = [];
    for (const line of lines) {
      line.sort((a, b) => a.x - b.x);
      let text = '';
      let prevEnd: number | null = null;
      for (const run of line) {
        const piece = run.str.replace(/\s+/g, ' ');
        if (prevEnd !== null) {
          const gap = run.x - prevEnd;
          const avgChar = run.width / Math.max(1, run.str.length);
          if (gap > Math.max(18, avgChar * 3.2)) {
            // Wide gap usually means two columns (dish name … price). Use a tab
            // separator our menu parser understands, and preserve it below.
            text += '\t';
          } else if (!/\s$/.test(text) && !/^\s/.test(piece)) {
            text += ' ';
          }
        }
        text += piece;
        prevEnd = run.x + run.width;
      }
      // Collapse runs of spaces while preserving intentional tab column gaps.
      const cleaned = text
        .replace(/\u00a0/g, ' ')
        .replace(/[ \t]*\t[ \t]*/g, '\t')
        .replace(/ {2,}/g, ' ')
        .trim();
      if (cleaned) pageLines.push(cleaned);
    }

    if (pageLines.length > 0) out.push(pageLines.join('\n'));
  }

  const text = out.join('\n\n').trim();
  return { text, pages, characters: text.length };
}

export async function extractTextFromPlainFile(file: File): Promise<string> {
  const text = await file.text();
  return text.replace(/\r/g, '').replace(/^\uFEFF/, '').trim();
}
