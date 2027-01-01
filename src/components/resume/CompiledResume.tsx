import { useEffect, useRef, useState } from 'react';
import type { StructuredResume } from '../../types/resume';
import { supportsPaperFields, usesOriginalTemplate } from '../../lib/resume/originals';
import { pageSettings } from '../../lib/resume/templates';
import { compileTemplate } from '../../lib/resume/templateCompiler';
import { compiledRegions } from './workspaceModel';
import type { CompiledMarker, Target } from './workspaceModel';
import { PaperFields } from './PaperFields';
import type { PaperEditing } from './PaperFields';
import { paperRegions } from './paperRegions';
import type { FieldPoint, FieldRegion } from './paperRegions';
import s from './ResumeWorkspace.module.css';

export function CompiledResume({ data, draftHints = false, edit, editing }: { editing?: PaperEditing; data: StructuredResume; draftHints?: boolean; edit?: (target: Target) => void }) {
  return <TemplatePreview key={data.pageStyle?.templateId} data={data} draftHints={draftHints} edit={edit} editing={editing} />;
}

function TemplatePreview({ data, draftHints, edit, editing }: Parameters<typeof CompiledResume>[0]) {
  const [rendered, setRendered] = useState(false);
  const templateId = data.pageStyle?.templateId;
  const showSample = !rendered && usesOriginalTemplate(templateId);
  const interactive = !!edit;
  const inline = supportsPaperFields(data.pageStyle?.templateId) && !!editing;
  const [regions, setRegions] = useState<FieldRegion[]>([]);
  const started = useRef(false);
  const host = useRef<HTMLDivElement>(null);
  const onEdit = useRef(edit);
  const [renderWidth, setRenderWidth] = useState(0);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => {
      const width = Math.ceil(entries[0].contentRect.width);
      if (width > 0) setRenderWidth(width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const [status, setStatus] = useState('Updating preview…');
  const [retry, setRetry] = useState(0);
  useEffect(() => { onEdit.current = edit; }, [edit]);
  useEffect(() => {
    if (!renderWidth) return;
    let current = true;
    setStatus('Updating preview…');
    if (host.current) host.current.inert = true;
    async function update() {
      started.current = true;
      const [blob, pdfjs, worker] = await Promise.all([compileTemplate(data, draftHints, interactive), import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
      if (!current) return;
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const pdf = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise;
      try {
        const points = new Map<string, FieldPoint>();
        const markers = new Map<number, CompiledMarker[]>();
        const destinations = await pdf.getDestinations();
        const end = destinations['content-end'];
        const endPage = end && await pdf.getPageIndex(end[0]) + 1;
        for (const [name, dest] of Object.entries(destinations)) {
          if (inline && name.startsWith('field-')) {
            points.set(name, { page: await pdf.getPageIndex(dest[0]) + 1, x: dest[2], y: dest[3] });
            continue;
          }
          const match = /^edit-([\w-]+)(?::(-?\d+))?$/.exec(name);
          if (!match || typeof dest[3] !== 'number') continue;
          const page = await pdf.getPageIndex(dest[0]) + 1;
          const list = markers.get(page) ?? [];
          list.push({ key: match[1], index: match[2] === undefined ? undefined : Number(match[2]), x: dest[2], y: dest[3] });
          markers.set(page, list);
        }
        const pages = document.createDocumentFragment();
        let continuation: Target | undefined;
        let nextRegions: FieldRegion[] = [];
        for (let i = 1; i <= pdf.numPages && current; i++) {
          const page = await pdf.getPage(i);
          if (i === 1 && inline && data.pageStyle) {
            nextRegions = paperRegions(points, page.view[2], page.view[3], pageSettings(data.pageStyle));
          }
          const nativeWidth = page.getViewport({ scale: 1 }).width;
          const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
          const view = page.getViewport({ scale: renderWidth * pixelRatio / nativeWidth });
          const sheet = document.createElement('div');
          sheet.style.cssText = 'position:relative;margin-bottom:12px;background:white';
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(view.width);
          canvas.height = Math.ceil(view.height);
          canvas.style.cssText = 'display:block;width:100%;height:auto';
          canvas.setAttribute('aria-label', 'Resume page ' + i);
          sheet.append(canvas);
          await page.render({ canvas, viewport: view }).promise;
          const entries = (markers.get(i) ?? []).sort((a, b) => b.y - a.y || a.x - b.x);
          if (continuation && (!entries.length || entries[0].y < page.view[3] - 35)) {
            entries.unshift({ ...continuation, x: 0, y: page.view[3] - 25 });
          }
          continuation = entries.at(-1);
          compiledRegions(entries, page.view[3], i === endPage ? end[3] : undefined).forEach(({ target, top, height, left, width }) => {
            if (!onEdit.current) return;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = s.region;
            button.style.cssText = 'left:' + left + '%;width:' + width + '%;top:' + top + '%;height:' + height + '%';
            const entryLabel = target.index === undefined ? '' : target.index === -1 ? ' general' : ' entry ' + (target.index + 1);
            button.setAttribute('aria-label', 'Edit ' + target.key + entryLabel);
            button.onclick = () => onEdit.current?.(target);
            sheet.append(button);
          });
          pages.append(sheet);
        }
        if (current && host.current) {
          setRendered(true);
          setRegions(nextRegions);
          host.current.replaceChildren(pages);
          host.current.inert = false;
          setStatus(pdf.numPages === 1 ? '1 page' : pdf.numPages + ' pages');
        }
      } finally { await pdf.destroy(); }
    }
    const timer = window.setTimeout(() => update().catch(() => { if (current) setStatus('Preview unavailable'); }), started.current ? 120 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [inline, data, draftHints, interactive, retry, renderWidth]);
  return <>
    <small role="status">{showSample ? `Template sample · ${status}` : status}</small>
    {status === 'Preview unavailable' && <button onClick={() => setRetry(retry + 1)}>Retry preview</button>}
    <div className={inline ? s.livePaper : undefined}>
      {showSample && <img src={import.meta.env.BASE_URL + 'resume-tex/' + templateId + '.png'} width="100%" alt="Selected résumé template sample" />}
      <div ref={host} />
      {inline && editing && edit && <PaperFields data={data} regions={regions} editing={editing} openForm={edit} />}
    </div>
  </>;
}
