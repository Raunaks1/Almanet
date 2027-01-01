import { pageSettings } from './templates';
import { jakesLatex } from './jakesLatex';
import type { StructuredResume } from '../../types/resume';

// Keep one initialized worker so edits can reuse its downloaded TeX files.
let packageLoad: Promise<[string, string][] | undefined> | undefined;
export function preloadTemplatePackages() {
  const root = new URL(import.meta.env.BASE_URL + 'resume-tex/', location.origin);
  packageLoad ??= (async () => {
    const response = await fetch(new URL('packages.json.gz', root));
    if (!response.ok || !response.body) throw new Error('Package download failed');
    const decoded = response.body.pipeThrough(new DecompressionStream('gzip'));
    return await new Response(decoded).json() as [string, string][];
  })().catch(() => {
    packageLoad = undefined;
    return undefined; // The worker can still fetch individual package files.
  });
  return packageLoad;
}

let idleWorker: Worker | undefined;
let idleTimer: number | undefined;
let cached: { source: string; result: Promise<Blob> } | undefined;
export function compileTemplate(data: StructuredResume, draftHints = false, interactive = draftHints): Promise<Blob> {
  const source = jakesLatex(data, draftHints, interactive);
  if (cached?.source === source) return cached.result;
  const root = new URL(import.meta.env.BASE_URL + 'resume-tex/', location.origin);
  const result = new Promise<Blob>((resolve, reject) => {
    const warm = idleWorker;
    idleWorker = undefined;
    clearTimeout(idleTimer);
    const worker = warm ?? new Worker(new URL('swiftlatexpdftex.js', root));
    const packages = warm ? undefined : preloadTemplatePackages();
    const timeout = window.setTimeout(() => fail(), 60000);
    function close() {
      clearTimeout(timeout);
      worker.terminate();
    }
    function fail() {
      close();
      reject(new Error('The template could not render this revision. Check the text and try again.'));
    }
    function render() {
      worker.postMessage({ cmd: 'writefile', url: 'main.tex', src: source });
      worker.postMessage({ cmd: 'compilelatex' });
    }
    worker.onerror = fail;
    worker.onmessage = async ({ data: message }) => {
      if (!message.cmd && message.result === 'ok') {
        const files = await packages;
        if (files) worker.postMessage({ cmd: 'loadpackages', files });
        worker.postMessage({ cmd: 'settexliveurl', url: root.href });
        render();
      } else if (message.cmd === 'compile') {
        if (message.result !== 'ok' || !message.pdf) return fail();
        clearTimeout(timeout);
        idleWorker?.terminate();
        clearTimeout(idleTimer);
        worker.onmessage = null;
        worker.onerror = null;
        idleWorker = worker;
        idleTimer = window.setTimeout(() => {
          idleWorker?.terminate();
          idleWorker = undefined;
        }, 60000);
        resolve(new Blob([message.pdf], { type: 'application/pdf' }));
      }
    };
    if (warm) {
      worker.postMessage({ cmd: 'flushcache' }); // Clear document files, preserve the TeX package cache.
      render();
    }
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
