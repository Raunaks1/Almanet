import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import type { StructuredResume } from '../../types/resume';
import { move } from '../../lib/resume/editorModel';
import { findSkillCategory, initialSkillGroups, skillCategories } from './skillCategories';
import { SkillsForm } from './SkillsForm';
import s from './SkillsEditor.module.css';

const dragType = 'application/x-almanet-skills-editor';
type Groups = NonNullable<StructuredResume['skillGroups']>;

export function SkillsEditor({ data, change, selectedIndex }: {
  data: StructuredResume; change: (data: StructuredResume) => void; selectedIndex: number;
}) {
  const groups: Groups = data.skillGroups ?? initialSkillGroups();
  const [keys, setKeys] = useState(() => groups.map((_, i) => i));
  const nextKey = useRef(keys.length);
  const selected = useRef<HTMLDivElement>(null);
  const [renaming, setRenaming] = useState<number | null>(() => groups[selectedIndex]?.label === '' ? selectedIndex : null);
  const [showGeneral, setShowGeneral] = useState(selectedIndex === -1 || data.skills.length > 0);
  useLayoutEffect(() => { selected.current?.scrollIntoView({ block: 'nearest' }); }, []);
  const save = (skillGroups: Groups) => change({ ...data, skillGroups });
  function reorder(from: number, to: number) {
    if (from < 0 || from >= groups.length || to < 0 || to >= groups.length || from === to) return;
    setKeys(move(keys, from, to));
    save(move(groups, from, to));
  }
  function add(label: string) {
    const key = nextKey.current++;
    setKeys([...keys, key]);
    setRenaming(label ? null : key);
    save([...groups, { label, values: [] }]);
  }
  return <div className={s.list}>
    {groups.map((group, index) => {
      const key = keys[index];
      const name = group.label || 'Custom category';
      const patch = (value: Partial<Groups[number]>) => save(groups.with(index, { ...group, ...value }));
      return <div key={key} ref={index === selectedIndex ? selected : undefined} className={s.card}
        onDragOver={e => { if (e.dataTransfer.types.includes(dragType)) e.preventDefault(); }}
        onDrop={e => {
          if (!e.dataTransfer.types.includes(dragType)) return;
          e.preventDefault();
          reorder(Number(e.dataTransfer.getData(dragType)), index);
        }}>
        <div className={s.header}>
          <span draggable className={s.grip} title="Drag to reorder" aria-hidden="true"
            onDragStart={e => e.dataTransfer.setData(dragType, String(index))}><GripVertical size={16} /></span>
          <h3>{name}</h3>
          <button type="button" aria-label={'Rename ' + name} aria-expanded={renaming === key}
            onClick={() => setRenaming(renaming === key ? null : key)}><Pencil size={16} /></button>
          <button type="button" aria-label={'Delete ' + name} onClick={() => {
            if (group.values.length && !confirm('Remove ' + name + ' and its skills from this draft?')) return;
            setKeys(keys.filter(id => id !== key));
            save(groups.filter((_, i) => i !== index));
          }}><Trash2 size={16} /></button>
        </div>
        {group.hidden && <small>Hidden on resume</small>}
        {renaming === key && <div className={s.settings}>
          <label>Category name<input autoFocus value={group.label} onChange={e => patch({ label: e.target.value })} /></label>
          <button type="button" disabled={!index} aria-label={'Move ' + name + ' up'} onClick={() => reorder(index, index - 1)}><ArrowUp size={16} /></button>
          <button type="button" disabled={index === groups.length - 1} aria-label={'Move ' + name + ' down'} onClick={() => reorder(index, index + 1)}><ArrowDown size={16} /></button>
        </div>}
        <SkillsForm label={group.label} values={group.values} change={values => patch({ values })} />
      </div>;
    })}
    {showGeneral && <div className={s.card}><h3>General skills</h3><SkillsForm label="General skills" values={data.skills}
      change={skills => change({ ...data, skills })} /></div>}
    <div className={s.actions}>
      {skillCategories.filter(c => !groups.some(g => findSkillCategory(g.label) === c)).map(c =>
        <button key={c.name} type="button" onClick={() => add(c.name)}><Plus size={14} />{c.name}</button>)}
      {!showGeneral && <button type="button" onClick={() => setShowGeneral(true)}>Add general skills</button>}
      <button type="button" onClick={() => add('')}><Plus size={14} />Custom category</button>
    </div>
  </div>;
}
