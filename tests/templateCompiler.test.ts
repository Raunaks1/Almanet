import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TemplatePanel } from '../src/components/resume/TemplatePanel';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { emptyStructuredResume } from '../src/types/resume';
import { applyResumeTemplate, pageSettings, resumeTemplates } from '../src/lib/resume/templates';
import { createdPreview } from '../src/components/resume/createdPreview';
import { compiledRegions, interactiveLayout } from '../src/components/resume/workspaceModel';
import { paperRegions } from '../src/components/resume/paperRegions';
import { bindPaperField } from '../src/components/resume/paperBindings';
import { jakesLatex } from '../src/lib/resume/jakesLatex';

const contentTemplates = ['low', 'medium', 'bulky'];

it('offers only the five guided templates even when the current draft uses a retired layout', () => {
  const saved = applyResumeTemplate(emptyStructuredResume(), resumeTemplates.find(t => t.id === 'mnit')!);
  for (const data of [emptyStructuredResume(), saved]) {
    const panel = renderToStaticMarkup(createElement(TemplatePanel, { data, change: () => {}, autoContinue: true }));
    expect(panel).toContain('5 free templates');
    expect(panel).not.toContain('>Professional</button>');
    const previews = Array.from(panel.matchAll(/<img [^>]*src="[^"]*resume-tex\/([^"]+)\.png"/g), match => match[1]);
    expect(previews).toEqual(['jakes', 'iitm-compact', ...contentTemplates]);
    if (data === saved) expect(panel).toContain('<strong>NIT Jaipur</strong>');
  }
});

// Exercise the shipped distribution. Checking the generated TeX alone cannot detect a missing font.
function compileOffline(source: string): Promise<Uint8Array> {
  const root = resolve('public/resume-tex');
  const workerSource = readFileSync(resolve(root, 'swiftlatexpdftex.js'), 'utf8');
  return new Promise((resolvePdf, reject) => {
    const worker = {
      fetch: async (url: string) => new Response(readFileSync(resolve(root, '.' + new URL(url).pathname)), {
        headers: { 'Content-Type': 'application/wasm' },
      }),
      atob, WebAssembly, TextDecoder, TextEncoder, performance, setTimeout, clearTimeout,
      location: { href: 'https://almanet.test/swiftlatexpdftex.js' },
      importScripts() {},
      XMLHttpRequest: class {
        url = '';
        status = 404;
        response?: ArrayBuffer;
        open(_method: string, url: string) { this.url = url; }
        getResponseHeader() { return null; }
        send() {
          try {
            const file = readFileSync(resolve(root, '.' + new URL(this.url).pathname));
            this.response = Uint8Array.from(file).buffer;
            this.status = 200;
          } catch { this.status = 404; }
        }
      },
      onmessage: (_event: { data: Record<string, string> }) => {},
      postMessage(message: { cmd?: string; result: string; pdf?: ArrayBuffer; log?: string }) {
        if (!message.cmd && message.result === 'ok') {
          queueMicrotask(() => {
            try {
              for (const data of [
                { cmd: 'loadpackages', files: JSON.parse(gunzipSync(readFileSync(resolve(root, 'packages.json.gz'))).toString()) },
                { cmd: 'settexliveurl', url: 'https://almanet.test/' },
                { cmd: 'writefile', url: 'main.tex', src: source },
                { cmd: 'compilelatex' },
              ] as Record<string, string>[]) worker.onmessage({ data });
            } catch (error) { reject(error); }
          });
        } else if (message.cmd === 'compile') {
          if (message.pdf) resolvePdf(new Uint8Array(message.pdf));
          else reject(new Error(message.log?.slice(-1500)));
        }
      },
    };
    runInNewContext(workerSource, Object.assign(worker, { self: worker }));
  });
}

it.each(['jakes', 'sourabh', 'iitm-compact', 'mnit', ...contentTemplates])('renders imported PDF symbols in %s with bundled fonts', async templateId => {
  const data = emptyStructuredResume();
  data.pageStyle = { width: 612, height: 792, margin: 32, bodySize: 10, family: 'serif', templateId };
  data.personalInfo.name = 'Example Applicant';
  data.personalInfo.extra = ['\u0083 Contact'];
  data.education = [{ id: 'school', institution: 'Shah and Anchor Kutchhi Engineering College, Mumbai, Maharashtra', degree: 'B.Tech. in Information Technology', dates: 'Jul 2023 – May 2027', details: 'CGPA 8.03' }];
  data.projects = [{ id: 'example', title: 'Example | Platform § Repository', dates: '', tech: 'TypeScript', bullets: ['Review → approve • deploy'] }];
  const pdf = await getDocument({ data: await compileOffline(jakesLatex(data, false, true)) }).promise;
  try {
    expect(pdf.numPages).toBeGreaterThan(0);
    if (templateId === 'iitm-compact') {
      const page = await pdf.getPage(1);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if ('str' in item && item.str.trim()) {
          expect(item.transform[4] + item.width).toBeLessThanOrEqual(page.view[2] + 1);
        }
      }
    }
    expect(await pdf.getDestination('edit-projects:0')).toBeTruthy();
  } finally { await pdf.destroy(); }
});

