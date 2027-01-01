import type { StructuredResume } from '../../types/resume';
import { initialSkillGroups, skillCategories } from '../../components/resume/skillCategories';
import { bullets, entryTitle, link, literal, marker, renderParagraph, richParagraph, text } from './latexText';
import { currentLines, educationParts } from './richDescription';
import type { RichDescription } from './richDescription';
import { displayDates } from './editorModel';
import { resumeLocation, sectionOrder } from './structuredResumeParser';
import { pageSettings, templateDesign } from './templates';
import base from './originals/guidedLayout.tex?raw';
import common from './originals/contentLayout.tex?raw';
import low from './originals/lowLayout.tex?raw';
import medium from './originals/mediumLayout.tex?raw';
import bulky from './originals/bulkyLayout.tex?raw';

const join = (values: string[], separator = ' $\\vert$ ') => values.filter(Boolean).join(separator);
const titleText = (value: string) => value && '\\entryTitle{' + value + '}';
const detail = (value: string) => value && '\\entryDetail{' + value + '}';
const line = (value: string) => value && value + '\\par';
const row = (left: string, right: string) => (left || right) && '\\entryRow{' + left + '}{' + right + '}';
const point = (value: number) => value.toFixed(3) + 'pt';
const bp = (value: number) => Number(value).toFixed(3) + 'bp';

