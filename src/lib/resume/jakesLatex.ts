import { currentLines, educationParts } from './richDescription';
import { bullets, entryTitle, link, literal, marker, renderParagraph, richParagraph, text } from './latexText';
import { guidedBody } from './guidedLayout';
import { supportsPaperFields } from './originals';
import { contentLatex } from './contentLayout';
import guidedStyle from './originals/guidedLayout.tex?raw';
import madrasStyle from './originals/madrasLayout.tex?raw';
import jakeStyle from './originals/jakeLayout.tex?raw';
import type { StructuredResume, ResumeExperience, ResumeEducation, ResumeProject } from '../../types/resume';
import jaipurSource from './originals/mnit.tex?raw';
import sourabhSource from './originals/sourabh.tex?raw';
import original from '../../../artifacts/resume-template-proof/jakes/original.tex?raw';
import jakeLicense from '../../../artifacts/resume-template-proof/jakes/LICENSE-Jake.txt?raw';
import sourabhLicense from '../../../artifacts/resume-template-proof/jakes/LICENSE-Sourabh.txt?raw';
import { visibleResume } from './editorModel';
import { resumeLocation, resumeSectionBlocks } from './structuredResumeParser';

function entryDescription(entry: ResumeExperience | ResumeProject | ResumeEducation) {
  const { description: plain, grade } = 'institution' in entry
    ? educationParts(entry.details)
    : { description: entry.bullets.join('\n'), grade: undefined };
  const rich = currentLines(entry.richDescription, plain);
  if (!rich) return undefined;
  const before = 'institution' in entry ? [grade] : entry.notes ?? [];
  const plainItems = (values: (string | undefined)[]) => values.flatMap(value => (value ?? '').split('\n'))
    .filter(value => value.trim()).map(value => '\\item\\small ' + text(value));
  const items = [...plainItems(before), ...rich.map(line => renderParagraph(line, true)),
    ...plainItems(['company' in entry ? entry.tech : undefined])];
  return items.length ? ['\\resumeItemListStart', ...items, '\\resumeItemListEnd'].join('\n') : items.join('\n');
}

function heading(marker: string, ...fields: string[]) {
  return '\\resumeSubheading' + fields.map((field, index) => '{' + (index === 0 ? marker : '') + literal(field) + '}').join('');
}