it.each(['jakes', 'sourabh', 'iitm-compact', 'mnit', ...contentTemplates])('exports rich descriptions and their link targets in %s', async templateId => {
  const data = emptyStructuredResume();
  data.pageStyle = { width: 612, height: 792, margin: 32, bodySize: 10, family: 'serif', templateId };
  const rich = { plain: 'Review results', doc: { type: 'doc', content: [
    { type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph', attrs: { textAlign: 'right' }, content: [
      { type: 'text', text: 'Review ', marks: [{ type: 'bold' }, { type: 'italic' }] },
      { type: 'text', text: 'results', marks: [{ type: 'underline' }, { type: 'superscript' },
        { type: 'textStyle', attrs: { fontSize: '16px' } }, { type: 'link', attrs: { href: 'https://example.org/results' } }] },
    ] }] }] },
  ] } };
  data.personalInfo.name = 'Example Applicant';
  data.summary = rich.plain; data.richSummary = rich;
  data.education = [{ id: 'edu', institution: 'Example College', degree: 'BS', dates: '2024', details: 'Grade: A\n' + rich.plain, richDescription: rich }];
  data.projects = [{ id: 'project', title: 'Field guide', tech: 'TS', dates: '2025', bullets: [rich.plain], richDescription: rich }];
  data.experience = [{ id: 'job', title: 'Engineer', company: 'Example', notes: ['Hybrid'], dates: '2024', bullets: [rich.plain], richDescription: rich }];
  const file = await getDocument({ data: await compileOffline(jakesLatex(data)) }).promise;
  try {
    const annotations = (await Promise.all(Array.from({ length: file.numPages }, async (_, i) =>
      (await file.getPage(i + 1)).getAnnotations()))).flat();
    expect(annotations.filter(a => a.url === 'https://example.org/results').length).toBeGreaterThanOrEqual(4);
  } finally { await file.destroy(); }
}, 15000);

it('keeps a formatted experience bullet below the employer at the original bullet indent', async () => {
  const data = emptyStructuredResume();
  data.personalInfo.name = 'Example Applicant';
  data.pageStyle = { width: 612, height: 792, margin: 32, bodySize: 10, family: 'serif', templateId: 'jakes' };
  const plain = 'Delivered a working platform';
  data.experience = [{ id: 'job', title: 'Engineer', company: 'Example Studio', dates: '2025', bullets: [plain] }];
  async function placement() {
    const pdf = await getDocument({ data: await compileOffline(jakesLatex(data)) }).promise;
    try {
      const content = await (await pdf.getPage(1)).getTextContent();
      const position = (word: string) => {
        for (const item of content.items) if ('str' in item && item.str.includes(word)) return item.transform;
        throw new Error('Missing PDF text ' + word);
      };
      const bullet = position('Delivered');
      return { indent: bullet[4], gap: position('Example Studio')[5] - bullet[5] };
    } finally { await pdf.destroy(); }
  }
  const original = await placement();
  data.experience[0].richDescription = { plain, doc: { type: 'doc', content: [{ type: 'bulletList', content: [
    { type: 'listItem', content: [{ type: 'paragraph', content: [
      { type: 'text', text: 'Delivered ' }, { type: 'text', text: 'a working platform', marks: [{ type: 'bold' }] },
    ] }] },
  ] }] } };
  const edited = await placement();
  expect(edited.gap).toBeGreaterThanOrEqual(original.gap - 1);
  expect(Math.abs(edited.indent - original.indent)).toBeLessThan(1);
}, 15000);

it('replaces preview hints as a new draft changes and respects hidden sections', () => {
  const draft = emptyStructuredResume();
  const documentText = () => interactiveLayout(createdPreview(draft)).layout.pages.flat().map(line => line.text).join(' ');
  expect(documentText()).toContain('[Your name]');
  expect(documentText()).toContain('[Employer]');
  expect(draft).toEqual(emptyStructuredResume());
  draft.personalInfo.name = 'Alex Lee';
  draft.hiddenSections = ['experience'];
  expect(documentText()).toContain('Alex Lee');
  expect(documentText()).not.toContain('[Your name]');
  expect(documentText()).not.toContain('[Employer]');
  expect(documentText()).toContain('[Project title]');
});

