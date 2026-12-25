import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { DEFAULT_RESUME_PAGE, emptyStructuredResume } from '../../types/resume';
import { readResumeDraft, writeResumeDraft } from './editorDraft';
import { jobResult, readiness, unsafeRewrite } from './editorAnalysis';
import { displayDates, move, validLink, visibleResume } from './editorModel';
import { parseRawTextToStructured, serializeStructuredResume } from './parseResume';
import { fitResume, layoutResume } from './pdfExport';
import { analyzeResume } from './analyzeResume';

const example = () => parseRawTextToStructured(
  'Alex Example\nFrontend Developer\nSUMMARY\nBuilt React dashboards.\nSKILLS\nLanguages: JavaScript, SQL\nPROJECTS\nDashboard\n• Built a React app.\nTechnologies: React, Git',
);
const job = { id: 'sample', title: 'Developer', company: 'Example', description: 'Required: React, JavaScript. Optional: Git' };

describe('resume studio', () => {
  it('preserves grouped skills, custom visibility and presentation without leaking hidden text', () => {
    const data = example();
    expect(data.skillGroups?.[0].values).toEqual(['JavaScript', 'SQL']);
    data.projects[0].hidden = true;
    data.customSections = [{ id: 'one', title: 'Awards', items: ['Hidden winner', 'Finalist'], hiddenItems: [0] }];
    data.pageStyle = { ...DEFAULT_RESUME_PAGE, template: 'studio', leading: 1.26 };
    data.analyses = [job];
    data.documentTitle = 'Working version';
    let stored = '';
    writeResumeDraft({ setItem: (_, value) => { stored = value; } }, 'key', data);
    const restored = readResumeDraft({ getItem: () => stored }, 'key')!;
    expect(restored).toEqual(data);
    const text = serializeStructuredResume(restored);
    expect(text).not.toContain('Hidden winner');
    expect(text).toContain('Finalist');
    expect(text).not.toContain('Built a React app.');
    expect(restored.projects[0].bullets).toContain('Built a React app.');
    expect(visibleResume(visibleResume(data))).toEqual(visibleResume(data));
    expect(readResumeDraft({ getItem: () => '{' }, 'key')).toBeNull();
  });

  it('keeps the original dates and item order available', () => {
    const entry = { dates: 'Jan 2022 – Jun 2025', yearsOnly: true, current: true };
    expect(displayDates(entry)).toBe('2022 – Present');
    expect(displayDates({ ...entry, current: false })).toBe('2022 – 2025');
    expect(entry.dates).toContain('Jun');
    const source = [1, 2, 3];
    expect(move(source, 2, 0)).toEqual([3, 1, 2]);
    expect(source).toEqual([1, 2, 3]);
  });

  it('checks the actual link host independent of the label', () => {
    expect(validLink('https://www.linkedin.com/in/example', 'LinkedIn')).toBe(true);
    expect(validLink('https://linkedin.com.example.test', 'LinkedIn')).toBe(false);
    expect(validLink('https://example.test')).toBe(true);
    expect(validLink('javascript:alert(1)')).toBe(false);
  });

  it('separates ignored issues from resolved checks without changing points', () => {
    const data = example();
    const start = readiness(data)!;
    expect(start.stage).toBe(0);
    data.ignoredChecks = ['ats-missing-email', 'ats-missing-phone'];
    const ignored = readiness(data)!;
    expect(ignored.score).toBe(start.score);
    expect(ignored.stage).toBe(1);
    data.personalInfo.email = 'applicant@example.test';
    expect(readiness(data)!.score).toBeGreaterThan(start.score);
    expect(readiness(data)!.rows[0].issue).toBeUndefined();
    expect(readiness(emptyStructuredResume())).toBeNull();
    data.education = [{ id: 'edu', degree: 'BA', details: '', institution: 'Sample School', dates: '2020 - 2024' }];
    expect(readiness(data)!.hasPhone).toBe(false);
  });

  it('computes placement for visible groups only and distinguishes jobs with identical titles', () => {
    const data = example();
    const result = jobResult(data, job);
    expect(result.mustHave.map(item => item.score).sort()).toEqual([100, 25]);
    expect(result.goodToHave[0].score).toBe(25);
    expect(result.score).toBe(51);
    data.hiddenSections = ['summary', 'projects'];
    expect(jobResult(data, job).mustHave.find(term => term.canonical === 'react')?.score).toBe(0);
    const other = { ...job, description: 'Required: Java, Kubernetes' };
    expect(jobResult(data, other).score).toBe(0);
    const text = serializeStructuredResume(data);
    expect(analyzeResume(text, job).matched.length).toBeGreaterThan(0);
    expect(analyzeResume(text, other).matched.length).toBe(0);
    expect(jobResult(data, { ...job, description: 'No listed tools' }).score).toBeNull();
  });

  it('blocks unsupported metrics or skills in proposed wording', () => {
    expect(unsafeRewrite('Built a React page', 'Created a React page')).toBe(false);
    expect(unsafeRewrite('Built a React page', 'Built a Java page')).toBe(true);
    expect(unsafeRewrite('Saved 5% of costs', 'Saved 50% of costs')).toBe(true);
  });

  it('omits empty groups and renders styled descriptions as plain ATS text', () => {
    const data = example();
    data.summary = '**Built React dashboards.**';
    data.skillGroups?.push({ label: 'Empty', values: [' '] });
    const text = serializeStructuredResume(data);
    expect(text).not.toContain('Empty');
    expect(text).not.toContain('**');
    expect(layoutResume(data).pages.flat().find(line => line.text === 'Built React dashboards.')?.style).toBe('bold');
  });

  it('exports selectable content across the actual preview pages without clipping to fit', async () => {
    const data = example();
    data.projects[0].bullets = Array.from({ length: 120 }, (_, i) => 'Delivered example feature number ' + (i + 1));
    const layout = layoutResume(data);
    expect(fitResume(data)).toBeNull();
    expect(layout.pages.length).toBeGreaterThan(1);
    const pdf = await getDocument({ data: new Uint8Array(layout.doc.output('arraybuffer')), useSystemFonts: true }).promise;
    try {
      expect(pdf.numPages).toBe(layout.pages.length);
      for (const [i, lines] of layout.pages.entries()) {
        const page = await pdf.getPage(i + 1);
        const content = await page.getTextContent();
        const text = content.items.map(item => 'str' in item ? item.str : '').join(' ');
        for (const line of lines.filter(item => item.text.includes('Delivered'))) {
          expect(text).toContain(line.text.substring(2));
          expect(line.y).toBeLessThan(layout.height - 40);
        }
      }
    } finally { await pdf.destroy(); }
  });
});
