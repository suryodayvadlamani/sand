import { cleanDocumentText, PREPARATION_LIMITS } from '@sanvad/domain';

const MAX_FILE_BYTES = 8 * 1_024 * 1_024;
const MAX_PDF_PAGES = 10;
/** Vertical movement, in PDF units, that counts as a new line. */
const LINE_GAP = 2;

/** `message` is safe to show. */
export class ResumeFileError extends Error {
  override readonly name = 'ResumeFileError';
}

/** What the file picker offers. */
export const RESUME_FILE_TYPES = '.pdf,.docx,.txt,.md,application/pdf,text/plain';

/** Reads a resume's text on this device. The file itself is never uploaded. */
export async function readResume(file: File): Promise<{ title: string; text: string }> {
  if (file.size > MAX_FILE_BYTES) {
    throw new ResumeFileError('That file is over 8 MB. Use a smaller file or paste the text.');
  }
  const text = cleanDocumentText(await readText(file));
  if (text.length < PREPARATION_LIMITS.resumeMinChars) {
    throw new ResumeFileError(
      'We found almost no text in that file. If it is a scan, paste the text instead.',
    );
  }
  return { title: titleOf(file.name), text };
}

const titleOf = (fileName: string): string =>
  fileName
    .replace(/\.[a-z0-9]+$/i, '')
    .trim()
    .slice(0, PREPARATION_LIMITS.resumeTitleMaxChars) || 'Resume';

async function readText(file: File): Promise<string> {
  const reader = readerFor(file.name.toLowerCase());
  if (!reader) {
    throw new ResumeFileError('Use a PDF, a Word .docx or a text file, or paste the text.');
  }
  try {
    return await reader(file);
  } catch (cause) {
    throw new ResumeFileError('We could not read that file. Paste the text instead.', { cause });
  }
}

function readerFor(name: string): ((file: File) => Promise<string>) | undefined {
  if (name.endsWith('.pdf')) return readPdf;
  if (name.endsWith('.docx')) return readDocx;
  if (/\.(txt|md)$/.test(name)) return (file) => file.text();
  return undefined;
}

// Both libraries are large, so they load only when someone picks such a file.
async function readPdf(file: File): Promise<string> {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString();
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let number = 1; number <= Math.min(pdf.numPages, MAX_PDF_PAGES); number += 1) {
      const page = await pdf.getPage(number);
      pages.push(joinLines((await page.getTextContent()).items));
    }
    return pages.join('\n\n');
  } finally {
    await task.destroy();
  }
}

type PdfItem = { str: string; transform: number[] } | { type: string };

function joinLines(items: readonly PdfItem[]): string {
  let text = '';
  let lastY: number | undefined;
  for (const item of items) {
    if (!('str' in item)) continue;
    const y = item.transform[5];
    if (lastY !== undefined && y !== undefined && Math.abs(y - lastY) > LINE_GAP) text += '\n';
    text += item.str;
    lastY = y;
  }
  return text;
}

async function readDocx(file: File): Promise<string> {
  const { default: mammoth } = await import('mammoth');
  return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
}
