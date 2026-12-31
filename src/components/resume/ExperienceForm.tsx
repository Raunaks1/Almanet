import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { ResumeExperience } from '../../types/resume';
import { DatePicker } from './DatePicker';
import { months } from './resumeMonths';
import { RichDescriptionEditor as Description } from './RichDescriptionEditor';
import s from './ExperienceForm.module.css';
import { employment, workplaces } from './employmentTypes';

const suggestedTools = ['React', 'Node.js', 'Express', 'MongoDB', 'Tailwind CSS'];
export function ExperienceForm({ entry, patch }: {
  entry: ResumeExperience; patch: (values: Partial<ResumeExperience>) => void;
}) {
  const notes = entry.notes ?? [];
  const labels = ['Employment type', 'Location type'];
  const lists = [employment, workplaces];
  const selected = labels.map((label, i) => notes.findIndex(line => lists[i].some(value => line === label + ': ' + value)));
  const otherNotes = notes.filter((_, i) => !selected.includes(i));
  function typeField(index: number) {
    const label = labels[index];
    const position = selected[index];
    return <label>{label}<select value={position < 0 ? '' : notes[position].slice(label.length + 2)}
      onChange={e => {
        const value = e.target.value;
        const line = label + ': ' + value;
        if (!value) patch({ notes: notes.filter((_, i) => i !== position) });
        else patch({ notes: position < 0 ? [...notes, line] : notes.with(position, line) });
      }}><option value="">Select type</option>{lists[index].map(value => <option key={value}>{value}</option>)}</select></label>;
  }

  const [start = '', end = ''] = entry.dates.split(/\s+[–—-]\s+/);
  const fitsPicker = (value: string) => !value || months.includes(value) || /^\d{4}$/.test(value) ||
    months.some(m => value.startsWith(m + ' ') && /^\d{4}$/.test(value.slice(4)));
  const [manual, setManual] = useState(() => !fitsPicker(start) || !(fitsPicker(end) || end === 'Present'));
  const ongoing = entry.current ?? end === 'Present';
  const dates = (from: string, to: string) => patch({ dates: from + (to ? ' – ' + to : '') });
  const tech = entry.tech ?? '';
  const tools = tech.toLowerCase().split(/[,;\n]/).map(value => value.trim());
  const blank = ![entry.title, entry.company, entry.location, entry.dates, tech, ...notes, ...entry.bullets].some(value => value?.trim());
  return <div className={s.panel}>
    {blank && <button className={s.sample} type="button" onClick={() => patch({
      title: 'Product engineering intern', company: 'Example Studio', location: 'Pune, India',
      notes: ['Employment type: Internship', 'Location type: Hybrid'], dates: 'Jun 2025 – Aug 2025',
      tech: 'React, TypeScript', bullets: ['Built a searchable help centre and tested the new navigation with five support specialists.'],
    })}>Fill with sample details</button>}
    <fieldset className={s.group}><legend>Role details</legend>
      <div className={s.grid}>
        <label>Job title<input value={entry.title} placeholder="e.g. Software engineer" onChange={e => patch({ title: e.target.value })} /></label>
        {typeField(0)}
        <label>Company<input value={entry.company} placeholder="Company name" onChange={e => patch({ company: e.target.value })} /></label>
        <label>Location<input value={entry.location ?? ''} placeholder="City, region" onChange={e => patch({ location: e.target.value })} /></label>
        {typeField(1)}
      </div>
    </fieldset>
    <fieldset className={s.group}><legend>Employment dates</legend>
      {manual ? <label>Date range<input value={entry.dates} onChange={e => patch({ dates: e.target.value })} /></label>
        : <div className={s.grid}>
          <DatePicker label="Start date" value={start} change={value => dates(value, end)} />
          <DatePicker label="End date" value={end === 'Present' ? '' : end} disabled={ongoing} change={value => dates(start, value)} />
        </div>}
      <div className={s.options}>
        <label><input type="checkbox" checked={ongoing} onChange={e => patch({ current: e.target.checked,
          ...(end === 'Present' && !e.target.checked ? { dates: start } : {}) })} />Current role</label>
        <label><input type="checkbox" checked={!!entry.yearsOnly} onChange={e => patch({ yearsOnly: e.target.checked })} />Show years only</label>
      </div>
      <button type="button" disabled={manual && !(fitsPicker(start) && (fitsPicker(end) || end === 'Present'))}
        onClick={() => setManual(!manual)}>{manual ? 'Use date selectors' : 'Edit dates as text'}</button>
    </fieldset>
    <fieldset className={s.group}><legend>Work and accomplishments</legend>
      <label>Tech stack<input value={tech} placeholder="Separate tools with commas" onChange={e => patch({ tech: e.target.value })} /></label>
      <div className={s.suggestions}>{suggestedTools.filter(tool => !tools.includes(tool.toLowerCase())).map(tool =>
        <button key={tool} type="button" onClick={() => patch({ tech: [tech.trim().replace(/[,;]+$/, ''), tool].filter(Boolean).join(', ') })}>
          <Plus size={14} aria-hidden="true" />{tool}</button>)}</div>
      <Description bullets label="Description" rich={entry.richDescription} value={entry.bullets.join('\n')} change={(value, richDescription) => patch({ richDescription, bullets: value.split('\n') })} />
      <details open={otherNotes.some(Boolean) || undefined}><summary>Additional details</summary>
        <label>Notes<textarea rows={2} value={otherNotes.join('\n')} onChange={e => patch({
          notes: [...notes.filter((_, i) => selected.includes(i)), ...e.target.value.split('\n')],
        })} /></label>
      </details>
    </fieldset>
  </div>;
}
