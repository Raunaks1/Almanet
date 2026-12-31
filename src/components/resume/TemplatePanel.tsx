import { usesGuidedLayout, usesOriginalTemplate } from '../../lib/resume/originals';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, RotateCcw, X, Search, ChevronUp, ChevronDown } from 'lucide-react';
import { DEFAULT_RESUME_PAGE, emptyStructuredResume } from '../../types/resume';
import type { ResumePageStyle, StructuredResume } from '../../types/resume';
import { fitResume, layoutResume } from '../../lib/resume/pdfExport';
import { ResumePreview } from './ResumePreview';
import s from './TemplatePanel.module.css';

const samplePdfs: Record<string, string | undefined> = {
  bulky: import.meta.env.BASE_URL + 'resume-tex/bulky.pdf',
  jakes: import.meta.env.BASE_URL + 'resume-tex/jakes.pdf',
  'iitm-compact': import.meta.env.BASE_URL + 'resume-tex/iitm-compact.pdf',
  'iitm-research': 'https://www.overleaf.com/latex/templates/iit-madras-resume-template-2-page/mvnnrbhhkmhs.pdf',
  mnit: 'https://www.overleaf.com/latex/templates/mnit-jaipur-resume-template/tvpksfpqhtvj.pdf',
};

import { applyResumeTemplate, resumeTemplates, templateDesign } from '../../lib/resume/templates';
import { sectionOrder } from '../../lib/resume/structuredResumeParser';
import { move, toggle } from '../../lib/resume/editorModel';
import type { ResumeTemplate } from '../../lib/resume/templates';

const galleryTemplates = resumeTemplates.filter(t => usesOriginalTemplate(t.id) || (!t.source && !t.id.endsWith('-style')));

const categories = ['All', 'ATS-friendly', 'College', 'Technical', 'Professional', 'Low content', 'Medium content', 'High content'] as const;

const sample: StructuredResume = {
  ...emptyStructuredResume(),
  personalInfo: { name: 'Alex Morgan', headline: 'Software engineer', email: 'alex@example.com', phone: '', links: [] },
  summary: 'Builds accessible products and dependable software for small teams.',
  experience: [{ id: 'sample-work', title: 'Software engineer', company: 'Example Studio', dates: '2023 – Present', bullets: ['Built reusable components for customer tools.', 'Improved the reliability of release workflows.'] }],
  education: [{ id: 'sample-education', institution: 'Example University', degree: 'BSc Computer Science', dates: '2019 – 2023', details: '' }],
  projects: [{ id: 'sample-project', title: 'Community portal', tech: 'React, TypeScript', dates: '2023', bullets: ['Designed a searchable directory for a student group.'] }],
  skills: ['React', 'TypeScript', 'SQL', 'Accessibility'],
};

