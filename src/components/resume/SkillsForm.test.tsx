import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { emptyStructuredResume } from '../../types/resume';
import { SkillsEditor } from './SkillsEditor';
import { SkillsForm } from './SkillsForm';
import { addRow, cardSections } from './workspaceModel';

describe('Skills categories', () => {
  it('renders all six starter cards with keywords and category actions in one editor', () => {
    const html = renderToStaticMarkup(<SkillsEditor data={emptyStructuredResume()} selectedIndex={-1} change={() => {}} />);
    for (const name of ['Programming languages', 'Frameworks &amp; libraries', 'Tools &amp; platforms', 'Databases', 'Soft skills', 'Languages']) {
      expect(html).toContain('Rename ' + name);
      expect(html).toContain('Delete ' + name);
    }
    for (const skill of ['C#', 'FastAPI', 'Bitbucket', 'DynamoDB', 'Collaboration', 'Mandarin']) expect(html).toContain(skill);
  });

  it('opens a named category without modifying previous groups or general skills', () => {
    const before = emptyStructuredResume();
    before.skills = ['Research'];
    before.skillGroups = [{ label: 'Methods', values: ['Interviews'], hidden: true }];
    const card = cardSections(before).find(section => section.kind === 'skills')!;
    const draft = addRow(before, card, 'Databases');
    expect(draft.skillGroups).toEqual([...before.skillGroups, { label: 'Databases', values: [] }]);
    expect(before.skillGroups).toHaveLength(1);
    expect(draft.skills).toEqual(['Research']);
  });

  it('matches imported category names and omits suggestions already selected', () => {
    const html = renderToStaticMarkup(<SkillsForm label="Frameworks and Libraries" values={['react']} change={() => {}} />);
    expect(html).toContain('Remove react');
    expect(html).toContain('Django');
    expect(html).not.toContain('React</button>');
  });
});
