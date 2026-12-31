import { emptyStructuredResume } from '../../types/resume';
import type { ResumeSectionKind, StructuredResume } from '../../types/resume';
import { displayDates, move, toggle } from '../../lib/resume/editorModel';
import { resumeDisplayRows, resumeSectionBlocks, sectionOrder } from '../../lib/resume/structuredResumeParser';
import { layoutResume } from '../../lib/resume/pdfExport';
import type { PaperLine } from '../../lib/resume/pdfExport';

type Kind = ResumeSectionKind | 'contact' | 'extra' | 'unclassified';
export interface CardRow {
  index: number;
  title: string;
  detail?: string;
  hidden?: boolean;
}
export interface CardSection {
  key: string;
  kind: Kind;
  title: string;
  order: number;
  custom: number;
  rows: CardRow[];
  hidden?: boolean;
}
export interface Target { key: string; index?: number }
export const itemName: Record<Kind, string> = {
  contact: 'personal details', summary: 'summary', skills: 'skill group', experience: 'position',
  education: 'education', projects: 'project', certifications: 'certification', extra: 'entry', unclassified: 'line',
};
export const sameTarget = (a?: Target, b?: Target) => !!a && a.key === b?.key && a.index === b.index;
const detail = (...values: (string | undefined)[]) => values.filter(Boolean).join(' · ');
const tidy = (name: string) => name === name.toUpperCase() ? name.slice(0, 1) + name.slice(1).toLowerCase() : name;

export function cardSections(data: StructuredResume): CardSection[] {
  const info = data.personalInfo;
  const fixed = { order: -1, custom: -1 };
  const cards: CardSection[] = [{
    ...fixed, key: 'contact', title: 'Personal details', kind: 'contact',
    rows: [{ index: 0, title: info.name || 'Add your name', detail: info.headline || info.email }],
  }];
  sectionOrder(data).forEach((section, order) => {
    const kind = section.kind;
    const custom = section.kind === 'extra' ? (data.customSections ?? []).findIndex(e => e.id === section.id) : -1;
    const extra = data.customSections?.[custom];
    const key = kind === 'extra' ? 'extra-' + custom : kind;
    const title = tidy(extra?.title || section.title || 'Custom section');
    const hidden = kind === 'extra' ? extra?.hidden : data.hiddenSections?.includes(kind);
    let rows: CardRow[];
    switch (kind) {
      case 'summary':
        rows = [{ index: 0, title: data.summary.replace(/\*\*|__/g, '') || 'Add a summary' }];
        break;
      case 'experience':
        rows = data.experience.map((e, index) => ({ index, title: e.title || 'Position ' + (index + 1),
          detail: detail(e.company, displayDates(e)), hidden: e.hidden }));
        break;
      case 'projects':
        rows = data.projects.map((e, index) => ({ index, title: e.title || 'Project ' + (index + 1),
          detail: e.bullets.find(line => line.trim())?.replace(/\*\*|__/g, '') || detail(e.tech, displayDates(e)) || e.links?.[0], hidden: e.hidden }));
        break;
      case 'education':
        rows = data.education.map((e, index) => ({ index, title: e.degree || e.institution || 'Education ' + (index + 1),
          detail: detail(e.degree ? e.institution : '', displayDates(e)), hidden: e.hidden }));
        break;
      case 'skills':
        rows = (data.skillGroups ?? []).map((e, index) => ({ index, title: e.label || 'Group ' + (index + 1),
          detail: e.values.join(', '), hidden: e.hidden }));
        rows.unshift({ index: -1, title: 'General skills', detail: data.skills.join(', ') || 'Add skills' });
        break;
      case 'certifications':
        rows = data.certifications.map((line, index) => ({ index, title: line || 'Certification ' + (index + 1),
          hidden: data.hiddenCertifications?.includes(index) }));
        break;
      case 'extra':
        if (!extra) return;
        rows = extra.items.map((line, index) => ({ index, title: line || 'Entry ' + (index + 1),
          hidden: extra.hiddenItems?.includes(index) }));
        break;
    }
    cards.push({ key, kind, title, order, custom, hidden, rows });
  });
  if (data.unclassified.length) {
    cards.push({ ...fixed, key: 'unclassified', title: 'Unclassified text', kind: 'unclassified',
      rows: data.unclassified.map((title, index) => ({ title, index })) });
  }
  return cards;
}

export function addRow(data: StructuredResume, card: CardSection, skillLabel = ''): StructuredResume {
  const { kind, custom } = card;
  const id = crypto.randomUUID();
  switch (kind) {
    case 'experience': return { ...data, experience: [...data.experience, { id, company: '', title: '', dates: '', bullets: [] }] };
    case 'projects': return { ...data, projects: [...data.projects, { id, title: '', dates: '', tech: '', bullets: [] }] };
    case 'education': return { ...data, education: [...data.education, { id, degree: '', institution: '', details: '', dates: '' }] };
    case 'certifications': return { ...data, certifications: [...data.certifications, ''] };
    case 'skills': return { ...data, skillGroups: [...(data.skillGroups ?? []), { label: skillLabel, values: [] }] };
    case 'extra': return { ...data, customSections: data.customSections?.map((e, i) =>
      i === custom ? { ...e, items: [...e.items, ''] } : e) };
    default: return data;
  }
}

export function renameSection(data: StructuredResume, card: CardSection, title: string): StructuredResume {
  const order = sectionOrder(data);
  const next = { ...data, sectionOrder: order.with(card.order, { ...order[card.order], title }) };
  if (card.kind !== 'extra') return next;
  return { ...next, customSections: data.customSections?.map((e, i) => i === card.custom ? { ...e, title } : e) };
}

