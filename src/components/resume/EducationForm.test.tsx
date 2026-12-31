import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EducationForm } from './EducationForm';
import type { ResumeEducation } from '../../types/resume';

const entry: ResumeEducation = {
  id: 'school', institution: 'Example College', degree: 'B.Tech', dates: 'Autumn 2020 to Spring 2024',
  details: 'Robotics society\nPercentage: 88%\nFinal-year design award',
};

describe('Education form', () => {
  it('shows an imported grade separately and keeps the free-form dates and remaining description', () => {
    const html = renderToStaticMarkup(<EducationForm entry={entry} patch={() => {}} />);
    expect(html).toContain('value="88%"');
    expect(html).toContain('Robotics society\nFinal-year design award');
    expect(html).toContain('value="Autumn 2020 to Spring 2024"');
    expect(html).not.toContain('Education entry incomplete');
  });

  it('offers a field shortcut and sample for a new entry', () => {
    const blank = { ...entry, degree: '', institution: '', dates: '', details: '' };
    const html = renderToStaticMarkup(<EducationForm entry={blank} patch={() => {}} />);
    for (const label of ['Go to field', 'Fill with sample details', 'Start date month', 'End date year']) {
      expect(html).toContain(label);
    }
  });
});