it.each(['sourabh', 'mnit'])('shows the blank draft in the selected %s template', async templateId => {
  const data = emptyStructuredResume();
  data.pageStyle = { width: 612, height: 792, margin: 32, bodySize: 10, family: 'serif', templateId };
  const pdf = await getDocument({ data: await compileOffline(jakesLatex(createdPreview(data))) }).promise;
  try {
    const page = await pdf.getPage(1);
    const text = (await page.getTextContent()).items.map(item => 'str' in item ? item.str : '').join(' ');
    expect(text.toLowerCase()).toContain('your name');
    expect(text.toLowerCase()).toContain('position title');
  } finally { await pdf.destroy(); }
}, 15000);

function madrasDraft() {
  return applyResumeTemplate(emptyStructuredResume(), resumeTemplates.find(t => t.id === 'iitm-compact')!);
}

it('matches the IIT Madras draft proportions and provides separate edit targets in both skills columns', async () => {
  const data = madrasDraft();
  const pdf = await getDocument({ data: await compileOffline(jakesLatex(createdPreview(data), true)) }).promise;
  try {
    expect(data).toEqual(madrasDraft());
    expect(pdf.numPages).toBe(1);
    const page = await pdf.getPage(1);
    const [,, width, height] = page.view;
    const scale = 1610 / width;
    const spans = (await page.getTextContent()).items.flatMap(item => 'str' in item && item.str.trim() ? [item] : []);
    const content = spans.map(span => span.str).join(' ');
    for (const phrase of ['[First Name] [Last Name]', 'Indian Institute of Technology Madras (India)',
      '[City, State, Country]', '[Phone Number]', '[Email]', '[Link]', '[Job Title]', '[Employment Type]',
      '[Organization Name]', '[Mention work tenure]', '[Institution / Board]', '[%/CGPA]', '[Year]',
      '[Project Name]', '[Role / Guide]', '[Mention project tenure]', 'Keywords:', '[Add Languages]']) {
      expect(content).toContain(phrase);
    }
    expect(content).not.toMatch(/Your name|Your skills|Certifications|[{}]/);
    // Coordinates relative to the paper in the reference image, independent of editor zoom.
    for (const [title, y] of [['Professional Summary', 296], ['Work Experience', 417], ['Education', 645],
      ['Projects', 842], ['Skills', 1071]] as const) {
      const item = spans.find(span => span.str === title)!;
      expect(item, title).toBeDefined();
      expect(Math.abs(item.transform[4] * scale - 71), title).toBeLessThan(3);
      expect(Math.abs((height - item.transform[5]) * scale - y), title).toBeLessThan(5);
    }
    for (const [title, center] of [['Program', 328], ['Institution/Board', 864], ['%/CGPA', 1246], ['Year', 1443]] as const) {
      const item = spans.find(span => span.str === title)!;
      expect(Math.abs((item.transform[4] + item.width / 2) * scale - center), title).toBeLessThan(4);
    }
    const targets = await pdf.getDestinations();
    const skills = Array.from({ length: 6 }, (_, index) => {
      const dest = targets['edit-skills:' + index];
      return { key: 'skills', index, x: dest[2], y: dest[3] };
    });
    const regions = compiledRegions(skills, height, targets['content-end'][3]);
    for (const i of [0, 2, 4]) {
      const left = regions[i], right = regions[i + 1];
      expect(left.top).toBe(right.top);
      expect(left.height).toBe(right.height);
      expect(left.height).toBeGreaterThan(1);
      expect(left.height).toBeLessThan(2);
      expect(left.left + left.width).toBeLessThanOrEqual(right.left);
      expect(skills[i].x).toBeLessThan(width / 2);
      expect(skills[i + 1].x).toBeGreaterThan(width / 2);
    }
  } finally { await pdf.destroy(); }
}, 15000);

it('uses real Madras fields, links and custom headings, omitting hidden rows and prompts on export', async () => {
  const data = madrasDraft();
  data.personalInfo = { ...data.personalInfo, name: 'Mira Rao', email: 'mira@example.org', city: 'Chennai', headline: 'Software engineer' };
  data.hiddenSections = ['summary'];
  data.sectionOrder = [{ kind: 'experience', title: 'Industry Experience' }];
  data.experience = [{ id: 'role', title: 'Developer', notes: ['Employment type: Full-time', 'Location type: Hybrid'],
    company: 'Example Studio', location: 'Pune', dates: '2025', bullets: ['Built a search tool.'], tech: 'Python' }];
  data.education = [{ id: 'a', institution: 'School of Design', location: 'Mumbai', degree: 'B.Des.', dates: '2024',
    details: 'CGPA: 8.6/10\nStudent representative' }];
  data.projects = [{ id: 'b', title: 'Field Guide', tech: 'Go', dates: '2025', notes: ['Role: Project lead'],
    bullets: [], links: ['https://example.org/guide'] }];
  data.skillGroups = [{ label: 'Hidden', values: ['Secret'], hidden: true }, { label: 'Languages', values: ['Tamil'] }];
  for (const draft of [true, false]) {
    const pdf = await getDocument({ data: await compileOffline(jakesLatex(data, draft)) }).promise;
    try {
      const page = await pdf.getPage(1);
      const content = (await page.getTextContent()).items.flatMap(item => 'str' in item && item.str.trim() ? [item.str] : []).join(' ');
      expect(content).toMatch(/Mira Rao.*Software engineer.*Chennai.*mira@example.org.*Industry Experience.*Developer.*2025.*Full-time.*Example Studio.*Hybrid.*Pune.*Python/);
      expect(content).toMatch(/B.Des.*School of Design.*Mumbai.*8.6\/10.*2024.*Student representative.*Field Guide.*Project lead.*Go.*Tamil/);
      expect(content).not.toMatch(/Professional Summary|First Name|Organization Name|Mention work tenure|Add Languages|Hidden|Secret|[{}]/);
      expect(content.includes('[Add Project Description]')).toBe(draft);
      if (!draft) expect(content).not.toContain('[');
      expect(await pdf.getDestination('edit-skills:0')).toBeNull();
      expect(await pdf.getDestination('edit-skills:1')).toBeTruthy();
      expect((await page.getAnnotations()).map(a => a.url)).toEqual(expect.arrayContaining(['mailto:mira@example.org', 'https://example.org/guide']));
    } finally { await pdf.destroy(); }
  }
}, 15000);

