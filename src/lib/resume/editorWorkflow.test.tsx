import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { jsPDF } from 'jspdf';
import { readResumePdf } from '../extractResumeText';
import { PersonalInformation } from '../../components/resume/PersonalInformation';
import { ResumePreview } from '../../components/resume/ResumePreview';
import { parseRawTextToStructured, serializeStructuredResume } from './parseResume';
import { createResumePdf } from './pdfExport';
import { createResumeReadGuard, readResumeDraft, resumeDraftKey, writeResumeDraft } from './editorDraft';

async function extract(bytes: ArrayBuffer) {
  const pdf = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise;
  try { return await readResumePdf(pdf); }
  finally { await pdf.destroy(); }
}

async function pdfTextPosition(bytes: ArrayBuffer, text: string) {
  const pdf = await getDocument({ data: new Uint8Array(bytes.slice(0)), useSystemFonts: true }).promise;
  try {
    const page = await pdf.getPage(1);
    const content = await page.getTextContent();
    const item = content.items.find((part) => 'str' in part && part.str === text);
    return item && 'transform' in item ? item.transform : null;
  } finally {
    await pdf.destroy();
  }
}

function syntheticResume() {
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
  pdf.setFont('times', 'normal');
  pdf.setFontSize(10);
  const rows: [number, string, string?][] = [
    [40, 'Example Applicant'],
    [56, 'Software Engineer'],
    [72, 'applicant@example.test'],
    [96, 'EXPERIENCE'],
    [110, 'Software Engineer | Internship', 'Aug 2024 - Oct 2024'],
    [124, 'EXAMPLE LAB'],
    [138, '• Built a content pipeline and maintained'],
    [152, 'the deployment process.'],
    [166, 'Technologies / Skills Used: React, PostgreSQL'],
    [184, 'EDUCATIONS'],
    [198, 'Sample University | Sample City', 'Jul 2021 - May 2025'],
    [212, 'B.Tech Software Engineering', 'CGPA: 8.03'],
    [226, 'Sample Junior College', 'Jun 2019 - Apr 2021'],
    [240, 'HSC Board', 'Percentage: 87%'],
    [258, 'SKILLS'],
    [272, 'Programming Languages: C++, Python, JavaScript'],
    [286, 'Developer Tools: Git, Docker'],
    [300, 'Concepts: Synchronization, Distributed Systems'],
    [318, 'PROJECTS'],
    [332, 'Sample Network | GitHub'],
    [346, '• Built a directory.'],
    [360, 'Technologies / Tools Used: React, Node.js'],
    [374, 'Sample Chess'],
    [388, '• Built a chess service.'],
    [402, '• Added a worker.'],
    [416, 'Technologies / Tools Used: JavaScript, Docker'],
  ];
  // Intentionally write bottom-first, right-side dates before titles.
  for (const [y, text, right] of rows.toReversed()) {
    if (right) pdf.text(right, 568, y, { align: 'right' });
    const x = y === 152 || y === 402 ? 58 : 44;
    pdf.text(text, x, y);
  }
  pdf.link(119, 324, 40, 12, { url: 'https://example.test/network' });
  pdf.addPage();
  pdf.text([
    'RELEVANT COURSES', 'Networks and databases', '',
    'CODING PROFILE', 'Example platform', '',
    'AWARDS & ACHIEVEMENTS', 'Finalist | Sample Hackathon Mar 2025', '• Recognised for a team project.', '',
    'COMMUNITY WORK', 'Mentored local students.',
  ], 44, 40);
  return pdf;
}

