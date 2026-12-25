import { useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, EyeOff, FileText, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { DURATION, fadeIn, riseIn } from '../../lib/motion';
import type { EntryOptions, StructuredResume } from '../../types/resume';
import { DateOptions, Description, LinkFields } from './EditorFields';
import { sectionOrder } from '../../lib/resume/structuredResumeParser';
import { SectionIcon } from './WorkspaceCards';
import { itemName, renameSection } from './workspaceModel';
import type { CardSection, Target } from './workspaceModel';
import s from './ResumeWorkspace.module.css';

interface Props {
  data: StructuredResume;
  card?: CardSection;
  target: Target;
  adding: boolean;
  newSection: boolean;
  resumeName: string;
  change: (data: StructuredResume) => void;
  cancel: () => void;
  back: () => void;
  save: () => void;
  error?: string;
}

function TagField({ title, values, change }: { title: string; values: string[]; change: (values: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  // Keep the unfinished tag in the resume value too, so Preview and Save always see it.
  const [typing, setTyping] = useState(false);
  const chips = typing ? values.slice(0, -1) : values;
  const text = typing ? values.at(-1) ?? '' : '';
  const finish = () => {
    if (!typing) return;
    setTyping(false);
    change([...chips, text.trim()].filter(Boolean));
  };
  return <div className={s.tagField}>
    <span>{title}</span>
    <div className={s.tags}>
      {chips.map((tag, index) => <button key={index} aria-label={'Remove ' + tag} onMouseDown={e => e.preventDefault()}
        onClick={() => { change(values.filter((_, i) => i !== index)); input.current?.focus(); }}>
        {tag}<X size={13} />
      </button>)}
      <input ref={input} aria-label={title} value={text} placeholder="Type and press Enter" onBlur={finish}
        onChange={e => {
          const parts = e.target.value.split(/[,;\n]/);
          const last = parts.pop()!.trimStart();
          setTyping(!!last);
          change([...chips, ...parts.map(t => t.trim()), last].filter(Boolean));
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); finish(); }
          if (e.key === 'Backspace' && !text && values.length) change(values.slice(0, -1));
        }} />
    </div>
  </div>;
}

const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
function monthValue(value: string) {
  const match = /^([A-Za-z]{3})\s+(\d{4})$/.exec(value);
  if (!match || !months.includes(match[1])) return '';
  return match[2] + '-' + String(months.indexOf(match[1]) + 1).padStart(2, '0');
}
function Dates({ entry, patch }: { entry: EntryOptions & { dates: string }; patch: (values: EntryOptions & { dates?: string }) => void }) {
  const [calendar, setCalendar] = useState(false);
  const [start = '', end = ''] = entry.dates.split(/\s+[–—-]\s+/);
  const month = (name: string, value: string, set: (value: string) => void) =>
    <label>{name}<input type="month" value={monthValue(value)} onChange={e => {
      const [year, mm] = e.target.value.split('-');
      set(year ? months[Number(mm) - 1] + ' ' + year : '');
    }} /></label>;
  return <div className={s.dateGroup}>
    <div className={s.dateLine}>
      <label>Dates<input value={entry.dates} placeholder="Jan 2024 – Present" onChange={e => patch({ dates: e.target.value })} /></label>
      <button className={s.icon} aria-label="Choose months" title="Choose months" aria-expanded={calendar}
        onClick={() => setCalendar(!calendar)}><CalendarDays size={18} /></button>
    </div>
    {calendar && <div className={s.pair}>
      {month('Start month', start, v => patch({ dates: v + (end ? ' – ' + end : '') }))}
      {!entry.current && month('End month', end, v => patch({ dates: start + (v ? ' – ' + v : '') }))}
    </div>}
    <DateOptions entry={entry} patch={patch} />
  </div>;
}

function Fields({ data, card, target, newSection, change, resumeName }: Props) {
  const { personalInfo: info } = data;
  const i = target.index;
  if (!card) return <label>Resume title<input value={data.documentTitle ?? resumeName}
    onChange={e => change({ ...data, documentTitle: e.target.value })} /></label>;
  const { kind } = card;
  const rawTitle = kind === 'extra' ? data.customSections?.[card.custom].title : sectionOrder(data)[card.order]?.title;
  const sectionName = <label>Section name<input value={rawTitle ?? ''} placeholder="Section name"
    onChange={e => change(renameSection(data, card, e.target.value))} /></label>;
  if (i === undefined) return sectionName;

  function input(label: string, value: string | undefined, set: (value: string) => void) {
    return <label>{label}<input value={value ?? ''} onChange={e => set(e.target.value)} /></label>;
  }
  function lines(label: string, values: string[] | undefined, set: (items: string[]) => void) {
    return <label>{label}<textarea rows={2} value={values?.join('\n') ?? ''} onChange={e => set(e.target.value.split('\n'))} /></label>;
  }
  function text(label: string, value: string, set: (text: string) => void) {
    return <label>{label}<textarea rows={5} value={value} onChange={e => set(e.target.value)} /></label>;
  }
  switch (kind) {
    case 'contact': {
      const changeInfo = (value: Partial<typeof info>) => change({ ...data, personalInfo: { ...info, ...value } });
      return <>
        {input('Full name', info.name, name => changeInfo({ name }))}
        {input('Headline', info.headline, headline => changeInfo({ headline }))}
        <div className={s.pair}>
          {input('Email', info.email, email => changeInfo({ email }))}
          {input('Phone', info.phone, phone => changeInfo({ phone }))}
        </div>
        {lines('Additional contact details', info.extra, extra => changeInfo({ extra }))}
        <LinkFields info={info} change={changeInfo} />
      </>;
    }
    case 'summary': return <Description value={data.summary} change={summary => change({ ...data, summary })} />;
    case 'experience':
    case 'projects': {
      const entry = data[kind][i];
      const patch = (value: Partial<typeof entry>) => change({ ...data,
        [kind]: data[kind].map((e, index) => i === index ? { ...e, ...value } : e) });
      return <>
        {input(kind === 'experience' ? 'Job title' : 'Project title', entry.title, title => patch({ title }))}
        {'company' in entry ? <div className={s.pair}>
          {input('Company', entry.company, company => patch({ company }))}
          {input('Location', entry.location, location => patch({ location }))}
        </div> : lines('Project links', entry.links, links => patch({ links }))}
        <Dates entry={entry} patch={patch} />
        <TagField title="Technologies & tools" values={entry.tech?.split(/[,;\n]/).map(t => t.trimStart()).filter(Boolean) ?? []}
          change={tags => patch({ tech: tags.join(', ') })} />
        <Description bullets value={entry.bullets.join('\n')} change={value => patch({ bullets: value.split('\n') })} />
        {lines('Additional details', entry.notes, notes => patch({ notes }))}
      </>;
    }
    case 'education': {
      const entry = data.education[i];
      const patch = (value: Partial<typeof entry>) => change({ ...data, education: data.education.with(i, { ...entry, ...value }) });
      return <>
        {input('Degree', entry.degree, degree => patch({ degree }))}
        {input('Institution', entry.institution, institution => patch({ institution }))}
        {input('Location', entry.location, location => patch({ location }))}
        <Dates entry={entry} patch={patch} />
        {text('Details, grade or CGPA', entry.details, details => patch({ details }))}
      </>;
    }
    case 'skills': {
      if (i === -1) return <TagField title="Skills" values={data.skills} change={skills => change({ ...data, skills })} />;
      const groups = data.skillGroups!;
      const group = groups[i];
      const patch = (value: Partial<typeof group>) => change({ ...data, skillGroups: groups.with(i, { ...group, ...value }) });
      return <>
        {input('Group name', group.label, label => patch({ label }))}
        <TagField title="Group skills" values={group.values} change={values => patch({ values })} />
      </>;
    }
    case 'certifications':
    case 'unclassified':
      return text(kind === 'certifications' ? 'Certification' : 'Unclassified text', data[kind][i],
        value => change({ ...data, [kind]: data[kind].with(i, value) }));
    case 'extra': {
      const extras = data.customSections!;
      const entry = extras[card.custom];
      return <>{newSection && sectionName}
        {text('Entry', entry.items[i], value => change({ ...data,
          customSections: extras.with(card.custom, { ...entry, items: entry.items.with(i, value) }) }))}
      </>;
    }
  }
}

export function WorkspaceForm(props: Props) {
  const { card, target, adding, newSection, cancel, back, save, error } = props;
  const reduced = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  const hidden = card?.hidden || card?.rows.find(row => row.index === target.index)?.hidden;
  const title = !card ? 'Rename resume' : newSection ? 'Add section' : target.index === undefined ? 'Rename section'
    : target.index === -1 ? 'Edit skills' : (adding ? 'Add ' : 'Edit ') + itemName[card.kind];
  return <motion.section className={s.form} aria-label={title}
    variants={reduced ? fadeIn() : riseIn(8, DURATION.normal)} initial="hidden" animate="visible">
    <div className={s.formHead}>
      <button className={s.icon} aria-label="Back to sections" onClick={back}><ChevronLeft size={21} /></button>
      {card ? <SectionIcon kind={card.kind} /> : <FileText size={18} />}
      <h2 tabIndex={-1} ref={heading}>{title}</h2>
    </div>
    <div className={s.fields}>
      {hidden && <p className={s.hint}><EyeOff size={15} /> Hidden on the resume. Use the card menu to show it.</p>}
      <Fields {...props} />
    </div>
    <div className={s.formFoot}>
      {error && <small role="alert">{error}</small>}
      <button className={s.secondary} onClick={cancel}>Cancel</button>
      <button className={s.primary} onClick={save}><Check size={16} />Save</button>
    </div>
  </motion.section>;
}