it('presents a filled IIT Madras sample from the same layout in the gallery', async () => {
  const gallery = renderToStaticMarkup(createElement(TemplatePanel, { data: madrasDraft(), change: () => {}, autoContinue: true }));
  expect(gallery).toContain('resume-tex/iitm-compact.png');
  const pdf = await getDocument({ data: new Uint8Array(readFileSync('public/resume-tex/iitm-compact.pdf')) }).promise;
  try {
    expect(pdf.numPages).toBe(1);
    const page = await pdf.getPage(1);
    const content = (await page.getTextContent()).items.flatMap(item => 'str' in item ? [item.str] : []).join(' ');
    expect(content).toMatch(/Technology Madras.*Professional Summary.*Work Experience.*Education.*Institution\/Board.*Projects.*Skills/);
    expect(content).not.toContain('[');
  } finally { await pdf.destroy(); }
});

function jakeDraft() {
  return applyResumeTemplate(emptyStructuredResume(), resumeTemplates.find(t => t.id === 'jakes')!);
}

it('lays out the Jake draft at the reference proportions with working editor targets', async () => {
  const data = jakeDraft();
  const pdf = await getDocument({ data: await compileOffline(jakesLatex(createdPreview(data), true)) }).promise;
  try {
    expect(data).toEqual(jakeDraft());
    expect(pdf.numPages).toBe(1);
    const page = await pdf.getPage(1);
    const spans = (await page.getTextContent()).items.flatMap(item => 'str' in item && item.str.trim() ? [item] : []);
    const content = spans.map(span => span.str).join(' ');
    const [,, width, height] = page.view;
    for (const phrase of ['[First Name] [Last Name]', 'one-line professional headline', '[Phone Number]', '[Email]', '[Link]',
      'City, State/Country', '[Organization Name]', '[Employment Type]', '[Location Type]', 'Technologies / Skills Used:',
      '[Institution Name]', 'CGPA:', '[Project Name]', 'Technologies / Tools Used:', 'Programming Languages:',
      'Frameworks & Libraries:', 'Tools & Platforms:', 'Databases:', 'Soft Skills:', 'Languages:']) {
      expect(content).toContain(phrase);
    }
    // Baselines measured relative to the 1610px paper in the supplied editor screenshot.
    const headings = [['Professional Summary', 242], ['Work Experience', 344], ['Education', 546],
      ['Projects', 746], ['Skills', 947]] as const;
    for (const [title, baseline] of headings) {
      const span = spans.find(item => item.str === title)!;
      expect(span, title).toBeDefined();
      expect(Math.abs(span.transform[4] * 1610 / width - 71), title).toBeLessThan(3);
      expect(Math.abs((height - span.transform[5]) * 1610 / width - baseline), title).toBeLessThan(6);
    }
    const name = spans[0];
    expect(name.transform[4] + name.width / 2).toBeCloseTo(width / 2, 0);
    const targets = await pdf.getDestinations();
    const keys = ['contact:0', 'summary', 'summary:0', 'experience', 'experience:0', 'education', 'education:0',
      'projects', 'projects:0', 'skills', 'skills:0', 'skills:1', 'skills:2', 'skills:3', 'skills:4', 'skills:5'];
    let previous = height;
    for (const key of keys) {
      const y = targets['edit-' + key][3];
      expect(y, key).toBeLessThan(previous);
      previous = y;
    }
    expect(targets['edit-contact:0'][3]).toBeGreaterThan(height - 30);
  } finally { await pdf.destroy(); }
}, 15000);