describe('resume editor workflow', () => {
  it('extracts a two-page PDF in visual order and maps fields to their own sections', async () => {
    const { text, pageStyle } = await extract(syntheticResume().output('arraybuffer'));
    const parsed = parseRawTextToStructured(text);
    expect(pageStyle).toMatchObject({ width: 612, height: 792, family: 'serif' });
    expect(parsed.personalInfo).toMatchObject({ name: 'Example Applicant', headline: 'Software Engineer' });
    expect(parsed.experience).toMatchObject([{
      company: 'EXAMPLE LAB', dates: 'Aug 2024 - Oct 2024', tech: 'React, PostgreSQL',
      bullets: ['Built a content pipeline and maintained the deployment process.'],
    }]);
    expect(parsed.education).toMatchObject([
      { institution: 'Sample University', location: 'Sample City', degree: 'B.Tech Software Engineering',
        dates: 'Jul 2021 - May 2025', details: 'CGPA: 8.03' },
      { institution: 'Sample Junior College', degree: 'HSC Board', details: 'Percentage: 87%' },
    ]);
    expect(parsed.projects).toMatchObject([
      { title: 'Sample Network | GitHub', links: ['https://example.test/network'], tech: 'React, Node.js' },
      { title: 'Sample Chess', bullets: ['Built a chess service.', '  Added a worker.'] },
    ]);
    expect(parsed.skillGroups?.find((group) => group.label === 'Concepts')?.values)
      .toEqual(['Synchronization', 'Distributed Systems']);
    expect(parsed.customSections?.map((section) => section.title))
      .toEqual(['RELEVANT COURSES', 'CODING PROFILE', 'AWARDS & ACHIEVEMENTS', 'COMMUNITY WORK']);
    expect(parsed.customSections?.[2].items).toContain('Finalist | Sample Hackathon Mar 2025');
    expect(parsed.warnings).toEqual([]);
  });

  it('renders and exports the latest edit, and reloads the full scoped draft', async () => {
    const { text, pageStyle } = await extract(syntheticResume().output('arraybuffer'));
    const original = { ...parseRawTextToStructured(text), pageStyle };
    const edited = { ...original, projects: original.projects.map((project, index) =>
      index === 1 ? { ...project, title: 'Edited Chess Service' } : project,
    ) };
    const cache = new Map<string, string>();
    const storage = { setItem: (key: string, value: string) => cache.set(key, value),
      getItem: (key: string) => cache.get(key) ?? null };
    const key = resumeDraftKey('user', 'job', 'resume');
    writeResumeDraft(storage, key, edited);
    expect(readResumeDraft(storage, key)).toEqual(edited);
    expect(readResumeDraft(storage, resumeDraftKey('user', 'different-job', 'resume'))).toBeNull();

    const html = renderToStaticMarkup(<ResumePreview data={edited} />);
    expect(html).toContain('Edited Chess Service');
    expect(html).toContain('Mentored local students.');
    expect(html).toContain('https://example.test/network');
    expect(html).not.toContain('Sample Chess');

    const editedPdf = createResumePdf(edited).output('arraybuffer');
    const baselinePdf = createResumePdf(original).output('arraybuffer');
    const position = await pdfTextPosition(editedPdf, 'Sample University | Sample City');
    expect(position).not.toBeNull();
    expect(position).toEqual(await pdfTextPosition(baselinePdf, 'Sample University | Sample City'));

    const result = await extract(editedPdf);
    expect(result.pageStyle).toMatchObject({ width: 612, height: 792 });
    expect(result.text).toContain('Edited Chess Service');
    expect(result.text.match(/Edited Chess Service/g)).toHaveLength(1);
    expect(result.text).not.toContain('Sample Chess');
    expect(result.text).toContain('Mentored local students.');
    expect(result.text.indexOf('SKILLS')).toBeLessThan(result.text.indexOf('PROJECTS'));
    expect(serializeStructuredResume(original)).toContain('Sample Chess');
  });

  it('preserves the page size and paginates when an edit exceeds the page', () => {
    const record = parseRawTextToStructured('Example Applicant\nEXPERIENCE\nEngineer\nSample Lab\n• Built an app.');
    record.experience[0].bullets[0] = 'Expanded context with additional detail. '.repeat(600);
    expect(createResumePdf(record).getNumberOfPages()).toBeGreaterThan(1);
  });

  it('reports image-only or empty extraction without fabricating entries', async () => {
    const pdf = new jsPDF();
    pdf.rect(20, 20, 35, 40, 'F');
    const { text } = await extract(pdf.output('arraybuffer'));
    const parsed = parseRawTextToStructured(text);
    expect(parsed.experience).toEqual([]);
    expect(parsed.parseConfidence).toBe('low');
    expect(parsed.warnings[0]).toContain('No selectable text');
  });

  it('invalidates results after a manual edit, a second read, or a session switch', () => {
    const first = createResumeReadGuard();
    const readFromOldSession = first.start();
    first.invalidate();
    expect(first.isCurrent(readFromOldSession)).toBe(false);

    const second = createResumeReadGuard();
    const slow = second.start();
    const next = second.start();
    expect(second.isCurrent(slow)).toBe(false);
    expect(second.isCurrent(next)).toBe(true);
    second.invalidate();
    expect(second.isCurrent(next)).toBe(false);
  });
});

describe('personal information form', () => {
  it('opens an older draft with its name, contact details and custom link intact', () => {
    const data = parseRawTextToStructured('Asha Rao\nasha@example.test');
    const info = { ...data.personalInfo, name: 'Asha Rao', email: 'asha@example.test', extra: ['Existing address'], links: ['https://example.test'] };
    const html = renderToStaticMarkup(<PersonalInformation info={info} change={() => {}} pending={() => {}} />);
    for (const value of ['Asha', 'Rao', 'asha@example.test', 'Existing address', 'https://example.test']) {
      expect(html).toContain(value);
    }
  });

  it('restores structured personal details and includes the location in resume text', () => {
    const data = parseRawTextToStructured('Asha Rao\nasha@example.test');
    Object.assign(data.personalInfo, {
      firstName: 'Asha', lastName: 'Rao', city: 'Pune', state: 'Maharashtra', country: 'India',
      photo: 'data:image/jpeg;base64,example',
    });
    let stored = '';
    writeResumeDraft({ setItem: (_, value) => { stored = value; } }, 'resume', data);
    const restored = readResumeDraft({ getItem: () => stored }, 'resume')!;
    expect(restored.personalInfo).toEqual(data.personalInfo);
    const text = serializeStructuredResume(restored);
    expect(text).toContain('Pune, Maharashtra, India');
    expect(text).not.toContain('base64');
  });
});
