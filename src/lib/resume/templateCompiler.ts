import { pageSettings } from './templates';
import { jakesLatex } from './jakesLatex';
import type { StructuredResume } from '../../types/resume';

let cached: { source: string; result: Promise<Blob> } | undefined;
export function compileTemplate(data: StructuredResume, draftHints = false, interactive = draftHints): Promise<Blob> {
  const source = jakesLatex(data, draftHints, interactive);
  if (cached?.source === source) return cached.result;
  const root = new URL(import.meta.env.BASE_URL + 'resume-tex/', location.origin);
  const result = new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL('swiftlatexpdftex.js', root));
    const timeout = window.setTimeout(() => fail(), 60000);
    function close() {
      clearTimeout(timeout);
      worker.terminate();
    }
    function fail() {
      close();
      reject(new Error('The template could not render this revision. Check the text and try again.'));
    }
    worker.onerror = fail;
    worker.onmessage = ({ data: message }) => {
      if (!message.cmd && message.result === 'ok') {
        worker.postMessage({ cmd: 'settexliveurl', url: root.href });
        worker.postMessage({ cmd: 'writefile', url: 'main.tex', src: source });
        worker.postMessage({ cmd: 'compilelatex' });
      } else if (message.cmd === 'compile') {
        if (message.result !== 'ok' || !message.pdf) return fail();
        close();
        resolve(new Blob([message.pdf], { type: 'application/pdf' }));
      }
    };
  });
  cached = { source, result };
  result.catch(() => { if (cached?.result === result) cached = undefined; });
  return result;
}

// The generic jsPDF estimate cannot measure the table, header or skill rows.
// Try the actual export (no editor prompts) and keep a readable lower bound.
export async function fitCompiledResume(data: StructuredResume, signal: AbortSignal) {
  const style = pageSettings(data.pageStyle!);
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const compact = { ...style, margin: Math.min(26.25, style.margin), leading: 1.2,
    sectionSpacing: Math.min(.3, style.sectionSpacing ?? .45) };
  const steps = [data, { ...data, pageStyle: compact }];
  for (let size = Math.ceil(style.bodySize) - 1; size >= 10; size--) {
    steps.push({ ...data, pageStyle: { ...compact, bodySize: size } });
  }
  for (const step of steps) {
    signal.throwIfAborted();
    const blob = await compileTemplate(step);
    const pdf = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise;
    try {
      if (pdf.numPages === 1) return step;
    } finally { await pdf.destroy(); }
  }
  return null;
}
