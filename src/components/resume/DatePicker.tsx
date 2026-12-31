import s from './ExperienceForm.module.css';

import { months } from './resumeMonths';

const year = new Date().getFullYear();
const years = Array.from({ length: 100 }, (_, index) => String(year + 5 - index));

export function DatePicker({ label, value, change, disabled }: {
  label: string; value: string; change: (value: string) => void; disabled?: boolean;
}) {
  const [month, selectedYear] = value.split(' ').length === 2 ? value.split(' ')
    : months.includes(value) ? [value, ''] : ['', value];
  const options = selectedYear && !years.includes(selectedYear) ? [selectedYear, ...years] : years;
  return <fieldset className={s.date} disabled={disabled}>
    <legend>{label}</legend>
    <div>
      <select aria-label={label + ' month'} value={month} onChange={e => change([e.target.value, selectedYear].filter(Boolean).join(' '))}>
        <option value="">Month</option>{months.map(m => <option key={m}>{m}</option>)}
      </select>
      <select aria-label={label + ' year'} value={selectedYear} onChange={e => change([month, e.target.value].filter(Boolean).join(' '))}>
        <option value="">Year</option>{options.map(y => <option key={y}>{y}</option>)}
      </select>
    </div>
  </fieldset>;
}
