import { supportsPaperFields, usesOriginalTemplate } from '../../lib/resume/originals';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FileText, Minus, Pencil, Plus, Scan } from 'lucide-react';
import type { PaperLine } from '../../lib/resume/pdfExport';
import type { PaperEditing } from './PaperFields';
import { CompiledResume } from './CompiledResume';
import { ResumePreview } from './ResumePreview';
import { ResumeOriginalPreview } from './ResumeOriginalPreview';
import type { LayoutProps } from './ResumeEditorLayout';
import type { CardSection, Target } from './workspaceModel';
import { interactiveLayout, sameTarget } from './workspaceModel';
import s from './ResumeWorkspace.module.css';

interface Props extends Pick<LayoutProps, 'createdResume' | 'data' | 'resumeName' | 'filePath' | 'mimeType' | 'previewMode' | 'setPreviewMode'> {
  cards: CardSection[];
  active?: Target;
  hover?: Target;
  edit: (target: Target) => void;
  canvas: boolean;
  editing: PaperEditing;
}

function regions(page: PaperLine[], targets: Map<PaperLine, Target>) {
  const bounds: { target: Target; top: number; bottom: number; left: number; width: number }[] = [];
  for (const line of page) {
    const target = targets.get(line);
    if (!target) continue;
    const left = line.regionX ?? 0;
    const width = line.regionWidth ?? 0;
    const last = bounds.at(-1);
    const sameColumn = last?.left === left && last?.width === width;
    const top = line.y - line.size;
    const bottom = line.y + line.size * .32;
    if (last && sameColumn && sameTarget(last.target, target)) last.bottom = Math.max(last.bottom, bottom);
    else {
      const edge = last && sameColumn ? (last.bottom + top) / 2 : top - 3;
      if (last && sameColumn) last.bottom = Math.min(last.bottom + 4, edge);
      bounds.push({ target, top: Math.max(top - 4, edge), bottom, left, width });
    }
  }
  return bounds;
}

export function WorkspaceDocument({ createdResume, data, cards, resumeName, filePath, mimeType, previewMode, setPreviewMode, active, hover, edit, canvas, editing }: Props) {
  // The compiled PDF already supplies its exact page count and edit regions.
  const preview = useMemo(() => usesOriginalTemplate(data.pageStyle?.templateId)
    ? null : interactiveLayout(data, cards), [data, cards]);
  const [zoom, setZoom] = useState(100);
  const scroll = useRef<HTMLDivElement>(null);
  const original = previewMode === 'original';
  const count = preview?.layout.pages.length;
  // Jump once when the selected entry changes, never during typing or manual scrolling.
  useLayoutEffect(() => {
    if (original) return;
    const frame = requestAnimationFrame(() => {
      const container = scroll.current;
      const selection = container?.querySelector('[data-editing]');
      if (!container || !selection) return;
      const bounds = container.getBoundingClientRect();
      const entry = selection.getBoundingClientRect();
      if (entry.top < bounds.top || entry.height > bounds.height) container.scrollTop += entry.top - bounds.top - 24;
      else if (entry.bottom > bounds.bottom) container.scrollTop += entry.bottom - bounds.bottom + 24;
    });
    return () => cancelAnimationFrame(frame);
  }, [active?.key, active?.index, canvas, original]);
  return <section className={s.document} aria-label="Resume document">
    <div className={s.paperBar}>
      <div className={s.sources} role="group" aria-label="Document source">
        <button aria-pressed={!original} onClick={() => setPreviewMode('optimised')}>Edited</button>
        {filePath && <button aria-pressed={original} onClick={() => setPreviewMode('original')}>Original</button>}
      </div>
      {!original && <>
        {preview && <small><FileText size={14} />{count === 1 ? '1 page' : count + ' pages'}</small>}
        <div className={s.zoom}>
          <button title="Zoom out" aria-label="Zoom out" disabled={zoom <= 60} onClick={() => setZoom(zoom - 10)}><Minus size={16} /></button>
          <button title="Fit width" aria-label="Fit width" onClick={() => setZoom(100)}>{zoom}%</button>
          <button title="Zoom in" aria-label="Zoom in" disabled={zoom >= 220} onClick={() => setZoom(zoom + 10)}><Plus size={16} /></button>
          <button title="Fit page width" aria-label="Reset zoom" onClick={() => setZoom(100)}><Scan size={16} /></button>
        </div>
      </>}
    </div>
    {original ? <ResumeOriginalPreview filePath={filePath} fileName={resumeName} mimeType={mimeType} /> :
      <div ref={scroll} className={s.paperScroll} tabIndex={0} aria-label="Scroll resume pages">
        <div className={s.paper} style={{ width: zoom + '%', maxWidth: 8.5 * zoom }}>
          {!preview ? <CompiledResume data={data} draftHints={createdResume} edit={edit} editing={editing} /> : <ResumePreview data={data} layout={preview.layout} overlay={page =>
            regions(page, preview.targets).map(({ target, top, bottom, left, width }, i) => {
              const { height, width: paperWidth } = preview.layout;
              const card = cards.find(c => c.key === target.key)!;
              const entry = card.rows.find(r => r.index === target.index);
              const title = target.index === undefined ? card.title + ' heading' :
                card.kind === 'summary' ? 'summary' : entry?.title || card.title;
              const selected = sameTarget(target, active);
              return <button className={s.region} key={i} data-editing={selected ? '' : undefined}
                data-hover={sameTarget(target, hover) ? '' : undefined}
                aria-label={'Edit ' + title + ' on document'}
                style={{ top: (100 * top / height) + '%', height: (100 * (bottom - top) / height) + '%', left: (100 * left / paperWidth) + '%', width: (100 * width / paperWidth) + '%', right: 'auto' }}
                onClick={() => edit(target)}>
                <span><Pencil size={13} /></span>
              </button>;
            })} />}
        </div>
        <p className={s.hint}>{supportsPaperFields(data.pageStyle?.templateId)
          ? 'Select a field to type directly. Use the panel icon or F2 to open its form.'
          : 'Select a section or entry on the page to edit it.'}</p>
      </div>}
  </section>;
}

