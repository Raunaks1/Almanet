import type { StructuredResume, ResumeEducation, ResumeExperience, ResumeProject } from '../../types/resume';
import { initialSkillGroups, skillCategories } from '../../components/resume/skillCategories';
import { currentLines, educationParts } from './richDescription';
import type { RichDescription } from './richDescription';
import { resumeLocation, sectionOrder } from './structuredResumeParser';
import { bullets, entryTitle, link, literal, marker, renderParagraph, richParagraph, text } from './latexText';

const bar = ' $\\vert$ ';
const join = (values: string[], separator = bar) => values.filter(Boolean).join(separator);
const bold = (value: string) => value && '\\textbf{' + value + '}';
const italic = (value: string) => value && '\\textit{' + value + '}';
const row = (left: string, right: string) => (left || right) && '\\entryRow{' + left + '}{' + right + '}';
const line = (value: string) => value && value + '\\par';

function takeNote(notes: string[], label: string) {
  const index = notes.findIndex(note => note.startsWith(label + ':'));
  return index < 0 ? '' : notes.splice(index, 1)[0].slice(label.length + 1).trim();
}

// Prompts are typeset only in the live editor. The same layout renders the user's
// text for export, with empty fields, labels and separators omitted.
export function guidedBody(source: StructuredResume, data: StructuredResume, draftHints: boolean) {
  const madras = source.pageStyle?.templateId === 'iitm-compact';
  const hint = (label: string) => draftHints && label ? '\\draftHint{' + literal(label) + '}' : '';
  const field = (value: string | undefined, label: string) => value?.trim() ? literal(value) : hint(label);
  const info = data.personalInfo;
  const name = draftHints && (info.firstName !== undefined || info.lastName !== undefined || !info.name.trim())
    ? join([field(info.firstName, 'First Name'), field(info.lastName, 'Last Name')], ' ')
    : literal(info.name);
  const links = (urls: string[] = [], labels?: typeof info.linkDetails, project = false) => {
    const items = urls.flatMap((url, i) => {
      const fallback = madras && project ? (/github\.com/i.test(url) ? 'GitHub' : 'Website') : url;
      return url.trim() ? [link(url, labels?.[i]?.label || fallback)] : [];
    });
    if (!items.length && draftHints) items.push(madras ? hint('Link') : '\\underline{' + hint('Link') + '}');
    return join(items);
  };
  const phone = field(info.phone, 'Phone Number');
  const email = info.email.trim() ? '\\href{mailto:' + literal(info.email) + '}{' + literal(info.email) + '}' : hint('Email');
  const profiles = links(info.links, info.linkDetails);
  const extra = (info.extra ?? []).map(literal);
  const withIcon = (icon: string, value: string) => value && '\\contactIcon{' + icon + '}' + value;
  const lines = madras ? [
    '\\madrasHeader{' + marker('contact', 0) + name + '}{',
    line(italic(literal(info.headline))),
    line(join([field(resumeLocation(info), 'City, State, Country'), ...extra])),
    line(join([withIcon('phone', phone), withIcon('mail', email), withIcon('link', profiles)], '\\contactDot ')),
    '}',
  ] : [
    '\\small\\setlength{\\baselineskip}{12.6pt}',
    '{\\centering',
    '\\jakeName{' + marker('contact', 0) + name + '}',
    line(italic(field(info.headline, 'Your one-line professional headline'))) + '\\vspace{1.2pt}',
    line(join([phone, email, profiles, field(resumeLocation(info), 'City, State/Country'), ...extra])), '}\\vspace{-1.2pt}',
  ];

  function description(plain: string, rich: RichDescription | undefined, prompt: string, list = false) {
    if (!plain.trim()) return line(hint(prompt));
    const formatted = currentLines(rich, plain);
    if (formatted) return formatted.map(item => item.prefix
      ? '\\resumeItemListStart' + renderParagraph(item, true) + '\\resumeItemListEnd'
      : richParagraph(item)).join('\n');
    return list ? bullets([plain]) : plain.split('\n').map(value => line(text(value))).join('\n');
  }

  function technologies(value: string | undefined, project = false) {
    const tools = field(value, project ? 'List 3-5 key technologies/skills used in this project' : 'List 3-5 key tools/skills used in this specific role');
    if (madras) return tools && '\\keywords{' + tools + '}';
    return tools && '\\vspace{1.5pt}' + line(bold(project ? 'Technologies / Tools Used:' : 'Technologies / Skills Used:') + ' ' + tools);
  }

  function section(key: string, title: string, entries: string[]) {
    const content = entries.filter(Boolean);
    if (!content.length) return;
    const inset = madras && (key === 'experience' || key === 'projects') ? '[1.5pt]' : '';
    lines.push('\\resumeSection{' + marker(key) + '}{' + literal(title) + '}', '\\begin{sectionContent}' + inset,
      madras && key === 'education' ? '\\educationHeading' : '',
      content.join(madras && key === 'skills' ? '\n' : '\n\\par\\vspace{4pt}\n'), '\\end{sectionContent}');
  }

  function simpleRows(key: string, values: string[], hidden: number[] = []) {
    return values.flatMap((value, i) => value.trim() && !hidden.includes(i)
      ? [marker(key, i) + value.split('\n').map(v => line(text(v))).join('\n')] : []);
  }

  function education(school?: ResumeEducation) {
    const { grade, description: details } = educationParts(school?.details ?? '');
    const [system = 'CGPA', ...score] = grade?.split(/[:：]/) ?? [];
    if (madras) {
      const cells = [field(school?.degree, 'Program'), field(school?.institution, 'Institution / Board'),
        field(score.join(':').trim(), '%/CGPA'), field(school?.dates, 'Year'), field(school?.location, 'Location')];
      return [
        cells.some(Boolean) ? '\\educationRow{' + cells.join('}{') + '}' : '',
        description(details, school?.richDescription, ''),
      ];
    }
    const value = field(score.join(':').trim(), 'Mention your academic score');
    return [
      row(bold(field(school?.institution, 'Institution Name')), field(school?.location, 'Location')),
      row(italic(field(school?.degree, 'Degree')), field(school?.dates, 'Mention education tenure')),
      value && line('\\hspace{4pt}\\scalebox{.65}{$\\bullet$}~' + italic(literal(system.trim()) + ': ' + bold(value))),
      description(details, school?.richDescription, '(Optional) Add Education details like achievements, coursework, leadership roles etc'),
    ];
  }

  function experience(job?: ResumeExperience) {
    const notes = [...(job?.notes ?? [])];
    const employment = field(takeNote(notes, 'Employment type'), 'Employment Type');
    const workplace = field(takeNote(notes, 'Location type'), madras ? '' : 'Location Type');
    const company = field(job?.company, 'Organization Name');
    const title = italic(field(job?.title, 'Job Title'));
    const dates = field(job?.dates, 'Mention work tenure');
    const location = field(job?.location, 'Location');
    const heading = madras ? [
      row(bold(title), bold(dates)),
      row(italic(employment), italic(join([company, workplace, location], ', '))),
    ] : [
      row(bold(company), dates),
      row(join([title, italic(employment)]), join([italic(workplace), italic(location)], ' $\\cdot$ ')),
    ];
    return [
      ...heading,
      ...notes.map(note => line(text(note))),
      description(job?.bullets.join('\n') ?? '', job?.richDescription, 'Mention your work role and responsibilities', true),
      technologies(job?.tech),
    ];
  }

  function project(entry?: ResumeProject) {
    const notes = [...(entry?.notes ?? [])];
    const title = entry?.title.trim() ? entryTitle(entry.title) : hint('Project Name');
    const heading = join([bold(title), links(entry?.links, undefined, true)]);
    const dates = field(entry?.dates, 'Mention project tenure');
    return [
      madras ? row(italic(heading), bold(dates)) : row(heading, italic(dates)),
      line(italic(field(takeNote(notes, 'Role'), madras ? 'Role / Guide' : 'Your Role: e.g., Lead Developer / UX Designer/ Individual Project'))),
      ...notes.map(note => line(text(note))),
      description(entry?.bullets.join('\n') ?? '', entry?.richDescription, 'Add Project Description', true),
      technologies(entry?.tech, true),
    ];
  }

  function entryRows<K extends 'experience' | 'education' | 'projects'>(key: K, format: (entry?: StructuredResume[K][number]) => string[]) {
    // Only synthesize a row for a new section, never for hidden entries.
    const rows = draftHints && !source[key].length ? [undefined] : data[key];
    return rows.map(entry => {
      const index = entry ? source[key].findIndex(e => e.id === entry.id) : 0;
      const body = format(entry).filter(Boolean).join('\n');
      return body && marker(key, index) + body;
    });
  }

  for (const item of sectionOrder(source)) {
    const key = item.kind;
    if (key === 'extra') {
      const index = source.customSections?.findIndex(s => s.id === item.id) ?? -1;
      const extra = source.customSections?.[index];
      if (extra && !extra.hidden) section('extra-' + index, extra.title, simpleRows('extra-' + index, extra.items, extra.hiddenItems));
      continue;
    }
    if (source.hiddenSections?.includes(key)) continue;
    const entries: string[] = [];
    switch (key) {
      case 'summary': {
        const summary = description(data.summary, data.richSummary, 'Summarize your career in 2-3 sentences. Focus on your years of experience and core strengths');
        if (summary) entries.push(marker(key, 0) + summary);
        break;
      }
      case 'experience': entries.push(...entryRows(key, experience)); break;
      case 'education': entries.push(...entryRows(key, education)); break;
      case 'projects': entries.push(...entryRows(key, project)); break;
      case 'skills': {
        const skills: string[] = [];
        const skill = (i: number, value: string) => '\\skillEntry{' + marker(key, i) + '}{' + value + '}';
        if (data.skills.some(v => v.trim())) skills.push(skill(-1, data.skills.map(literal).join(', ')));
        const groups: StructuredResume['skillGroups'] = source.skillGroups ?? (draftHints && !skills.length ? initialSkillGroups() : []);
        groups.forEach((group, i) => {
          if (group.hidden) return;
          const label = skillCategories.some(category => category.name === group.label)
            ? group.label.replace(/\b\w/g, letter => letter.toUpperCase()) : group.label;
          const value = field(group.values.filter(v => v.trim()).join(', '), 'Add ' + (label || 'Skills'));
          const prefix = label && (madras ? '\\textsf{' + literal(label) + ':}' : bold(literal(label) + ':'));
          if (value) skills.push(skill(i, join([prefix, value], ' ')));
        });
        if (madras) {
          for (let i = 0; i < skills.length; i += 2) {
            entries.push('\\skillPair{' + skills[i] + '}{' + (skills[i + 1] ?? '') + '}');
          }
        } else if (skills.length) entries.push('\\setlength{\\baselineskip}{13.25pt}' + skills.join('\n'));
        break;
      }
      case 'certifications':
        entries.push(...simpleRows(key, source.certifications, source.hiddenCertifications));
        break;
    }
    section(key, item.title, entries);
  }
  section('unclassified', 'Unclassified', simpleRows('unclassified', data.unclassified));
  return lines;
}