it('replaces Jake prompts, preserves hidden and renamed sections and keeps prompts out of the PDF', async () => {
  const data = jakeDraft();
  data.personalInfo = { ...data.personalInfo, name: 'Mira Vale', firstName: 'Mira', lastName: 'Vale', phone: '202-555-0142', city: 'Pune' };
  data.summary = 'Builds offline tools.';
  data.sectionOrder = [{ kind: 'experience', title: 'Industry Experience' }];
  data.hiddenSections = ['education'];
  data.experience = [
    { id: 'hide', title: 'Hidden position', company: 'Hidden employer', dates: '', bullets: [], hidden: true },
    { id: 'job', title: 'Engineer', company: 'Cedarline Systems', dates: '2024', bullets: ['Built a search tool.'],
      location: 'Mumbai', notes: ['Employment type: Full-time', 'Location type: Hybrid', 'Field research'], tech: 'Python' },
  ];
  data.projects = [{ id: 'p', title: 'Tide Ledger', notes: ['Role: Lead Developer'], dates: '2024', tech: 'SQLite',
    bullets: [], links: ['https://example.org/tides'] }];
  data.skillGroups = [{ label: 'Hidden skills', values: ['Secret'], hidden: true }, { label: 'Languages', values: ['English'] }];
  for (const preview of [true, false]) {
    const pdf = await getDocument({ data: await compileOffline(jakesLatex(data, preview)) }).promise;
    try {
      const page = await pdf.getPage(1);
      const spans = (await page.getTextContent()).items.flatMap(item => 'str' in item && item.str.trim() ? [item] : []);
      const text = spans.map(item => item.str).join(' ');
      expect(text).toMatch(/Mira Vale.*Industry Experience.*Cedarline Systems.*Engineer.*Full-time.*Hybrid.*Mumbai.*Field research.*Python.*Professional Summary.*Tide Ledger.*Lead Developer.*SQLite.*English/);
      expect(text).not.toMatch(/Hidden|Secret|Education|First Name|Job Title|Organization Name|Add Languages/);
      expect(text.includes('[Add Project Description]')).toBe(preview);
      if (!preview) expect(text).not.toContain('[');
      expect(await pdf.getDestination('edit-experience:0')).toBeNull();
      expect(await pdf.getDestination('edit-experience:1')).toBeTruthy();
      expect(await pdf.getDestination('edit-skills:1')).toBeTruthy();
      expect((await page.getAnnotations()).some(link => link.url === 'https://example.org/tides')).toBe(true);
      const company = spans.find(item => item.str === 'Cedarline Systems')!;
      const date = spans.find(item => item.str === '2024')!;
      expect(company.transform[5]).toBeCloseTo(date.transform[5], 0);
      expect(date.transform[4] + date.width).toBeCloseTo(page.view[2] - 34.5, 0);
    } finally { await pdf.destroy(); }
  }
}, 15000);

it('shows the Jake gallery sample with the same headings and margins as the live template', async () => {
  const gallery = renderToStaticMarkup(createElement(TemplatePanel, { data: jakeDraft(), change: () => {}, autoContinue: true }));
  expect(gallery).toContain('resume-tex/jakes.png');
  const pdf = await getDocument({ data: new Uint8Array(readFileSync('public/resume-tex/jakes.pdf')) }).promise;
  try {
    expect(pdf.numPages).toBe(1);
    const page = await pdf.getPage(1);
    const items = (await page.getTextContent()).items.flatMap(item => 'str' in item && item.str.trim() ? [item] : []);
    const headings = items.filter(item => Math.abs(item.transform[4] - 27) < .5);
    expect(headings.map(item => item.str)).toEqual(['Professional Summary', 'Work Experience', 'Education', 'Projects', 'Skills']);
    expect(items.map(item => item.str).join(' ')).not.toContain('[');
    expect(items.every(item => item.transform[4] + item.width <= page.view[2])).toBe(true);
  } finally { await pdf.destroy(); }
});

it.each(['jakes', 'iitm-compact', ...contentTemplates])('exports a blank %s draft without prompts and paginates long entries', async templateId => {
  const data = applyResumeTemplate(emptyStructuredResume(), resumeTemplates.find(t => t.id === templateId)!);
  const empty = await getDocument({ data: await compileOffline(jakesLatex(data)) }).promise;
  try {
    expect(empty.numPages).toBe(1);
    const items = (await (await empty.getPage(1)).getTextContent()).items;
    if (templateId !== 'iitm-compact') expect(items).toHaveLength(0);
    else expect(items.map(item => 'str' in item ? item.str : '').join('').trim()).toBe('Indian Institute of Technology Madras (India)');
  } finally { await empty.destroy(); }
  data.experience = [{ id: 'job', company: 'Example Studio', title: 'Researcher', dates: '2025',
    bullets: Array.from({ length: 100 }, (_, i) => 'Survey record ' + i) }];
  const pdf = await getDocument({ data: await compileOffline(jakesLatex(data)) }).promise;
  try {
    expect(pdf.numPages).toBeGreaterThan(1);
    const last = await pdf.getPage(pdf.numPages);
    expect((await last.getTextContent()).items.some(item => 'str' in item && item.str.includes('Survey record 99'))).toBe(true);
  } finally { await pdf.destroy(); }
}, 15000);

