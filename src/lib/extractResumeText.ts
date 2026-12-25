/**
 * Extract plain text from a PDF or DOCX file in the browser.
 *
 * PDF: pdf.js — rebuilds lines from text-item geometry (y/x transform
 * coordinates) so line breaks, paragraph gaps and multi-column layouts are
 * preserved instead of being flattened into one long line.
 * DOCX: mammoth.extractRawText — paragraph breaks become \n.
 * Whitespace is normalised; private-use/icon-font glyphs are stripped;
 * ligatures and non-breaking spaces are normalised. Never logs the extracted
 * text to the console.
 */

import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ResumePageStyle } from '../types/resume';

export type PdfTextItem = {
  str: string;
  transform: number[];
  fontName: string;
  height: number;
  hasEOL: boolean;
  dir: string;
  width: number;
};

// Dynamic imports keep the main bundle small — only loaded when a file is picked.
let pdfjsLib: typeof import('pdfjs-dist') | null = null;
let mammoth: typeof import('mammoth') | null = null;

async function loadPdfJs(): Promise<typeof import('pdfjs-dist')> {
  if (!pdfjsLib) {
    const mod = await import('pdfjs-dist');
    const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    mod.GlobalWorkerOptions.workerSrc = workerUrl;
    pdfjsLib = mod;
  }
  return pdfjsLib;
}

export { loadPdfJs };

async function loadMammoth(): Promise<typeof import('mammoth')> {
  if (!mammoth) {
    mammoth = await import('mammoth');
  }
  return mammoth;
}

/** Strip Unicode private-use area characters (icon-font glyphs etc.). */
function stripPrivateUse(str: string): string {
  const chars: string[] = [];
  for (const ch of str) {
    const cp = ch.codePointAt(0) ?? 0;
    const isPrivate =
      (cp >= 0xe000 && cp <= 0xf8ff) || (cp >= 0x10000 && cp <= 0x1fffd) || (cp >= 0x100000 && cp <= 0x10fffd);
    if (!isPrivate) chars.push(ch);
  }
  return chars.join('');
}

/** Known bullet / icon-font glyphs that may appear at line start. */
const BULLET_GLYPH_RE = /^[•●◦▪▫‣⁃·∙↳↪⤷➤➜–—−]+\s*/;

/** Ligature normalisation map. */
const LIGATURES: Record<string, string> = {
  '\ufb00': 'ff',
  '\ufb01': 'fi',
  '\ufb02': 'fl',
  '\ufb03': 'ffi',
  '\ufb04': 'ffl',
  '\ufb05': 'ft',
  '\ufb06': 'st',
};

/** Normalise a raw text item string: ligatures, NBSP, private-use glyphs. */
function normaliseItem(str: string): string {
  let out = str;
  for (const [k, v] of Object.entries(LIGATURES)) {
    out = out.split(k).join(v);
  }
  out = out.replace(/\u00a0/g, ' ');
  out = stripPrivateUse(out);
  return out;
}

export const RESUME_EXTRACTOR_VERSION = 3;

type TextRun = { itemId: number; text: string; x: number; y: number; right: number; height: number; fontName: string };
type Row = { y: number; height: number; runs: TextRun[] };
type Line = { text: string; x: number; y: number };

function baselines(items: PdfTextItem[]): Row[] {
  const runs = items.flatMap((item, itemId): TextRun[] => {
    const text = normaliseItem(item.str);
    if (!text.trim() || !item.transform) return [];
    const [a, b, c, d, x, y] = item.transform;
    const height = Math.hypot(c, d) || item.height || Math.hypot(a, b) || 10;
    return [{ itemId, text, x, y, height, right: x + (item.width || text.length * height * 0.5), fontName: item.fontName }];
  }).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Row[] = [];
  for (const run of runs) {
    const row = rows.at(-1);
    if (row && row.y - run.y <= Math.max(1, Math.min(row.height, run.height) * 0.3)) row.runs.push(run);
    else rows.push({ y: run.y, height: run.height, runs: [run] });
  }
  for (const row of rows) row.runs.sort((a, b) => a.x - b.x);
  return rows;
}

function runText(runs: TextRun[]) {
  let text = '';
  let previous: TextRun | undefined;
  for (const run of runs) {
    if (previous && (run.x - previous.right > Math.min(run.height, previous.height) * 0.15 ||
      /\s$/.test(previous.text) || /^\s/.test(run.text))) text += ' ';
    text += run.text.trim();
    previous = run;
  }
  return text;
}

