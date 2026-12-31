import { useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, EyeOff, FileText } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { DURATION, fadeIn, riseIn } from '../../lib/motion';
import type { StructuredResume } from '../../types/resume';
import { RichDescriptionEditor as Description } from './RichDescriptionEditor';
import { sectionOrder } from '../../lib/resume/structuredResumeParser';
import { SectionIcon } from './WorkspaceCards';
import { itemName, renameSection } from './workspaceModel';
import type { CardSection, Target } from './workspaceModel';
import s from './ResumeWorkspace.module.css';

import { SkillsEditor } from './SkillsEditor';
import { ProjectForm } from './ProjectForm';
import { EducationForm } from './EducationForm';
import { ExperienceForm } from './ExperienceForm';
import { PersonalInformation } from './PersonalInformation';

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

function Fields({ data, card, target, newSection, change, resumeName, photoPending }: Props & { photoPending: (pending: boolean) => void }) {
  const { personalInfo: info } = data;
  const i = target.index;
  if (!card) return <label>Resume title<input value={data.documentTitle ?? resumeName}
    onChange={e => change({ ...data, documentTitle: e.target.value })} /></label>;
  const { kind } = card;
  const rawTitle = kind === 'extra' ? data.customSections?.[card.custom].title : sectionOrder(data)[card.order]?.title;
  const sectionName = <label>Section name<input value={rawTitle ?? ''} placeholder="Section name"
    onChange={e => change(renameSection(data, card, e.target.value))} /></label>;
  if (i === undefined) return sectionName;

  function text(label: string, value: string, set: (text: string) => void) {
    return <label>{label}<textarea rows={5} value={value} onChange={e => set(e.target.value)} /></label>;
  }
  switch (kind) {
    case 'contact':
      return <PersonalInformation info={info} change={personalInfo => change({ ...data, personalInfo })} pending={photoPending} />;
    case 'summary': return <Description value={data.summary} rich={data.richSummary} change={(summary, richSummary) => change({ ...data, summary, richSummary })} />;
    case 'experience': {
      const entry = data.experience[i];
      return <ExperienceForm entry={entry} patch={value => change({ ...data, experience: data.experience.with(i, { ...entry, ...value }) })} />;
    }
    case 'projects': {
      const entry = data.projects[i];
      const patch = (value: Partial<typeof entry>) => change({ ...data, projects: data.projects.with(i, { ...entry, ...value }) });
      return <ProjectForm entry={entry} patch={patch} />;
    }
    case 'education': {
      const entry = data.education[i];
      const patch = (value: Partial<typeof entry>) => change({ ...data, education: data.education.with(i, { ...entry, ...value }) });
      return <EducationForm entry={entry} patch={patch} />;
    }
    case 'skills':
      return <SkillsEditor data={data} change={change} selectedIndex={i} />;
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
  const [photoPending, setPhotoPending] = useState(false);
  const reduced = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  const hidden = card?.hidden || card?.rows.find(row => row.index === target.index)?.hidden;
  const title = !card ? 'Rename resume' : newSection ? 'Add section' : target.index === undefined ? 'Rename section'
    : card.kind === 'skills' ? 'Edit skills' : (adding ? 'Add ' : 'Edit ') + itemName[card.kind];
  return <motion.section className={s.form} aria-label={title}
    variants={reduced ? fadeIn() : riseIn(8, DURATION.normal)} initial="hidden" animate="visible">
    <div className={s.formHead}>
      <button className={s.icon} aria-label="Back to sections" onClick={back}><ChevronLeft size={21} /></button>
      {card ? <SectionIcon kind={card.kind} /> : <FileText size={18} />}
      <h2 tabIndex={-1} ref={heading}>{title}</h2>
    </div>
    <div className={s.fields}>
      {hidden && <p className={s.hint}><EyeOff size={15} /> Hidden on the resume. Use the card menu to show it.</p>}
      <Fields {...props} photoPending={setPhotoPending} />
    </div>
    <div className={s.formFoot}>
      {error && <small role="alert">{error}</small>}
      <button className={s.secondary} onClick={cancel}>Cancel</button>
      <button className={s.primary} disabled={photoPending} onClick={save}><Check size={16} />Save</button>
    </div>
  </motion.section>;
}

