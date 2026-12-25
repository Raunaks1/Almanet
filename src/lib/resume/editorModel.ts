import type { EntryOptions, LinkDetail, StructuredResume } from '../../types/resume';

export function move<T>(list: T[], from: number, to: number) {
  const next = [...list];
  if (from >= 0 && from < next.length && to >= 0 && to < next.length) next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function toggle<T>(list: T[] = [], value: T) {
  return list.includes(value) ? list.filter(item => item !== value) : [...list, value];
}

export function displayDates(entry: EntryOptions & { dates: string }) {
  let value = entry.dates.trim();
  if (entry.current && value) value = value.replace(/(\d{4})\s*(?:[-–—]|\bto\b).*$/i, '$1') + ' – Present';
  if (entry.yearsOnly) value = value.replace(/\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+|\d{1,2}[./-])(?=\d{4})/gi, '');
  return value;
}

export function validLink(raw: string, type: LinkDetail['type'] = 'Website') {
  try {
    const url = new URL(raw.trim());
    const host = url.hostname.toLowerCase();
    const site = type.toLowerCase() + '.com';
    return /^https?:$/.test(url.protocol) && host.includes('.') && !url.username && !url.password &&
      (type === 'Website' || host === site || host.endsWith('.' + site));
  } catch { return false; }
}

// Formatting is line-based. Only explicit whole-paragraph delimiters are interpreted.
export function paragraph(line: string) {
  const match = /^(\s*(?:(?:•|\d+[.)])\s+)?)(\*\*|__)(.+)\2$/.exec(line);
  return match ? { text: match[1] + match[3], style: match[2] === '**' ? 'bold' : 'italic' }
    : { text: line, style: 'normal' };
}

/** Project for output without mutating the editable version or dropping hidden content from storage. */
export function visibleResume(data: StructuredResume): StructuredResume {
  const hidden = data.hiddenSections ?? [];
  const entries = <T extends EntryOptions & { dates: string }>(items: T[]) =>
    items.filter(item => !item.hidden).map(item => ({ ...item, dates: displayDates(item), current: false }));
  return {
    ...data,
    summary: hidden.includes('summary') ? '' : data.summary,
    education: hidden.includes('education') ? [] : entries(data.education),
    projects: hidden.includes('projects') ? [] : entries(data.projects),
    experience: hidden.includes('experience') ? [] : entries(data.experience),
    skills: hidden.includes('skills') ? [] : data.skills,
    skillGroups: hidden.includes('skills') ? [] : data.skillGroups?.filter(group => !group.hidden),
    certifications: hidden.includes('certifications') ? [] : data.certifications.filter((_, i) => !data.hiddenCertifications?.includes(i)),
    hiddenCertifications: [],
    customSections: data.customSections?.filter(item => !item.hidden).map(item => ({
      ...item, items: item.items.filter((_, i) => !item.hiddenItems?.includes(i)), hiddenItems: [],
    })),
  };
}
