import { describe, expect, it } from 'vitest';
import { emptyStructuredResume } from '../../types/resume';
import { layoutResume } from '../../lib/resume/pdfExport';
import { addRow, cardSections, interactiveLayout, renameSection, updateCard } from './workspaceModel';

describe('resume workspace', () => {
  it('routes wrapped rows, dates, and duplicate titles to the exact visible source entry', () => {
    const data = emptyStructuredResume();
    const job = { id: 'a', title: 'Designer', company: 'Example', dates: 'Jan 2025', bullets: ['First bullet'] };
    data.experience = [
      { ...job, hidden: true },
      { ...job, id: 'b' },
      { ...job, id: 'c', title: '', company: '', dates: '', bullets: [] },
      { ...job, id: 'd', bullets: Array(100).fill('A long project description. '.repeat(9)) },
    ];
    const { layout, targets } = interactiveLayout(data);
    const lines = layout.pages.flat();
    expect(layout.pages.length).toBeGreaterThan(1);
    expect(layout.pages).toEqual(layoutResume(data).pages);
    for (const value of ['Designer', 'Jan 2025']) {
      expect(lines.filter(line => line.text === value).map(line => targets.get(line)?.index)).toEqual([1, 3]);
    }
    expect(targets.get(lines.at(-1)!)).toEqual({ key: 'experience', index: 3 });
    expect(lines.filter(line => !line.rule && !targets.has(line))).toEqual([]);
  });

  it('keeps hidden and blank entries out of the target order without changing the draft', () => {
    const data = emptyStructuredResume();
    data.personalInfo.name = 'Example person';
    data.skillGroups = [{ label: 'Hidden', values: ['CSS'], hidden: true },
      { label: 'Blank', values: [' '] }, { label: 'Tools', values: ['Figma'] }];
    data.certifications = ['Hidden certificate', '', 'Visible certificate'];
    data.hiddenCertifications = [0];
    data.customSections = [
      { id: 'first', title: 'Awards', items: ['Hidden award'], hidden: true },
      { id: 'second', title: 'Awards', items: ['Other', 'Visible award'], hiddenItems: [0] },
    ];
    const before = structuredClone(data);
    const { layout, targets } = interactiveLayout(data);
    const entries = Object.fromEntries(layout.pages.flat().map(line => [line.text, targets.get(line)]));
    expect(entries['Example person']).toEqual({ key: 'contact', index: 0 });
    expect(entries['Tools: Figma']).toEqual({ key: 'skills', index: 2 });
    expect(entries['• Visible certificate']).toEqual({ key: 'certifications', index: 2 });
    expect(entries['Visible award']).toEqual({ key: 'extra-1', index: 1 });
    expect(entries['Hidden award']).toBeUndefined();
    expect(data).toEqual(before);
  });

  it('preserves original snapshots, custom names and visibility across reorder and removal', () => {
    const data = emptyStructuredResume();
    data.customSections = [{ id: 'x', title: 'Awards', items: ['One', 'Two', 'Three'], hiddenItems: [1] }];
    const card = cardSections(data).find(c => c.kind === 'extra')!;
    const renamed = renameSection(data, card, 'Highlights');
    const moved = updateCard(renamed, card, 1, 'down');
    const removed = updateCard(moved, card, 0, 'delete');
    const added = addRow(removed, card);
    expect(data.customSections[0].items).toEqual(['One', 'Two', 'Three']);
    expect(moved.customSections?.[0].hiddenItems).toEqual([2]);
    expect(added.customSections?.[0]).toMatchObject({ title: 'Highlights', items: ['Three', 'Two', ''], hiddenItems: [1] });
    expect(added.sectionOrder?.at(-1)?.title).toBe('Highlights');
    const deleted = updateCard(added, card, undefined, 'delete');
    expect(deleted.customSections).toEqual([]);
    expect(deleted.sectionOrder?.some(s => s.kind === 'extra')).toBe(false);
  });
});