// Use named PDF destinations rather than searching for user text. Repeated words,
// wrapped lines and hidden rows must still point to the original draft fields.
export function contentLatex(source: StructuredResume, data: StructuredResume, options: string[], hints: boolean, interactive: boolean) {
  const page = pageSettings(source.pageStyle!);
  const design = templateDesign(page);
  const compact = page.templateId === 'bulky';
  const balanced = page.templateId === 'medium';
  const top = page.margin + (compact ? -4 : balanced ? -3.5 : 1.5);
  const size = page.bodySize;
  const leading = size * (page.leading ?? (compact ? 1.2 : 1.3));
  const lines = [
    common, base, compact ? bulky : low,
    '\\definecolor{resumeink}{HTML}{' + design.accent.slice(1).toUpperCase() + '}', ...options,
    '\\geometry{paperwidth=' + bp(page.width) + ',paperheight=' + bp(page.height) + ',margin=' + bp(page.margin) + ',top=' + bp(top) + '}',
    '\\def\\nameSize{' + point(size * design.nameScale) + '}\\def\\nameLead{' + point(size * 2.45) + '}',
    '\\def\\headingSize{' + point(size * design.headingScale) + '}\\def\\headingLead{' + point(leading * 1.16) + '}',
    '\\def\\sectionGap{' + point(size * (page.sectionSpacing ?? .45) + 1.1) + '}',
    '\\renewcommand{\\hintFont}{\\rmfamily\\lsstyle}\\renewcommand{\\hintWidth}{.85}\\renewcommand{\\hintWeight}{.06}',
    balanced ? medium : '',
    '\\begin{document}\\raggedright\\fontsize{' + point(size) + '}{' + point(leading) + '}\\selectfont',
  ];
  const hint = (label: string) => hints && label ? '\\fitLabel{\\draftHint{' + literal(label) + '}}' : '';
  const anchor = (key: string, index?: number) => interactive ? marker(key, index) : '';
  function fields(key: string, index: number) {
    const wrap = (field: string, value: string, block = false) => {
      if (!value || !interactive) return value;
      const id = 'field-' + key + ':' + index + ':' + field;
      return (block ? '' : '\\leavevmode') + '\\pdfdest name{' + id + ':start} xyz\\relax ' +
        value + '\\pdfdest name{' + id + ':end} xyz\\relax{}';
    };
    const field = (name: string, value: string | undefined, label: string) =>
      wrap(name, value?.trim() ? literal(value) : hint(label));
    function description(plain: string, rich: RichDescription | undefined, prompt: string, list = false) {
      const formatted = currentLines(rich, plain);
      const value = !plain.trim() ? line(hint(prompt)) : formatted ? formatted.map(item => item.prefix
        ? '\\resumeItemListStart' + renderParagraph(item, true) + '\\resumeItemListEnd'
        : richParagraph(item)).join('\n') : list ? bullets([plain]) : plain.split('\n').map(v => line(text(v))).join('\n');
      return wrap('description', value, true);
    }
    return { field, wrap, description };
  }

  const info = data.personalInfo;
  const contact = fields('contact', 0);
  const name = info.firstName || info.lastName || !info.name.trim()
    ? join([contact.field('firstName', info.firstName, 'First Name'), contact.field('lastName', info.lastName, 'Last Name')], ' ')
    : contact.wrap('name', literal(info.name));
  const icon = (file: string, value: string) => value && '\\contactIcon{' + file + '}' + value;
  const urls = (values: string[], wrap: typeof contact.wrap, personal = false) => {
    const links = values.flatMap((value, i) => {
      if (!value.trim()) return [];
      const label = personal ? info.linkDetails?.[i]?.label : '';
      const fallback = /github\.com/i.test(value) ? 'GitHub' : /linkedin\.com/i.test(value) ? 'LinkedIn' : 'Website';
      return [wrap('url' + i, link(value, label || fallback))];
    });
    return icon('madras-link', join(links) || wrap('url0', hint('Link')));
  };
  const contacts = join([
    icon('madras-phone', contact.field('phone', info.phone, 'Phone Number')),
    icon('madras-mail', contact.wrap('email', info.email.trim()
      ? '\\href{mailto:' + literal(info.email) + '}{' + literal(info.email) + '}' : hint('Email'))),
    urls(info.links, contact.wrap, true),
    icon(compact ? 'bulky-location' : 'low-location', contact.field('location', resumeLocation(info), 'City, State/Country')),
  ], '\\contactSep ');
  const headline = contact.field('headline', info.headline, 'Your one-line professional headline');
  lines.push(name ? '\\resumeName{' + anchor('contact', 0) + name + '}' : anchor('contact', 0) + '\\null', headline && '\\profileLine{' + headline + '}',
    contacts && '\\contacts{' + contacts + '}', ...(info.extra ?? []).map(value => line(literal(value))));

  function section(key: string, title: string, entries: string[]) {
    const content = entries.filter(Boolean);
    if (!content.length) return;
    const inset = ['experience', 'education', 'projects'].includes(key) ? 1.5 : 0;
    const educationTable = key === 'education' && compact;
    lines.push(key === 'skills' && compact ? '\\vspace{-.75pt}' : '', '\\resumeSection{' + anchor(key) + '}{' + literal(title.toUpperCase()) + '}',
      '\\begingroup\\setlength{\\leftskip}{' + point(inset) + '}\\addtolength{\\linewidth}{' + point(-2 * inset) + '}',
      educationTable ? '\\educationHeading' : key === 'skills' ? '\\skillSpacing' : '',
      content.join(key === 'skills' || educationTable ? '\n' : '\n\\par\\vspace{4pt}\n'),
      '\\par\\endgroup');
  }

  function entry(key: 'experience' | 'education' | 'projects', index: number) {
    const { field, wrap, description } = fields(key, index);
    if (key === 'education') {
      const school = source.education[index];
      const parts = educationParts(school?.details ?? '');
      const score = parts.grade?.replace(/^[^:：]+[:：]\s*/, '');
      if (!compact) {
        const institution = titleText(field('institution', school?.institution, 'Institution Name'));
        const location = field('location', school?.location, 'Location');
        const dates = field('dates', school && displayDates(school), 'Mention education tenure');
        const grade = field('grade', score, 'Mention your academic score');
        const gradeLabel = parts.grade?.split(/[:：]/)[0].trim() || 'CGPA';
        const body = [
          row(join([institution, location], ' \\,$\\vert$\\, '), dates),
          row(detail(field('degree', school?.degree, 'Degree')), grade && detail(literal(gradeLabel) + ' : ' + grade)),
          description(parts.description, school?.richDescription, '(Optional) Add Education details like achievements, coursework, leadership roles etc'),
        ].filter(Boolean).join('\n');
        return body && anchor(key, index) + body;
      }
      const cells = [
        field('dates', school && displayDates(school), 'Education tenure'), field('degree', school?.degree, 'Degree'),
        join([field('institution', school?.institution, 'Institution Name'), detail(literal(school?.location))], ', '),
        field('grade', score, 'Mention your score'),
      ];
      const details = description(parts.description, school?.richDescription, '');
      if (!cells.some(Boolean) && !details) return '';
      cells[0] = anchor(key, index) + cells[0];
      return '\\vskip-.6pt\\educationRow{' + cells.join('}{') + '}\n' + details;
    }
    const item = source[key][index];
    const notes = [...(item?.notes ?? [])];
    function note(label: string) {
      const i = notes.findIndex(v => v.startsWith(label + ':'));
      return i < 0 ? '' : notes.splice(i, 1)[0].slice(label.length + 1).trim();
    }
    const project = key === 'projects';
    const title = wrap('title', item?.title.trim() ? entryTitle(item.title) : hint(project ? 'Project Name' : 'Job Title'));
    const extra = project ? urls(item && 'links' in item ? item.links ?? [] : [], wrap)
      : field('employment', note('Employment type'), 'Employment Type');
    const dates = field('dates', item && displayDates(item), project ? 'Mention project tenure' : 'Mention work tenure');
    const job = item && 'company' in item ? item : undefined;
    const subtitle = project
      ? line(detail(field('role', note('Role'), 'Your Role: e.g., Lead Developer / UX Designer/ Individual Project')))
      : row(detail(field('company', job?.company, 'Organization Name')),
        join([detail(field('workplace', note('Location type'), 'Location Type')), detail(field('location', job?.location, 'Location'))], ' $\\cdot$ '));
    const toolsLabel = project ? 'Technologies / Tools Used :' : 'Technologies / Skills Used :';
    const tools = field('tech', item?.tech, project ? 'List 3-5 key technologies/skills used in this project' : 'List 3-5 key tools/skills used in this specific role');
    const body = [
      row(join([titleText(title), extra], ' \\,$\\vert$\\, '), dates), subtitle,
      ...notes.map(v => line(text(v))),
      description(item?.bullets.join('\n') ?? '', item?.richDescription, project ? 'Add Project Description' : 'Mention your work role and responsibilities', true),
      tools && (compact ? '\\vspace{1.5pt}' : '') + line('\\textit{\\toolsLabel{' + toolsLabel + '} ' + tools + '}'),
    ].filter(Boolean).join('\n');
    return body && anchor(key, index) + body;
  }

  function skills() {
    const rows: string[] = [];
    if (data.skills.some(s => s.trim())) rows.push(line(anchor('skills', -1) + fields('skills', -1).wrap('values', data.skills.map(literal).join(', '))));
    const groups: StructuredResume['skillGroups'] = source.skillGroups ?? (hints && !rows.length ? initialSkillGroups() : []);
    groups.forEach((group, index) => {
      if (group.hidden) return;
      const label = skillCategories.some(c => c.name === group.label)
        ? group.label.replace(/\b\w/g, c => c.toUpperCase()) : group.label;
      const prompt = (balanced ? 'Add ' : '') + (label || 'Skills');
      const values = fields('skills', index).field('values', group.values.filter(v => v.trim()).join(', '), prompt);
      if (!values) return;
      const target = interactive ? '\\raisebox{5pt}{' + anchor('skills', index) + '}' : '';
      const category = label ? '\\skillLabel{' + literal(label) + '}' : '';
      rows.push('\\skillLine{' + target + category + '}{' + values + '}');
    });
    return rows;
  }

  function simple(key: string, values: string[], hidden: number[] = []) {
    return values.map((item, index) => item.trim() && !hidden.includes(index)
      ? anchor(key, index) + item.split('\n').map(v => line(text(v))).join('\n') : '');
  }
  for (const part of sectionOrder(source)) {
    const key = part.kind;
    if (key === 'extra') {
      const i = source.customSections?.findIndex(s => s.id === part.id) ?? -1;
      const extra = source.customSections?.[i];
      if (extra && !extra.hidden) section('extra-' + i, extra.title, simple('extra-' + i, extra.items, extra.hiddenItems));
      continue;
    }
    if (source.hiddenSections?.includes(key)) continue;
    if (key === 'summary') {
      const summary = fields(key, 0).description(data.summary, data.richSummary, 'Summarize your career in 2-3 sentences. Focus on your years of experience and core strengths');
      section(key, part.title, [summary && anchor(key, 0) + summary]);
    } else if (key === 'skills') section(key, part.title, skills());
    else if (key === 'certifications') section(key, part.title, simple(key, source.certifications, source.hiddenCertifications));
    else {
      const entries = source[key].map((item, index) => item.hidden ? '' : entry(key, index));
      if (hints && !entries.length) entries.push(entry(key, 0));
      section(key, part.title, entries);
    }
  }
  section('unclassified', 'Unclassified', simple('unclassified', data.unclassified));
  return [...lines, '\\end{document}', ''].join('\n');
}
