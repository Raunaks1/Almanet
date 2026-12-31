import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { StructuredResume } from '../../types/resume';
import { emptyStructuredResume } from '../../types/resume';
import { applyResumeTemplate, resumeTemplates } from './templates';
import { layoutResume, fitResume } from './pdfExport';
import { serializeStructuredResume } from './structuredResumeParser';
import { readResumeDraft, writeResumeDraft } from './editorDraft';
import { interactiveLayout } from '../../components/resume/workspaceModel';

const sample = {
  ...emptyStructuredResume(),
  personalInfo: { name: 'Example Applicant', headline: 'Engineer', email: 'example@example.test', phone: '', links: ['https://example.test'] },
  experience: [{ id: 'work', title: 'Engineer', company: 'Example Company', dates: '2024 - Present', bullets: ['Built reliable software.'] }],
  education: [{ id: 'education', institution: 'Example College', degree: 'Engineering Degree', dates: '2020 - 2024', details: 'CGPA 8.9' }],
  projects: [{ id: 'project', title: 'Example Project', dates: '', tech: 'TypeScript', bullets: ['Delivered an accessible application.'] }],
  skills: ['JavaScript', 'Python'],
  customSections: [{ id: 'award', title: 'Awards', items: ['Example Award'] }],
};

describe('resume template library', () => {
  it('has twenty unique templates and preserves all content on switching', () => {
    expect(resumeTemplates).toHaveLength(20);
    expect(new Set(resumeTemplates.map(t => t.id)).size).toBe(20);
    let data: StructuredResume = sample;
    for (const template of resumeTemplates) {
      data = applyResumeTemplate(data, template);
      expect(serializeStructuredResume(data)).toBe(serializeStructuredResume(sample));
      expect(data.pageStyle?.templateId).toBe(template.id);
    }
  });
  it.each(resumeTemplates)('renders and exports readable content for $name', async template => {
    const data = applyResumeTemplate(sample, template);
    const layout = layoutResume(data);
    const pdf = await getDocument({ data: new Uint8Array(layout.doc.output('arraybuffer')), useSystemFonts: true }).promise;
    try {
      expect(pdf.numPages).toBe(layout.pages.length);
      const strings: string[] = [];
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const content = await page.getTextContent();
        strings.push(...content.items.flatMap(item => 'str' in item ? [item.str] : []));
      }
      for (const phrase of ['Example Applicant', 'Example Company', 'Example College', 'Example Project', 'Example Award', 'JavaScript']) {
        expect(strings.join(' ')).toContain(phrase);
      }
      for (const line of layout.pages.flat().filter(line => line.text)) {
        expect(line.x).toBeGreaterThanOrEqual(0);
        expect(line.x + line.width).toBeLessThanOrEqual(layout.width + .1);
        expect(line.y).toBeLessThan(layout.height);
      }
    } finally { await pdf.destroy(); }
  });
  it('retains settings after save and reload and maps both columns to editable entries', () => {
    const template = resumeTemplates.find(t => t.id === 'deedy')!;
    const data = applyResumeTemplate(sample, template);
    const values = new Map<string, string>();
    writeResumeDraft({ setItem: (key, value) => { values.set(key, value); } }, 'draft', data);
    expect(readResumeDraft({ getItem: key => values.get(key) ?? null }, 'draft')).toEqual(data);
    const { layout, targets } = interactiveLayout(data);
    const columns = new Set(layout.pages[0].filter(line => line.text && targets.get(line)?.key !== 'contact').map(line => line.regionX));
    expect(columns.size).toBe(2);
    expect([...targets.values()].some(target => target.key === 'education' && target.index === 0)).toBe(true);
    expect(fitResume(data)?.pageStyle?.templateId).toBe('deedy');
  });
  it('paginates long two-column and table resumes without losing rows', () => {
    const bullets = Array.from({ length: 180 }, (_, i) => `Unique row ${i} describing an implementation.`);
    for (const id of ['deedy', 'kgp-style']) {
      const data = applyResumeTemplate({ ...sample, experience: [{ ...sample.experience[0], bullets }] }, resumeTemplates.find(t => t.id === id)!);
      const layout = layoutResume(data);
      expect(layout.pages.length).toBeGreaterThan(1);
      const output = layout.pages.flat().map(line => line.text).join(' ');
      for (const bullet of bullets) expect(output).toContain(bullet);
      expect(output).toContain('Example Award');
    }
  });
});