const bulky = resumeTemplates.find(t => t.id === 'bulky')!;
const bulkyDraft = () => applyResumeTemplate(emptyStructuredResume(), bulky);

it('matches the Bulky reference sheet and exposes the correct editable fields', async () => {
  const data = bulkyDraft();
  const doc = await getDocument({ data: await compileOffline(jakesLatex(createdPreview(data), true)) }).promise;
  try {
    expect(doc.numPages).toBe(1);
    const page = await doc.getPage(1);
    const [,, width, height] = page.view;
    const scale = 1610 / width;
    const spans = (await page.getTextContent()).items.flatMap(item => 'str' in item && item.str.trim() ? [item] : []);
    // Measured relative to the paper, independent of browser zoom or sidebar width.
    for (const [title, y] of [['PROFESSIONAL SUMMARY', 235], ['WORK EXPERIENCE', 335],
      ['EDUCATION', 533], ['PROJECTS', 697], ['SKILLS', 894]] as const) {
      const span = spans.find(s => s.str === title)!;
      expect(Math.abs(span.transform[4] * scale - 71)).toBeLessThan(3);
      expect(Math.abs((height - span.transform[5]) * scale - y)).toBeLessThan(5);
    }
    for (const [label, x] of [['Year', 221], ['Degree', 586], ['Institute', 1025], ['CGPA/MARKS', 1385]] as const) {
      const span = spans.find(s => s.str === label)!;
      expect(Math.abs((span.transform[4] + span.width / 2) * scale - x)).toBeLessThan(8);
    }
    const content = spans.map(s => s.str).join(' ');
    for (const phrase of ['[First Name] [Last Name]', '[City, State/Country]', '[Employment Type]',
      '[Location Type]', '[Education tenure]', '[Mention your score]', 'Technologies / Skills Used',
      'Technologies / Tools Used', '[Programming Languages]', '[Frameworks & Libraries]', '[Languages]']) {
      expect(content).toContain(phrase);
    }
    expect(content).not.toMatch(/CERTIFICATIONS|Your skills|Your name/);
    const points = new Map(Object.entries(await doc.getDestinations()).map(([name, d]) =>
      [name, { x: d[2], y: d[3], page: 1 }]));
    const regions = paperRegions(points, width, height, data.pageStyle!);
    expect(regions).toHaveLength(32);
    expect(regions.filter(r => r.key === 'skills')).toHaveLength(6);
    for (const region of regions) {
      expect(bindPaperField(data, region), region.id).toBeDefined();
      expect(region.left + region.width).toBeLessThanOrEqual(1);
      expect(region.height).toBeGreaterThan(0);
    }
    expect(data).toEqual(bulkyDraft());
  } finally { await doc.destroy(); }
}, 15000);

