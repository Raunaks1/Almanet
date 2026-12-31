import { useRef, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import type { ResumeEducation } from '../../types/resume';
import { EntryDates } from './EntryDates';
import { RichDescriptionEditor as Description } from './RichDescriptionEditor';
import s from './ExperienceForm.module.css';
import styles from './EducationForm.module.css';

const gradeLine = /^\s*(CGPA|GPA|Percentage|Grade)\s*[:：]\s*(.*)$/i;
const gradeTypes = ['CGPA', 'GPA', 'Percentage', 'Grade'];

export function EducationForm({ entry, patch }: {
  entry: ResumeEducation; patch: (values: Partial<ResumeEducation>) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const lines = entry.details.split('\n');
  const gradeIndex = lines.findIndex(line => gradeLine.test(line));
  const grade = lines[gradeIndex]?.match(gradeLine);
  const [preferredType, setPreferredType] = useState('CGPA');
  const type = gradeTypes.find(value => value.toLowerCase() === grade?.[1].toLowerCase()) ?? preferredType;
  const description = lines.filter((_, index) => index !== gradeIndex).join('\n');
  function updateGrade(nextType: string, value: string) {
    setPreferredType(nextType);
    const next = gradeIndex < 0 ? (entry.details ? [...lines] : []) : lines.filter((_, i) => i !== gradeIndex);
    if (value) next.splice(gradeIndex < 0 ? 0 : gradeIndex, 0, nextType + ': ' + value);
    patch({ details: next.join('\n') });
  }
  function updateDescription(value: string, richDescription: ResumeEducation['richDescription']) {
    const next = value ? value.split('\n') : [];
    if (grade) next.splice(gradeIndex, 0, lines[gradeIndex]);
    patch({ details: next.join('\n'), richDescription });
  }

  const missing = (['degree', 'institution', 'dates'] as const).filter(key => !entry[key].trim());
  const blank = ![entry.degree, entry.institution, entry.location, entry.dates, entry.details].some(value => value?.trim());
  return <div ref={panel} className={s.panel}>
    {missing.length > 0 && <aside className={styles.notice}>
      <CircleAlert size={18} aria-hidden="true" /><div><strong>Education entry incomplete</strong>
        <p>Still to add — {new Intl.ListFormat('en').format(missing)}.</p>
        <button type="button" onClick={() => {
          panel.current?.querySelector<HTMLElement>('[data-field="' + missing[0] + '"] :is(input, select)')?.focus();
        }}>Go to field</button>
      </div>
    </aside>}
    {blank && <button className={s.sample} type="button" onClick={() => patch({
      degree: 'B.Tech in Information Technology', institution: 'Example Institute of Technology', location: 'Pune, India',
      dates: 'Jul 2021 – May 2025', details: 'CGPA: 8.6/10\nBuilt a campus accessibility map for the final-year design project.',
    })}>Fill with sample details</button>}
    <fieldset className={s.group}><legend>Qualification</legend>
      <div className={styles.stack}>
        <label data-field="degree">Degree<input value={entry.degree} placeholder="e.g. B.Tech in Computer Science"
          onChange={e => patch({ degree: e.target.value })} /></label>
        <label data-field="institution">Institution name<input value={entry.institution} placeholder="College or university"
          onChange={e => patch({ institution: e.target.value })} /></label>
        <label>City<input value={entry.location ?? ''} placeholder="e.g. Mumbai, India" onChange={e => patch({ location: e.target.value })} /></label>
        <div className={s.grid}>
          <label>Grading system<select value={type} onChange={e => updateGrade(e.target.value, grade?.[2] ?? '')}>
            {gradeTypes.map(value => <option key={value}>{value}</option>)}</select></label>
          <label>{type}<input value={grade?.[2] ?? ''} placeholder={type === 'Percentage' ? 'e.g. 85%' : type === 'Grade' ? 'e.g. A' : type === 'GPA' ? 'e.g. 3.6/4' : 'e.g. 8.6/10'}
            onChange={e => updateGrade(type, e.target.value)} /></label>
        </div>
      </div>
    </fieldset>
    <EntryDates entry={entry} patch={patch} label="Study dates" currentLabel="Currently studying" />
    <Description rich={entry.richDescription} label="Description" value={description} change={updateDescription} />
  </div>;
}