export function jakesLatex(source: StructuredResume, draftHints = false, interactive = draftHints) {
  const data = visibleResume(source);
  const info = data.personalInfo;
  const notice = [jakeLicense, sourabhLicense].join('\n').split('\n').map(line => '% ' + line).join('\n');
  const begin = '\\begin{document}';
  const style = source.pageStyle;
  const color = style?.accent;
  const options = [
    // The offline compiler bundles these scalable faces at every requested size.
    String.raw`\DeclareFontFamily{OT1}{almarich}{}`,
    ...[['m', 'n', 'cmr10'], ['m', 'it', 'cmti10'], ['bx', 'n', 'cmbx10'], ['bx', 'it', 'cmbxti10']].map(
      ([weight, shape, face]) => String.raw`\DeclareFontShape{OT1}{almarich}{${weight}}{${shape}}{<-> ${face}}{}`),

    color && /^#[0-9a-f]{6}$/i.test(color) ? '\\definecolor{resumeink}{rgb}{' + [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255).join(',') + '}' : '',
    style?.family === 'sans-serif' ? '\\renewcommand{\\familydefault}{\\sfdefault}' : '',
  ].filter(Boolean);
  if (supportsPaperFields(style?.templateId)) return contentLatex(source, data, options, draftHints, interactive);
  const start = color && /^#[0-9a-f]{6}$/i.test(color) ? '\\color{resumeink}' : '';
  const sourabh = style?.templateId === 'sourabh';
  const jaipur = style?.templateId === 'mnit';
  if (!jaipur && !sourabh) {
    const preamble = style?.templateId === 'iitm-compact'
      ? ['\\documentclass{Standard_Resume_Format_Compact_Akshay}', guidedStyle, madrasStyle]
      : [notice, original.slice(0, original.indexOf(begin)), guidedStyle, jakeStyle];
    return [...preamble, ...options, begin, start, ...guidedBody(source, data, draftHints), '\\end{document}', ''].join('\n');
  }
  const links = info.links.map((url, i) => link(url, info.linkDetails?.[i]?.label || url));
  const email = info.email ? '\\href{mailto:' + literal(info.email) + '}{\\underline{' + literal(info.email) + '}}' : '';
  const name = marker('contact', 0) + literal(info.name);
  const extra = [resumeLocation(info), ...(info.extra ?? [])].filter(Boolean).map(literal);
  const lines: string[] = [];
  if (jaipur) {
    const left = ['\\textbf{\\Large ' + name + '}', literal(info.headline), ...extra];
    const right = [info.phone && '\\faPhone\\ ' + literal(info.phone), email && '\\faEnvelope\\ ' + email, ...links];
    lines.push(jaipurSource, ...options, begin, start,
      '\\parbox{2.35cm}{\\includegraphics[width=2.35cm,clip]{Mnit_logo_bw.png}}',
      '\\parbox{\\dimexpr\\linewidth-2.8cm\\relax}{\\begin{tabularx}{\\linewidth}{L r} \\\\');
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      lines.push((left[i] || '') + ' & ' + (right[i] || '') + ' \\\\');
    }
    lines.push('\\end{tabularx}}');
  } else {
    lines.push(sourabhSource, ...options, begin, start, '\\begin{tabular*}{\\textwidth}{l@{\\extracolsep{\\fill}}r}',
      '\\textbf{\\Large ' + name + '} & ' + email + ' \\\\',
      [literal(info.headline), ...links, ...extra].filter(Boolean).join(' $|$ ') + ' & ' + literal(info.phone) + ' \\\\', '\\end{tabular*}');
  }
  for (const section of resumeSectionBlocks(source)) {
    const key = section.kind === 'extra' ? 'extra-' + source.customSections!.findIndex(e => e.id === section.id) : section.kind || 'unclassified';
    lines.push(marker(key), '\\section{' + (jaipur ? '\\textbf{' + literal(section.title) + '}' : literal(section.title)) + '}');
    if (section.kind === 'summary') {
      const rich = currentLines(data.richSummary, data.summary);
      if (rich) { lines.push(marker(key, 0), ...rich.map(richParagraph)); continue; }
    }
    if (section.kind === 'summary' || section.kind === 'extra' || section.kind === 'certifications' || !section.kind) {
      const extraSection = section.kind === 'extra' ? source.customSections?.[Number(key.slice(6))] : undefined;
      const values = extraSection?.items ?? (section.kind === 'summary' ? [data.summary] :
        section.kind === 'certifications' ? source.certifications : data.unclassified);
      const hidden = extraSection?.hiddenItems ?? (section.kind === 'certifications' ? source.hiddenCertifications : []);
      values.forEach((value, index) => {
        if (value.trim() && !hidden?.includes(index)) lines.push('\\noindent ' + marker(key, index) +
          value.split('\n').map(text).join('\\par ') + '\\par');
      });
      continue;
    }
    if (section.kind === 'skills') {
      const rows = (source.skillGroups ?? []).flatMap((g, i) => g.hidden || !g.values.some(v => v.trim()) ? [] :
        [marker(key, i) + (g.label ? '\\textbf{' + literal(g.label) + '}: ' : '') + g.values.map(literal).join(', ')]);
      if (data.skills.some(v => v.trim())) rows.unshift(marker(key, -1) + data.skills.map(literal).join(', '));
      lines.push('\\begin{itemize}[leftmargin=0.15in,label={}]', '\\small\\item ' + rows.join(' \\\\ '), '\\end{itemize}');
      continue;
    }
    if (jaipur && (section.kind === 'experience' || section.kind === 'projects' || section.kind === 'education')) {
      lines.push('\\resumeSubHeadingListStart');
      for (const entry of data[section.kind]) {
        const target = marker(section.kind, source[section.kind].findIndex(e => e.id === entry.id));
        if ('institution' in entry) {
          lines.push(heading(target, entry.institution, entry.location ?? '', entry.degree, entry.dates));
        } else if ('company' in entry) {
          lines.push(heading(target, entry.title, entry.location ?? '', entry.company, entry.dates));
        } else {
          lines.push('\\resumeProject{' + target + literal(entry.title) + '}{' + literal(entry.tech) + '}{' +
            literal(entry.dates) + '}{' + (entry.links ?? []).map(url => link(url, url)).join(' ') + '}');
        }
        const formatted = entryDescription(entry);
        if (formatted) { lines.push(formatted); continue; }
        const items = 'institution' in entry ? [entry.details] : [...(entry.notes ?? []), ...entry.bullets, 'company' in entry ? entry.tech : ''];
        const content = items.filter((v): v is string => Boolean(v?.trim()));
        if (content.length) lines.push('\\resumeItemListStart', ...content.map(v => '\\item ' + text(v)), '\\resumeItemListEnd');
      }
      lines.push('\\resumeSubHeadingListEnd');
      continue;
    }
    if (section.kind === 'experience' || section.kind === 'education' || section.kind === 'projects') {
      lines.push('\\resumeSubHeadingListStart');
      if (section.kind === 'experience') {
        for (const job of data.experience) lines.push(heading(marker('experience', source.experience.findIndex(e => e.id === job.id)), job.title, job.dates, job.company, job.location ?? ''),
          entryDescription(job) ?? bullets([...(job.notes ?? []), ...job.bullets, job.tech ?? '']));
      } else if (section.kind === 'education') {
        for (const school of data.education) lines.push(heading(marker('education', source.education.findIndex(e => e.id === school.id)), school.institution, school.location ?? '', school.degree, school.dates), entryDescription(school) ?? bullets([school.details]));
      } else {
        for (const project of data.projects) {
          const title = [marker('projects', source.projects.findIndex(e => e.id === project.id)) + '\\textbf{' + entryTitle(project.title) + '}', project.tech && '\\emph{' + literal(project.tech) + '}',
            ...(project.links ?? []).map(url => link(url, url))].filter(Boolean).join(' $|$ ');
          lines.push('\\resumeProjectHeading{' + title + '}{' + literal(project.dates) + '}', entryDescription(project) ?? bullets([...(project.notes ?? []), ...project.bullets]));
        }
      }
      lines.push('\\resumeSubHeadingListEnd');

    }
  }
  if (sourabh) {
    // These two commands differ in the ancestral template.
    lines.splice(1, 0, '\\newcommand{\\resumeProjectHeading}[2]{\\item\\resumeHeading{#1}{#2}{}{}}');
    for (let i = 2; i < lines.length; i++) lines[i] = lines[i].replaceAll('\\resumeItem{', '\\resumeItemPlain{');
  }
  return [...lines, '\\end{document}', ''].join('\n');
}