function TemplateGallery({ selected, select, close }: { selected?: string; select: (template: ResumeTemplate) => void; close: () => void }) {
  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState<ResumeTemplate>();
  const previews = useMemo(() => new Map(galleryTemplates.filter(t => !usesOriginalTemplate(t.id)).map(template => {
    const layout = layoutResume(applyResumeTemplate(sample, template));
    return [template.id, { ...layout, pages: layout.pages.slice(0, 1) }] as const;
  })), []);
  const filtered = galleryTemplates.filter(item => (category === 'All' || item.density === category || item.categories.some(value => value === category)) &&
    [item.name, item.description, item.source?.author].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return <div className={s.gallery}>
    <header className={s.galleryHeader}><div><h2>Choose a template</h2><p>Pick a format for your resume.</p></div><button type="button" aria-label="Close template gallery" onClick={close}><X size={22} /></button></header>
    <label className={s.search}><Search size={18}/><input placeholder="Search templates" aria-label="Search templates" value={search} onChange={e => setSearch(e.target.value)} /></label>
    <div className={s.filters} role="group" aria-label="Template categories">{categories.map(item => <button key={item} type="button" aria-pressed={category === item} onClick={() => { setCategory(item); setDetail(undefined); }}>{item}</button>)}</div>
    {detail ? <div className={s.detail}>
      <div className={s.largePreview}>{usesOriginalTemplate(detail.id) ? <img src={import.meta.env.BASE_URL + 'resume-tex/' + detail.id + '.png'} width="100%" alt="" /> : <ResumePreview data={sample} layout={previews.get(detail.id)} />}</div>
      <div><button type="button" onClick={() => setDetail(undefined)}>Back to templates</button><h3>{detail.name}</h3><p>{detail.description}</p><p>{detail.density}</p>
        {detail.source ? <p>{usesGuidedLayout(detail.id) ? 'Almanet adaptation of the template by ' : usesOriginalTemplate(detail.id) ? 'Original template by ' : 'Browser adaptation of the layout by '}{detail.source.author}. <a href={detail.source.url} target="_blank" rel="noreferrer">Original source</a> · {detail.source.license}</p> : <p>Original Almanet layout.</p>}
        {samplePdfs[detail.id] && <p><a href={samplePdfs[detail.id]} target="_blank" rel="noreferrer">View sample PDF</a></p>}
        <button className={s.continue} type="button" onClick={() => select(detail)}>Use template</button></div>
    </div> : <div className={s.catalog} aria-label="Resume templates">
      {filtered.map(item => <div className={s.tile} key={item.id}>
        <button type="button" className={s.card} aria-pressed={selected === item.id} onClick={() => select(item)}>
          <span className={s.thumbnail} aria-hidden="true">{usesOriginalTemplate(item.id) ? <img src={import.meta.env.BASE_URL + 'resume-tex/' + item.id + '.png'} width="100%" alt="" /> : <ResumePreview data={sample} layout={previews.get(item.id)} />}</span>
          <span className={s.caption}><strong>{item.name}</strong>{selected === item.id && <Check size={16} aria-hidden="true" />}</span>
          <small>{item.description}</small>
        </button><button className={s.detailsButton} type="button" onClick={() => setDetail(item)} aria-label={'Preview ' + item.name}>Preview & details</button>
      </div>)}
      {!filtered.length && <p role="status">No matching templates.</p>}
    </div>}
  </div>;
}

export function TemplatePanel({ data, change, editContent, autoContinue }: {
  data: StructuredResume;
  change: (next: StructuredResume) => void;
  editContent?: () => void;
  autoContinue?: boolean;
}) {
  const style: ResumePageStyle = data.pageStyle ?? DEFAULT_RESUME_PAGE;
  const [notice, setNotice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const [galleryOpen, setGalleryOpen] = useState(!!autoContinue);
  useEffect(() => { if (galleryOpen && !dialog.current?.open) dialog.current?.showModal(); }, [galleryOpen]);
  const bulky = style.templateId === 'bulky';
  const adjustable = bulky || !usesOriginalTemplate(style.templateId);
  const pageCount = useMemo(() => adjustable && !bulky ? layoutResume(data).pages.length : undefined, [data, adjustable, bulky]);
  const fitting = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setBusy(false);
    return () => fitting.current?.abort();
  }, [data]);
  async function fit() {
    const request = new AbortController();
    fitting.current = request;
    setBusy(true);
    try {
      const next = bulky ? await (await import('../../lib/resume/templateCompiler')).fitBulkyResume(data, request.signal) : fitResume(data);
      if (request.signal.aborted) return;
      if (next && next !== data) change(next);
      setNotice(next === data ? 'The PDF already fits one page.' : next ? 'Adjusted to fit one page.' : 'This resume needs multiple pages at a readable text size.');
    } catch {
      if (!request.signal.aborted) setNotice('Could not check the PDF. Please retry.');
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }
  const selected = resumeTemplates.find(item => item.id === style.templateId) ??
    (style.templateId ? undefined : resumeTemplates.find(item => item.id === style.template));
  const order = sectionOrder(data);
  function choose(template: ResumeTemplate) {
    setNotice('');
    change(applyResumeTemplate(data, template));
    dialog.current?.close();
    if (autoContinue) editContent?.();
  }
  function patch(values: Partial<ResumePageStyle>) {
    setNotice('');
    change({ ...data, pageStyle: { ...style, ...values } });
  }
  return <div className={s.panel}>
    <header><h2>Customize template</h2><p>Choose a design and adjust the page to suit your resume.</p></header>
    <div className={s.currentTemplate}>
      <div><strong>{selected?.name ?? 'Custom layout'}</strong><p>{galleryTemplates.length} free templates</p></div>
      <button type="button" onClick={() => setGalleryOpen(true)}>Choose a template</button>
    </div>
    <dialog ref={dialog} className={s.dialog} aria-label="Choose a resume template" onClose={() => setGalleryOpen(false)} onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      {galleryOpen && <TemplateGallery selected={selected?.id} select={choose} close={() => dialog.current?.close()} />}
    </dialog>
    <section className={s.settings} aria-label="Page settings">
      <div className={s.heading}><h2>Page settings</h2><button type="button" onClick={() => { setNotice(''); change({ ...data, pageStyle: { ...(selected?.style ?? DEFAULT_RESUME_PAGE) } }); }}><RotateCcw size={15} />Reset</button></div>
      <label>Typeface<select value={style.family} onChange={e => patch({ family: e.target.value as ResumePageStyle['family'] })}>
        <option value="sans-serif">{usesOriginalTemplate(selected?.id) ? 'Computer Modern Sans' : 'Helvetica'}</option><option value="serif">{usesOriginalTemplate(selected?.id) ? 'Computer Modern Roman' : 'Times'}</option>
      </select></label>
      {adjustable && <><label>Paper size<select value={style.width === 612 && style.height === 792 ? 'letter' : style.width === 595.28 && style.height === 841.89 ? 'a4' : 'source'}
        onChange={e => patch(e.target.value === 'a4' ? { width: 595.28, height: 841.89 } : { width: 612, height: 792 })}>
        <option value="source" disabled>Imported dimensions</option><option value="a4">A4</option><option value="letter">US Letter</option>
      </select></label>
      <label>Text size <output>{style.bodySize} pt</output><input type="range" min="10" max="14" step="0.5" value={style.bodySize} onChange={e => patch({ bodySize: +e.target.value })} /></label>
      <label>Line spacing <output>{style.leading ?? 1.34}</output><input type="range" min="1.2" max="1.7" step="0.01" value={style.leading ?? 1.34} onChange={e => patch({ leading: +e.target.value })} /></label>
      <label>Margins <output>{style.margin} pt</output><input type="range" min={bulky ? 24 : 28} step={bulky ? .25 : 1} max="72" value={style.margin} onChange={e => patch({ margin: +e.target.value })} /></label>
      </>}
      <label>Accent colour <input type="color" value={style.accent ?? templateDesign(style).accent} onChange={e => patch({ accent: e.target.value })} /></label>
      {adjustable && <><label>Section spacing <output>{style.sectionSpacing ?? .45}</output><input type="range" min="0.2" max="1.4" step=".05" value={style.sectionSpacing ?? .45} onChange={e => patch({ sectionSpacing: +e.target.value })} /></label>
      <button type="button" className={s.fit} disabled={busy || pageCount === 1} onClick={fit}>Fit to one page</button>
      <small role="status">{busy ? 'Checking page count…' : notice || (bulky ? 'Fit uses the exported PDF without editing prompts.' :
        pageCount + (pageCount === 1 ? ' page' : ' pages') + ' · Changes appear in the document preview.')}</small></>}
    </section>
    <section className={s.settings}><h2>Section order</h2>{order.map((item, i) => <div className={s.orderRow} key={item.kind === 'extra' ? item.id : item.kind}><span>{item.title}</span><button type="button" aria-pressed={item.kind === 'extra' ? !data.customSections?.find(section => section.id === item.id)?.hidden : !data.hiddenSections?.includes(item.kind)} onClick={() => change(item.kind === 'extra' ? { ...data, customSections: data.customSections?.map(section => section.id === item.id ? { ...section, hidden: !section.hidden } : section) } : { ...data, hiddenSections: toggle(data.hiddenSections, item.kind) })}> { (item.kind === 'extra' ? data.customSections?.find(section => section.id === item.id)?.hidden : data.hiddenSections?.includes(item.kind)) ? 'Show' : 'Hide' }</button><button type="button" disabled={i === 0} aria-label={'Move ' + item.title + ' up'} onClick={() => change({ ...data, sectionOrder: move(order, i, i - 1) })}><ChevronUp size={16}/></button><button type="button" disabled={i === order.length - 1} aria-label={'Move ' + item.title + ' down'} onClick={() => change({ ...data, sectionOrder: move(order, i, i + 1) })}><ChevronDown size={16}/></button></div>)}</section>
    {editContent && <button type="button" className={s.continue} onClick={editContent}>Continue to edit content</button>}
  </div>;
}
