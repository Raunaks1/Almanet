import { useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ResumeProject } from '../../types/resume';
import { RichDescriptionEditor as Description } from './RichDescriptionEditor';
import { EntryDates } from './EntryDates';
import { TagField } from './TagField';
import s from './ExperienceForm.module.css';
import styles from './ProjectForm.module.css';

const platforms = [
  ['GitHub', 'github.com'], ['Website', ''], ['Vite', 'vite.dev'], ['Vercel', 'vercel.app'],
  ['Dribbble', 'dribbble.com'], ['Figma', 'figma.com'], ['Behance', 'behance.net'], ['Sketch', 'sketch.com'],
];
const tools = ['React', 'Node.js', 'Express', 'MongoDB', 'Tailwind CSS'];

function linkLabel(url: string) {
  try {
    const host = new URL(url).hostname;
    return platforms.find(([, domain]) => domain && (domain === host || host.endsWith('.' + domain)))?.[0] ?? 'Website';
  } catch {
    return 'Project link';
  }
}

function ProjectLinks({ links, change }: { links: string[]; change: (links: string[]) => void }) {
  const [labels, setLabels] = useState(() => links.map(linkLabel));
  const container = useRef<HTMLFieldSetElement>(null);
  function add(label: string) {
    setLabels([...links.map((url, i) => labels[i] ?? linkLabel(url)), label]);
    change([...links, '']);
    requestAnimationFrame(() => container.current?.querySelectorAll('input')[links.length]?.focus());
  }
  return <fieldset className={s.group} ref={container}><legend>Project links</legend>
    {links.map((url, i) => <div className={styles.link} key={i}>
      <label>{labels[i] ?? linkLabel(url)}<input type="url" value={url} placeholder="https://…" onChange={e => change(links.with(i, e.target.value))} /></label>
      <button type="button" aria-label={'Remove link ' + (i + 1)} onClick={() => {
        setLabels(labels.filter((_, index) => index !== i));
        change(links.filter((_, index) => index !== i));
      }}><Trash2 size={16} /></button>
    </div>)}
    <div className={s.suggestions}>{platforms.map(([name]) => <button type="button" key={name} onClick={() => add(name)}>
      <Plus size={14} aria-hidden="true" />{name}</button>)}</div>
    <button type="button" onClick={() => add('Custom link')}>Add custom link</button>
  </fieldset>;
}

export function ProjectForm({ entry, patch }: { entry: ResumeProject; patch: (values: Partial<ResumeProject>) => void }) {
  const notes = entry.notes ?? [];
  const roleIndex = notes.findIndex(line => /^Role:\s*/i.test(line));
  const role = notes[roleIndex]?.replace(/^Role:\s*/i, '') ?? '';
  const otherNotes = notes.filter((_, i) => i !== roleIndex);
  const tags = entry.tech.split(/[,;\n]/).map(tag => tag.trimStart()).filter(Boolean);
  const blank = ![entry.title, entry.dates, entry.tech, ...notes, ...(entry.links ?? []), ...entry.bullets].some(value => value.trim());
  return <div className={s.panel}>
    {blank && <button type="button" className={s.sample} onClick={() => patch({
      title: 'Campus room finder', notes: ['Role: Frontend developer'], tech: 'React, TypeScript',
      dates: 'Jan 2025 – Apr 2025', bullets: ['Built a searchable room directory with step-free routes between campus buildings.'],
    })}>Fill with sample details</button>}
    <fieldset className={s.group}><legend>Project details</legend>
      <div className={styles.stack}><label>Project name<input value={entry.title} placeholder="e.g. Campus room finder"
        onChange={e => patch({ title: e.target.value })} /></label>
        <label>Role<input value={role} placeholder="e.g. Product designer" onChange={e => {
          const value = e.target.value;
          const updated = [...otherNotes];
          if (value) updated.splice(roleIndex < 0 ? 0 : roleIndex, 0, 'Role: ' + value);
          patch({ notes: updated });
        }} /></label>
      </div>
    </fieldset>
    <EntryDates entry={entry} patch={patch} label="Project dates" currentLabel="Ongoing project" />
    <Description bullets label="Description" rich={entry.richDescription} value={entry.bullets.join('\n')} change={(value, richDescription) => patch({ richDescription, bullets: value.split('\n') })} />
    <div><TagField title="Tech stack" values={tags} change={values => patch({ tech: values.join(', ') })} />
      <div className={s.suggestions}>{tools.filter(tool => !tags.some(tag => tag.trim().toLowerCase() === tool.toLowerCase())).map(tool =>
        <button type="button" key={tool} onClick={() => patch({ tech: [...tags, tool].join(', ') })}><Plus size={14} aria-hidden="true" />{tool}</button>)}</div>
    </div>
    <ProjectLinks links={entry.links ?? []} change={links => patch({ links })} />
    <details open={otherNotes.some(Boolean) || undefined}><summary className={styles.summary}>Additional details</summary>
      <label>Notes<textarea rows={2} value={otherNotes.join('\n')} onChange={e => {
        const updated = e.target.value.split('\n');
        if (roleIndex >= 0) updated.splice(roleIndex, 0, notes[roleIndex]);
        patch({ notes: updated });
      }} /></label>
    </details>
  </div>;
}