it.each(contentTemplates)('preserves %s edits, rich descriptions, row identities, links and user order on export', async templateId => {
  const data = applyResumeTemplate(emptyStructuredResume(), resumeTemplates.find(t => t.id === templateId)!);
  data.personalInfo.name = 'Asha Mehra';
  data.personalInfo.links = ['https://example.org/profile'];
  data.personalInfo.email = 'asha@example.org';
  data.sectionOrder = [{ kind: 'education', title: 'Qualifications' }];
  data.hiddenSections = ['summary'];
  data.experience = [{ id: 'hidden', title: 'Secret role', company: '', dates: '', hidden: true, bullets: [] },
    { id: 'shown', title: 'Engineer', company: 'Visible company', dates: '2025', tech: 'Python', bullets: ['Delivered software.'] }];
  data.education = [{ id: 'school', institution: 'Shah and Anchor Kutchhi Engineering College, Mumbai, Maharashtra',
    degree: 'Bachelor of Technology in Computer Science', details: 'Percentage: 85%\nAwarded a scholarship', dates: '2020 – 2024' }];
  data.projects = [{ id: 'a', title: 'Portal', dates: '', bullets: [], links: ['https://example.org/portal'], tech: 'TypeScript' }];
  data.skillGroups = [{ label: 'Secret', values: ['Never print'], hidden: true }, { label: 'Languages', values: ['English'] }];
  const edited = bindPaperField(data, { key: 'education', index: 0, field: 'grade' })!.update('92%');
  expect(edited.education[0].details).toBe('Percentage: 92%\nAwarded a scholarship');
  const doc = await getDocument({ data: await compileOffline(jakesLatex(edited)) }).promise;
  try {
    const page = await doc.getPage(1);
    const spans = (await page.getTextContent()).items.flatMap(item => 'str' in item ? [item] : []);
    const text = spans.map(s => s.str).join(' ');
    expect(text).toMatch(/Asha Mehra.*QUALIFICATIONS.*92%.*Awarded a scholarship.*WORK EXPERIENCE.*Engineer.*Python.*Portal.*English/);
    expect(text).not.toMatch(/\[|Secret|Never print|PROFESSIONAL SUMMARY|Mention|Skills Used :\s*$/);
    expect(spans.every(s => s.transform[4] + s.width < page.view[2])).toBe(true);
    expect((await page.getAnnotations()).map(a => a.url)).toEqual(expect.arrayContaining([
      'https://example.org/profile', 'mailto:asha@example.org', 'https://example.org/portal']));
    expect(Object.keys(await doc.getDestinations()).some(k => k.startsWith('field-'))).toBe(false);
  } finally { await doc.destroy(); }
  const preview = jakesLatex(edited, true);
  expect(preview).toContain('field-experience:1:title');
  expect(preview).not.toContain('field-experience:0:title');
  expect(preview).toContain('field-skills:1:values');
  expect(preview).not.toContain('field-skills:0:values');
}, 15000);

it.each(contentTemplates)('offers a filled %s sample and the original page controls', async templateId => {
  const data = applyResumeTemplate(emptyStructuredResume(), resumeTemplates.find(t => t.id === templateId)!);
  const gallery = renderToStaticMarkup(createElement(TemplatePanel, { data, change: () => {}, autoContinue: true }));
  for (const label of ['resume-tex/' + templateId + '.png', 'Fit to one page', 'Line spacing', 'Paper size', 'Section spacing']) expect(gallery).toContain(label);
  const pdf = await getDocument({ data: new Uint8Array(readFileSync('public/resume-tex/' + templateId + '.pdf')) }).promise;
  try {
    expect(pdf.numPages).toBe(1);
    const page = await pdf.getPage(1);
    const content = (await page.getTextContent()).items.flatMap(item => 'str' in item ? [item.str] : []).join(' ');
    expect(content).toMatch(/PROFESSIONAL SUMMARY.*WORK EXPERIENCE.*EDUCATION.*CGPA.*PROJECTS.*SKILLS/);
    expect(content.includes('CGPA/MARKS')).toBe(templateId === 'bulky');
    expect(content).not.toContain('[');
  } finally { await pdf.destroy(); }
});

it.each(contentTemplates)('applies %s page controls to the compiler, including the largest type setting', async templateId => {
  const data = applyResumeTemplate(emptyStructuredResume(), resumeTemplates.find(t => t.id === templateId)!);
  data.pageStyle = { ...data.pageStyle!, family: 'sans-serif', margin: 72, width: 612, height: 792,
    bodySize: 14, leading: 1.48, sectionSpacing: .8, accent: '#5757aa' };
  const doc = await getDocument({ data: await compileOffline(jakesLatex(data, true)) }).promise;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      expect(page.view[2]).toBeCloseTo(612, 1);
      expect(page.view[3]).toBeCloseTo(792, 1);
      for (const span of (await page.getTextContent()).items) {
        if ('str' in span && span.str.trim()) {
          expect(span.transform[4] + span.width, span.str).toBeLessThanOrEqual(542);
        }
      }
    }
  } finally { await doc.destroy(); }
}, 15000);

it('binds blank Bulky fields without changing the source or dropping adjacent data', () => {
  const draft = bulkyDraft();
  let data = draft;
  function type(key: string, field: string, value: string, index = 0) {
    data = bindPaperField(data, { key, field, index })!.update(value);
  }
  type('contact', 'firstName', 'Mira');
  type('contact', 'lastName', 'Rao');
  type('contact', 'location', 'Mumbai, Maharashtra, India');
  type('contact', 'url0', 'https://example.org');
  type('experience', 'employment', 'Full-time');
  type('experience', 'workplace', 'Remote');
  type('experience', 'title', 'Developer');
  type('education', 'grade', '8.6');
  type('education', 'institution', 'Example college');
  type('projects', 'title', 'Maps');
  type('projects', 'role', 'Designer');
  type('projects', 'url0', 'https://example.org/map');
  type('skills', 'values', 'Hindi, English', 5);
  expect(draft).toEqual(bulkyDraft());
  expect(data.personalInfo).toMatchObject({ name: 'Mira Rao', country: 'India', links: ['https://example.org'] });
  expect(data.experience).toHaveLength(1);
  expect(data.experience[0]).toMatchObject({ title: 'Developer', notes: ['Employment type: Full-time', 'Location type: Remote'] });
  expect(data.education[0]).toMatchObject({ details: 'CGPA: 8.6', institution: 'Example college' });
  expect(data.projects[0]).toMatchObject({ title: 'Maps', notes: ['Role: Designer'], links: ['https://example.org/map'] });
  expect(data.skillGroups?.[5].values).toEqual(['Hindi', 'English']);
  expect(JSON.stringify(data)).not.toContain('Mention');
});