export type Action = 'visibility' | 'delete' | 'up' | 'down';
export function updateCard(data: StructuredResume, card: CardSection, index: number | undefined, action: Action): StructuredResume {
  const { kind, custom } = card;
  const step = action === 'up' ? -1 : 1;
  if (index === undefined) {
    const order = sectionOrder(data);
    if (action === 'up' || action === 'down') return { ...data, sectionOrder: move(order, card.order, card.order + step) };
    if (kind === 'extra') {
      return action === 'delete' ? { ...data, customSections: data.customSections?.filter((_, i) => i !== custom),
        sectionOrder: order.filter((_, i) => i !== card.order) } :
        { ...data, customSections: data.customSections?.map((e, i) => i === custom ? { ...e, hidden: !e.hidden } : e) };
    }
    if (kind === 'contact' || kind === 'unclassified') return data;
    return { ...data, hiddenSections: toggle(data.hiddenSections, kind) };
  }
  const arrange = <T,>(items: T[]) => action === 'delete' ? items.filter((_, i) => i !== index)
    : action === 'visibility' ? items : move(items, index, index + step);
  const objects = <T extends { hidden?: boolean }>(items: T[]) => action === 'visibility'
    ? items.map((e, i) => i === index ? { ...e, hidden: !e.hidden } : e) : arrange(items);
  // Certifications and custom entries store visibility by position.
  const lines = (items: string[], hidden: number[] = []) => {
    const indices = arrange(items.map((_, i) => i));
    return { items: indices.map(i => items[i]), hidden: action === 'visibility' ? toggle(hidden, index)
      : indices.flatMap((old, next) => hidden.includes(old) ? [next] : []) };
  };
  switch (kind) {
    case 'experience': return { ...data, experience: objects(data.experience) };
    case 'education': return { ...data, education: objects(data.education) };
    case 'projects': return { ...data, projects: objects(data.projects) };
    case 'skills': return { ...data, skillGroups: objects(data.skillGroups ?? []) };
    case 'unclassified': return { ...data, unclassified: arrange(data.unclassified) };
    case 'certifications': {
      const next = lines(data.certifications, data.hiddenCertifications);
      return { ...data, certifications: next.items, hiddenCertifications: next.hidden };
    }
    case 'extra': return { ...data, customSections: data.customSections?.map((e, i) => {
      if (i !== custom) return e;
      const next = lines(e.items, e.hiddenItems);
      return { ...e, items: next.items, hiddenItems: next.hidden };
    }) };
    default: return data;
  }
}

// Project each entry through the same display formatter as the PDF. This preserves
// the source index through hidden/empty entries, repeated titles and multiline fields.
function rowTargets(data: StructuredResume, card: CardSection): Target[] {
  const { key, kind } = card;
  const targets: Target[] = [];
  for (const { index, hidden } of card.rows) {
    if (hidden) continue;
    let count = 1;
    if (kind === 'experience' || kind === 'education' || kind === 'projects') {
      const isolated = { ...emptyStructuredResume(), [kind]: [data[kind][index]] };
      const block = resumeSectionBlocks(isolated)[0];
      if (!block) continue;
      count = resumeDisplayRows(block).length;
      if (targets.length) targets.push({ key }); // blank line between entries
    } else if (kind === 'skills') {
      const values = index < 0 ? data.skills : data.skillGroups?.[index].values;
      if (!values?.some(v => v.trim())) continue;
    } else if (kind === 'certifications' && !data.certifications[index].trim()) continue;
    else if (kind === 'summary') count = data.summary.split('\n').length;
    for (let n = 0; n < count; n++) targets.push({ key, index });
  }
  return targets;
}

export type CompiledMarker = Target & { x: number; y: number };

// PDF destinations start at the bottom left. Both cells of a skills row
// share a baseline, so their lower boundary is the next distinct row.
export function compiledRegions(entries: CompiledMarker[], height: number, endY = 30) {
  return entries.map((target, index) => {
    const sameRow = (other?: CompiledMarker) => target.key === 'skills' && target.index !== undefined &&
      other?.key === 'skills' && other.index !== undefined && other.y === target.y;
    const leftCell = sameRow(entries[index + 1]);
    const rightCell = sameRow(entries[index - 1]);
    const next = entries[index + (leftCell ? 2 : 1)];
    const top = Math.max(0, height - target.y - 5);
    const bottom = next ? height - next.y - 5 : height - endY;
    return { target, top: 100 * top / height, height: 100 * Math.max(1, bottom - top) / height,
      left: rightCell ? 50 : 5, width: leftCell || rightCell ? 45 : 90 };
  });
}

export function interactiveLayout(data: StructuredResume, cards = cardSections(data)) {
  const targets = new Map<PaperLine, Target>();
  const extras = cards.filter(c => c.kind === 'extra' && !c.hidden &&
    data.customSections?.[c.custom].items.some((item, i) => !c.rows[i]?.hidden && item.trim()));
  let extraIndex = 0;
  const map = resumeSectionBlocks(data).map(block => {
    const card = block.kind === 'extra' ? extras[extraIndex++] : cards.find(c => c.kind === (block.kind ?? 'unclassified'));
    if (!card) return;
    return { heading: { key: card.key }, rows: rowTargets(data, card) };
  });
  const layout = layoutResume(data, (line, sectionIndex, row) => {
    if (sectionIndex === -1) targets.set(line, { key: 'contact', index: 0 });
    const section = map[sectionIndex];
    if (section) targets.set(line, section.rows[row] ?? section.heading);
  });
  return { layout, targets };
}

