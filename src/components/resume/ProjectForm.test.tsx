import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ResumeProject } from '../../types/resume';
import { ProjectForm } from './ProjectForm';

const blank: ResumeProject = { id: 'project', title: '', dates: '', tech: '', bullets: [] };

describe('Project form', () => {
  it('offers sample details and project controls on a blank entry', () => {
    const html = renderToStaticMarkup(<ProjectForm entry={blank} patch={() => {}} />);
    for (const text of ['Fill with sample details', 'Start date month', 'End date year', 'Ongoing project', 'Add custom link']) {
      expect(html).toContain(text);
    }
  });

  it('opens existing notes, role, free-form dates and links in their respective fields', () => {
    const entry = { ...blank, notes: ['Award finalist', 'Role: Designer'], dates: 'Summer 2025',
      links: ['https://github.com/example/demo'], bullets: ['Tested the prototype with students.'] };
    const html = renderToStaticMarkup(<ProjectForm entry={entry} patch={() => {}} />);
    expect(html).toContain('value="Designer"');
    expect(html).toContain('>Award finalist</textarea>');
    expect(html).toContain('value="Summer 2025"');
    expect(html).toContain('value="https://github.com/example/demo"');
    expect(html).not.toContain('Fill with sample details');
  });
});