it.each([
  { id: 'low', baselines: [282, 410, 660, 868, 1118], prompt: '' },
  { id: 'medium', baselines: [240, 346, 555, 730, 939], prompt: 'Add ' },
])('matches the $id reference layout and binds its fields to the correct entries', async ({ id, baselines, prompt }) => {
  const template = resumeTemplates.find(t => t.id === id)!;
  const data = applyResumeTemplate(emptyStructuredResume(), template);
  const doc = await getDocument({ data: await compileOffline(jakesLatex(createdPreview(data), true)) }).promise;
  try {
    expect(doc.numPages).toBe(1);
    const page = await doc.getPage(1);
    const [,, width, height] = page.view;
    const scale = 1610 / width;
    const spans = (await page.getTextContent()).items.flatMap(item => 'str' in item && item.str.trim() ? [item] : []);
    // Compare against the reference using the width of the paper, independent of screen zoom.
    const headings = ['PROFESSIONAL SUMMARY', 'WORK EXPERIENCE', 'EDUCATION', 'PROJECTS', 'SKILLS'];
    for (const [index, title] of headings.entries()) {
      const heading = spans.find(span => span.str === title)!;
      expect(Math.abs(heading.transform[4] * scale - 71)).toBeLessThan(2);
      expect(Math.abs((height - heading.transform[5]) * scale - baselines[index]), title).toBeLessThan(5);
    }
    if (id === 'medium') {
      const name = spans.find(s => s.str === '[First Name] [Last Name]')!;
      expect(Math.abs((name.transform[4] + name.width / 2) * scale - 805)).toBeLessThan(2);
      expect(Math.abs(name.width * scale - 616)).toBeLessThan(5);
      expect(template.design.accent).toBe('#000000');
      expect(spans.some(s => s.str === 'Programming Languages :')).toBe(true);
    }
    const content = spans.map(s => s.str).join(' ');
    for (const phrase of ['[First Name] [Last Name]', '[City, State/Country]', '[Employment Type]',
      '[Location Type]', '[Institution Name]', '[Mention education tenure]', '[Mention your academic score]',
      '(Optional) Add Education details', 'Technologies / Skills Used', 'Technologies / Tools Used']) expect(content).toContain(phrase);
    for (const category of ['Programming Languages', 'Frameworks & Libraries', 'Tools & Platforms', 'Databases', 'Soft Skills', 'Languages']) {
      expect(content).toContain('[' + prompt + category + ']');
    }
    expect(content).not.toMatch(/CGPA\/MARKS|CERTIFICATIONS|Your skills|Your name/);
    const points = new Map(Object.entries(await doc.getDestinations()).map(([name, d]) =>
      [name, { x: d[2], y: d[3], page: 1 }]));
    const regions = paperRegions(points, width, height, data.pageStyle!);
    expect(regions).toHaveLength(34);
    const skills = regions.filter(r => r.key === 'skills');
    expect(skills).toHaveLength(6);
    for (const r of skills) expect(Math.abs(r.left * 1610 - 480)).toBeLessThan(4);
    for (const r of regions) {
      expect(bindPaperField(data, r), r.id).toBeDefined();
      expect(r.left + r.width, r.id).toBeLessThanOrEqual(1);
      expect(r.height).toBeGreaterThan(0);
    }
    const location = regions.find(r => r.key === 'education' && r.field === 'location')!;
    const edited = bindPaperField(data, location)!.update('Mumbai');
    const scored = bindPaperField(edited, { key: 'education', index: 0, field: 'grade' })!.update('8.6');
    const withDetails = bindPaperField(scored, { key: 'education', index: 0, field: 'description' })!.update('Dean’s list');
    expect(withDetails.education).toMatchObject([{ location: 'Mumbai', details: 'CGPA: 8.6\nDean’s list' }]);
    expect(data).toEqual(applyResumeTemplate(emptyStructuredResume(), template));
  } finally { await doc.destroy(); }
}, 15000);

it.each([
  { id: 'low', bodySize: 12, leading: 1.6, margin: 60 },
  { id: 'medium', bodySize: 10.5, leading: 1.3, margin: 44 },
])('displays the updated $id preset for old defaults and keeps custom page settings', ({ id, ...spacing }) => {
  const template = resumeTemplates.find(t => t.id === id)!;
  const draft = applyResumeTemplate(emptyStructuredResume(), template);
  const old = { ...template.style, ...spacing, sectionSpacing: undefined };
  expect(pageSettings(old)).toEqual(template.style);
  expect(jakesLatex({ ...draft, pageStyle: old }, true)).toEqual(jakesLatex(draft, true));
  const custom = { ...old, margin: 42, accent: '#aabbcc' };
  expect(pageSettings(custom)).toEqual(custom);
  expect(jakesLatex({ ...draft, pageStyle: custom })).toContain('margin=42.000bp');
});
