import { useState } from 'react';
import type { EntryOptions } from '../../types/resume';
import { DatePicker } from './DatePicker';
import { months } from './resumeMonths';
import s from './ExperienceForm.module.css';

function selectableDate(text: string) {
  const [first, second, ...rest] = text.split(' ');
  return !text || /^\d{4}$/.test(text) ||
    (months.includes(first) && !rest.length && (!second || /^\d{4}$/.test(second)));
}

type DatedEntry = EntryOptions & { dates: string };

export function EntryDates({ entry, patch, label, currentLabel }: {
  entry: DatedEntry; patch: (values: Partial<DatedEntry>) => void; label: string; currentLabel: string;
}) {
  const range = entry.dates.split(/\s+[–—-]\s+/);
  const [start = '', end = ''] = range;
  const pickerReady = range.length <= 2 && selectableDate(start) && (selectableDate(end) || end === 'Present');
  const [editText, setEditText] = useState(false);
  const studying = entry.current ?? end === 'Present';
  return <fieldset className={s.group} data-field="dates"><legend>{label}</legend>
      {editText || !pickerReady ? <label>Date range<input value={entry.dates} onFocus={() => setEditText(true)}
        onChange={e => patch({ dates: e.target.value })} /></label> : <div className={s.grid}>
        <DatePicker label="Start date" value={start} change={value => patch({ dates: value + (end ? ' – ' + end : '') })} />
        <DatePicker label="End date" value={end === 'Present' ? '' : end} disabled={studying}
          change={value => patch({ dates: start + (value ? ' – ' + value : '') })} />
      </div>}
      <div className={s.options}>
        <label><input type="checkbox" checked={studying} onChange={e => patch({ current: e.target.checked,
          ...(end === 'Present' && !e.target.checked ? { dates: start } : {}) })} />{currentLabel}</label>
        <label><input type="checkbox" checked={!!entry.yearsOnly} onChange={e => patch({ yearsOnly: e.target.checked })} />Show years only</label>
      </div>
      {pickerReady && <button type="button" onClick={() => setEditText(!editText)}>{editText ? 'Use date selectors' : 'Edit dates as text'}</button>}
    </fieldset>;
}
