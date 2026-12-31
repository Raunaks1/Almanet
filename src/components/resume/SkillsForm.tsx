import { Plus } from 'lucide-react';
import { TagField } from './TagField';
import { findSkillCategory } from './skillCategories';
import s from './ExperienceForm.module.css';

interface Props {
  label: string;
  values: string[];
  change: (skills: string[]) => void;
}

export function SkillsForm({ label, values, change }: Props) {
  const suggestions = (findSkillCategory(label)?.suggestions ?? []).filter(skill =>
    !values.some(value => value.trim().toLowerCase() === skill.toLowerCase()));
  return <div className={s.panel}>
    <TagField title={label ? label + ' keywords' : 'Keywords'} values={values} change={change} />
    {suggestions.length > 0 && <fieldset className={s.group}><legend>Suggestions</legend>
      <div className={s.suggestions}>{suggestions.map(skill =>
        <button key={skill} type="button" onClick={() => change([...values, skill])}>
          <Plus size={14} aria-hidden="true" />{skill}
        </button>)}</div>
    </fieldset>}
  </div>;
}