function splitRow(row: Row, gutter: number) {
  const left = row.runs.filter((run) => run.right <= gutter);
  const right = row.runs.filter((run) => run.x >= gutter);
  return left.length + right.length === row.runs.length ? { left, right } : null;
}

function findGutter(rows: Row[]): number | null {
  const candidates = new Set<number>();
  for (const { runs, height } of rows) {
    for (let i = 1; i < runs.length; i++) {
      if (runs[i].x - runs[i - 1].right >= Math.max(20, height * 2.5)) {
        candidates.add(Math.round((runs[i].x + runs[i - 1].right) / 10) * 5);
      }
    }
  }

  let best: number | null = null;
  let bestScore = 0;
  for (const candidate of candidates) {
    let pairs = 0;
    let crossings = 0;
    for (const row of rows) {
      const split = splitRow(row, candidate);
      if (!split) {
        crossings++;
        continue;
      }
      if (!split.left.length || !split.right.length) continue;
      const left = runText(split.left);
      const right = runText(split.right);
      // Keep aligned dates, grades and labelled rows on the same baseline.
      if (/:$/.test(left) ||
          /^(?:(?:[a-z]{3,9}\.?\s+)?(?:19|20)\d{2}\b|(?:cgpa|gpa|percentage|grade)\b)/i.test(right)) continue;
      if (/[a-z]{3,}/i.test(right)) pairs++;
    }
    const score = pairs - crossings;
    if (pairs >= 3 && crossings <= Math.max(1, rows.length * 0.2) && score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

function readRows(rows: Row[]): Line[] {
  const lines: Line[] = [];
  let previous: Row | undefined;
  let bulletX: number | undefined;
  let continuationX: number | undefined;
  for (const row of rows) {
    const x = row.runs[0].x;
    let text = runText(row.runs);
    if (previous && previous.y - row.y > Math.max(previous.height, row.height) * 1.8) {
      lines.push({ text: '', x, y: row.y });
      bulletX = undefined;
      continuationX = undefined;
    }
    const marker = BULLET_GLYPH_RE.exec(text) || /^[-*]\s+/.exec(text);
    if (marker) {
      bulletX = Math.min(x, bulletX ?? x);
      continuationX = x;
      const nested = x > bulletX + row.height * 0.55 || /^[◦▫‣⁃↳↪⤷]/.test(text);
      text = (nested ? '  ' : '') + '• ' + text.slice(marker[0].length);
    } else if (/^(?:technologies|tech stack|tools used|skills used)\b[^:]*:/i.test(text)) {
      continuationX = x;
      bulletX = undefined;
    } else if (continuationX !== undefined && x > continuationX + row.height * 0.35 && !/^[A-Z &/]{4,}$/.test(text)) {
      text = '  ' + text;
    } else {
      bulletX = undefined;
      continuationX = undefined;
    }
    lines.push({ text, x, y: row.y });
    previous = row;
  }
  return lines;
}

/** PDF coordinates increase from bottom to top. Stream EOL markers do not
 * describe boundaries between items on the same visual baseline. */
export function rebuildPageLines(items: PdfTextItem[]): Line[] {
  const rows = baselines(items);
  const gutter = findGutter(rows);
  if (gutter === null) return readRows(rows);
  const lines: Line[] = [];
  let left: Row[] = [];
  let right: Row[] = [];
  const flush = () => {
    lines.push(...readRows(left), ...readRows(right));
    left = [];
    right = [];
  };
  for (const row of rows) {
    const split = splitRow(row, gutter);
    if (!split) {
      flush();
      lines.push(...readRows([row]));
    } else {
      if (split.left.length) left.push({ ...row, runs: split.left });
      if (split.right.length) right.push({ ...row, runs: split.right });
    }
  }
  flush();
  return lines;
}

export interface ExtractedResume {
  text: string;
  pageStyle?: ResumePageStyle;
}

export async function readResumePdf(pdf: PDFDocumentProxy): Promise<ExtractedResume> {
  const pages: string[] = [];
  let pageStyle: ResumePageStyle | undefined;
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    const items = content.items.filter((item): item is PdfTextItem => 'str' in item);
    if (!pageStyle && page.rotate === 0 && items.length) {
      const { width, height } = page.getViewport({ scale: 1 });
      const runs = baselines(items).flatMap((row) => row.runs);
      const sizes = runs.map((run) => run.height).sort((a, b) => a - b);
      const serif = runs.filter((run) => /(^|\s)serif$/i.test(content.styles[run.fontName]?.fontFamily ?? ''));
      if (runs.length && width >= 300 && width <= 850 && height >= 400 && height <= 1250) {
        const margin = Math.min(...runs.map((run) => Math.min(run.x, width - run.right)));
        pageStyle = {
          width, height, margin: Math.max(18, Math.min(72, margin)),
          bodySize: Math.max(9, Math.min(13, sizes[Math.floor(sizes.length / 2)])),
          family: serif.length > runs.length / 2 ? 'serif' : 'sans-serif',
        };
      }
    }

    const links = new Map<PdfTextItem, string[]>();
    for (const { url, rect } of await page.getAnnotations()) {
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url) || !Array.isArray(rect)) continue;
      const [left, bottom, right, top] = rect;
      const linked = items.filter(({ str, transform, width, height }) =>
        str.trim() && transform[4] + width > left && transform[4] < right &&
        transform[5] + height / 2 >= bottom && transform[5] <= top,
      ).sort((a, b) => a.transform[4] - b.transform[4]);
      const last = linked.at(-1);
      if (last && !linked.map((item) => item.str).join('').includes(url)) {
        links.set(last, [...(links.get(last) ?? []), url]);
      }
    }
    pages.push(rebuildPageLines(items.map((item) => {
      const targets = links.get(item);
      return targets ? { ...item, str: item.str + ' <' + targets.join('> <') + '>' } : item;
    })).map(({ text }) => text).join('\n'));
  }
  return { text: pages.join('\n\n'), pageStyle };
}

