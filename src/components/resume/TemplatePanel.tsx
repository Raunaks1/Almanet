import { useMemo, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { DEFAULT_RESUME_PAGE, emptyStructuredResume } from '../../types/resume';
import type { ResumePageStyle, StructuredResume } from '../../types/resume';
import { fitResume, layoutResume } from '../../lib/resume/pdfExport';
import { ResumePreview } from './ResumePreview';
import s from './TemplatePanel.module.css';

// Original Almanet presets, rendered by the same layout engine as PDF exports.
const presets: { name: string; description: string; style: ResumePageStyle }[] = [
  { name: 'Classic', description: 'Centred · single column', style: { ...DEFAULT_RESUME_PAGE, template: 'classic', family: 'serif' } },
  { name: 'Compact technical', description: 'Dense · single column', style: { ...DEFAULT_RESUME_PAGE, template: 'classic', family: 'serif', margin: 32, bodySize: 10, leading: 1.2 } },
  { name: 'Studio', description: 'Blue headings · left aligned', style: { ...DEFAULT_RESUME_PAGE, template: 'studio' } },
  { name: 'Minimal', description: 'Sans serif · spacious', style: { ...DEFAULT_RESUME_PAGE, template: 'classic', margin: 56, leading: 1.5 } },
];

const sample: StructuredResume = {
  ...emptyStructuredResume(),
  personalInfo: { name: 'Alex Morgan', headline: 'Software engineer', email: 'alex@example.com', phone: '', links: [] },
  summary: 'Builds accessible products and dependable software for small teams.',
  experience: [{ id: 'sample-work', title: 'Software engineer', company: 'Example Studio', dates: '2023 – Present', bullets: ['Built reusable components for customer tools.', 'Improved the reliability of release workflows.'] }],
  education: [{ id: 'sample-education', institution: 'Example University', degree: 'BSc Computer Science', dates: '2019 – 2023', details: '' }],
  projects: [{ id: 'sample-project', title: 'Community portal', tech: 'React, TypeScript', dates: '2023', bullets: ['Designed a searchable directory for a student group.'] }],
  skills: ['React', 'TypeScript', 'SQL', 'Accessibility'],
};

function sameStyle(a: ResumePageStyle, b: ResumePageStyle) {
  return (a.template ?? 'classic') === (b.template ?? 'classic') && a.family === b.family &&
    a.bodySize === b.bodySize && a.margin === b.margin && (a.leading ?? 1.34) === (b.leading ?? 1.34) &&
    a.width === b.width && a.height === b.height;
}

export function TemplatePanel({ data, change, editContent, autoContinue }: {
  data: StructuredResume;
  change: (next: StructuredResume) => void;
  editContent: () => void;
  autoContinue?: boolean;
}) {
  const style: ResumePageStyle = data.pageStyle ?? DEFAULT_RESUME_PAGE;
  const [notice, setNotice] = useState('');
  const thumbnails = useMemo(() => presets.map(preset => layoutResume({ ...sample, pageStyle: preset.style })), []);
  const pageCount = useMemo(() => layoutResume(data).pages.length, [data]);
  const selected = presets.find(preset => sameStyle(preset.style, style));
  function patch(values: Partial<ResumePageStyle>) {
    setNotice('');
    change({ ...data, pageStyle: { ...style, ...values } });
  }
  return <div className={s.panel}>
    <header><h2>Customize template</h2><p>Choose a design and adjust the page to suit your resume.</p></header>
    <div className={s.catalog} aria-label="Resume templates">
      {presets.map((preset, index) => <button type="button" key={preset.name} className={s.card}
        aria-pressed={selected === preset} onClick={() => { patch({ leading: 1.34, ...preset.style }); if (autoContinue) editContent(); }}>
        <span className={s.thumbnail} aria-hidden="true"><ResumePreview data={sample} layout={thumbnails[index]} /></span>
        <span className={s.caption}><strong>{preset.name}</strong>{selected === preset && <Check size={16} aria-hidden="true" />}</span>
        <small>{preset.description}</small>
      </button>)}
    </div>
    <section className={s.settings} aria-label="Page settings">
      <div className={s.heading}><h2>Page settings</h2><button type="button" onClick={() => patch({ ...DEFAULT_RESUME_PAGE, template: 'classic', leading: 1.34 })}><RotateCcw size={15} />Reset</button></div>
      <label>Typeface<select value={style.family} onChange={e => patch({ family: e.target.value as ResumePageStyle['family'] })}>
        <option value="sans-serif">Helvetica</option><option value="serif">Times</option>
      </select></label>
      <label>Paper size<select value={style.width === 612 && style.height === 792 ? 'letter' : style.width === 595.28 && style.height === 841.89 ? 'a4' : 'source'}
        onChange={e => patch(e.target.value === 'a4' ? { width: 595.28, height: 841.89 } : { width: 612, height: 792 })}>
        <option value="source" disabled>Imported dimensions</option><option value="a4">A4</option><option value="letter">US Letter</option>
      </select></label>
      <label>Text size <output>{style.bodySize} pt</output><input type="range" min="10" max="14" step="0.5" value={style.bodySize} onChange={e => patch({ bodySize: +e.target.value })} /></label>
      <label>Line spacing <output>{style.leading ?? 1.34}</output><input type="range" min="1.2" max="1.7" step="0.01" value={style.leading ?? 1.34} onChange={e => patch({ leading: +e.target.value })} /></label>
      <label>Margins <output>{style.margin} pt</output><input type="range" min="28" max="72" value={style.margin} onChange={e => patch({ margin: +e.target.value })} /></label>
      <button type="button" className={s.fit} disabled={pageCount === 1} onClick={() => {
        const next = fitResume(data);
        if (next) change(next);
        setNotice(next ? 'Adjusted to fit one page.' : 'This resume needs multiple pages at a readable text size.');
      }}>Fit to one page</button>
      <small role="status">{notice || `${pageCount} ${pageCount === 1 ? 'page' : 'pages'} · Changes appear in the document preview.`}</small>
    </section>
    <button type="button" className={s.continue} onClick={editContent}>Continue to edit content</button>
  </div>;
}