async function extractPdf(file: File): Promise<ExtractedResume> {
  const pdfjs = await loadPdfJs();
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  try {
    return await readResumePdf(pdf);
  } finally {
    await pdf.destroy();
  }
}

/** Read paragraphs and list nesting without inserting converted HTML into the page. */
async function extractDocxText(file: File): Promise<string> {
  const mod = await loadMammoth();
  const arrayBuffer = await file.arrayBuffer();
  if (typeof document === 'undefined') return (await mod.extractRawText({ arrayBuffer })).value;
  const { value } = await mod.convertToHtml({ arrayBuffer }, {
    convertImage: mod.images.imgElement(async () => ({ src: '' })),
  });
  const template = document.createElement('template');
  template.innerHTML = value;

  function inline(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (node instanceof Element && node.tagName === 'BR') return '\n';
    const content = Array.from(node.childNodes, inline).join('');
    const href = node instanceof Element && node.tagName === 'A' && node.getAttribute('href');
    return href && /^https?:\/\//i.test(href) && href !== content ? content + ' <' + href + '>' : content;
  }
  function read(element: Element, depth = 0): string[] {
    const tag = element.tagName;
    if (tag === 'UL' || tag === 'OL') {
      return Array.from(element.children).flatMap((li, index) => {
        const isList = (node: Node): node is Element => node instanceof Element && /^(UL|OL)$/.test(node.tagName);
        const text = Array.from(li.childNodes).filter((node) => !isList(node)).map(inline).join(' ').trim().replace(/\n/g, ' ');
        const marker = tag === 'OL' ? index + 1 + '. ' : '• ';
        return ['  '.repeat(depth) + marker + text,
          ...Array.from(li.children).filter(isList).flatMap((child) => read(child, depth + 1))];
      });
    }
    if (tag === 'TR') return [Array.from(element.children).map((cell) => inline(cell).trim()).join(' | ')];
    if (tag === 'H1') return ['', inline(element).trim(), ''];
    if (/^H[2-6]$/.test(tag)) return ['', inline(element).trim().replace(/[:：]$/, '') + ':', ''];
    if (tag === 'P') return [inline(element).trim()];
    return Array.from(element.children).flatMap((child) => read(child, depth));
  }
  return Array.from(template.content.children).flatMap((element) => read(element)).join('\n');
}

export async function extractResumeDocument(file: File): Promise<ExtractedResume> {
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  try {
    const extracted = ext === '.pdf' ? await extractPdf(file)
      : { text: ext === '.docx' ? await extractDocxText(file) : '' };
    const text = extracted.text.split('\n').map((line) => {
      const cleaned = normaliseItem(line).trim().replace(/[ \t]+/g, ' ');
      if (!cleaned) return '';
      return (line.startsWith('  ') ? '  ' : '') + cleaned.replace(BULLET_GLYPH_RE, '• ');
    }).join('\n').replace(/\n{3,}/g, '\n\n').trimEnd();
    return { ...extracted, text };
  } catch {
    return { text: '' };
  }
}

export async function extractResumeText(file: File): Promise<string> {
  return (await extractResumeDocument(file)).text;
}
