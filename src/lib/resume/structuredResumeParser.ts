import { usesGuidedLayout } from './originals';
import { currentLines, educationParts } from './richDescription';
import type { DescriptionLine } from './richDescription';
import { paragraph, visibleResume } from './editorModel';
import { emptyStructuredResume } from '../../types/resume';
import type { ResumeExperience, ResumeEducation, ResumeProject, ResumeSectionKind, StructuredResume } from '../../types/resume';

const HEADINGS: Record<ResumeSectionKind, string[]> = {
  summary: ['Summary', 'Professional Summary', 'Career Objective', 'Objective', 'Profile', 'About'],
  experience: ['Experience', 'Work Experience', 'Work Experiences', 'Professional Experience', 'Employment', 'Internships'],
  education: ['Education', 'Educations', 'Academic Background', 'Qualifications'],
  skills: ['Skills', 'Technical Skills', 'Skills Summary', 'Key Skills'],
  projects: ['Projects', 'Selected Projects', 'Academic Projects', 'Personal Projects', 'Key Projects'],
  certifications: ['Certifications', 'Certificates', 'Certifications & Licenses', 'Licenses'],
};

const headingKey = (text: string) => text.trim().toLowerCase().replace(/[:：]+$/, '').trim().replace(/\s+/g, ' ');
const aliases = new Map(Object.entries(HEADINGS).flatMap(([kind, names]) =>
  names.map((name) => [headingKey(name), kind as ResumeSectionKind] as const),
));
const otherAliases = new Set([
  'awards', 'achievements', 'awards & achievements', 'achievements & awards', 'awards and achievements',
  'honors', 'honours', 'honors & awards', 'relevant courses', 'coursework', 'courses', 'relevant coursework',
  'coding profile', 'coding profiles', 'positions of responsibility', 'languages', 'interests', 'hobbies',
  'leadership', 'volunteer', 'volunteering', 'publications', 'references', 'unclassified',
]);
const bulletPattern = /^(\s*)([•●◦▪▫‣⁃]|[-*]|\d+[.)])\s+(.*)$/;
const techPattern = /^(?:technologies(?:\s*\/\s*(?:skills|tools)\s+used)?|tech(?:nology)? stack|stack|skills used|tools used)\s*[:：]\s*/i;
const gradePattern = /\b(?:CGPA|GPA|Percentage|Grade)\s*[:：]\s*/i;
const institutionPattern = /\b(?:university|college|institute|school|academy|polytechnic)\b/i;
const degreePattern = /^(?:B\.?\s?Tech|M\.?\s?Tech|B\.?\s?Sc|M\.?\s?Sc|B\.?\s?E\.?|B\.?\s?A\.?|M\.?\s?A\.?|BCA|MCA|MBA|Ph\.?D\.?|Bachelor|Master|Diploma|HSC|SSC)\b/i;
const rolePattern = /\b(?:engineer|developer|intern|analyst|manager|lead|designer|consultant|researcher|assistant|specialist|director|architect)\b/i;
const startsLikeBullet = /^(?:built|developed|designed|created|implemented|led|managed|improved|integrated|delivered|shipped|reduced|achieved|used|worked)\s/i;
const year = '(?:19|20)\\d{2}';
const month = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const date = `(?:(?:${month}\\.?\\s+)?${year}|(?:0?[1-9]|1[0-2])[/.-]${year})`;
const range = new RegExp(`(?:^|\\s)(${date}\\s*(?:[-–—]|\\bto\\b)\\s*(?:${date}|present|current|now))$`, 'i');
const standaloneDate = new RegExp(`^${date}$`, 'i');

function splitDates(line: string): [string, string] {
  const match = range.exec(line);
  if (match) return [line.slice(0, match.index).trim().replace(/\s+\|$/, ''), match[1]];
  return standaloneDate.test(line) ? ['', line] : [line, ''];
}

function sectionKind(raw: string): ResumeSectionKind | 'extra' | null {
  const title = raw.trim().replace(/[:：]$/, '').trim();
  const key = headingKey(title);
  const kind = aliases.get(key);
  if (kind) return kind;
  if (otherAliases.has(key)) return 'extra';
  // Unknown headings need a strong signal. Uppercase names within entries
  // are ambiguous and must not automatically become section boundaries.
  return null;
}

function isUnknownHeading(lines: string[], index: number, body: string[]): boolean {
  const line = lines[index].trim();
  const uppercase = /^[A-Z][A-Z &/]{3,}:?$/.test(line);
  const labelledHeading = /^[A-Z][a-z]+(?:[ &/-]+[A-Z][a-z]+){0,5}:$/.test(line);
  if ((!uppercase && !labelledHeading) || techPattern.test(line) ||
      !lines.slice(index + 1).some((item) => item.trim())) return false;
  const before = lines[index - 1]?.trim() ?? '';
  if (!body.some((row) => row.trim()) || splitDates(before)[1]) return false;
  return !before || line.endsWith(':');
}

function bulletText(line: string): string | null {
  const match = bulletPattern.exec(line);
  if (!match) return null;
  const nested = match[1].length >= 2 || /[◦▫‣⁃]/.test(match[2]);
  const marker = /^\d/.test(match[2]) ? match[2] + ' ' : '';
  return (nested ? '  ' : '') + marker + match[3].trim();
}

function parseHeader(lines: string[], data: StructuredResume) {
  const [name, ...rest] = lines.filter((line) => line.trim());
  if (!name) return;
  data.personalInfo.name = name.trim();
  const email = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
  const phone = /(?<![\w/])\+?\d(?:[ ().-]*\d){7,14}(?![\w/])/;
  const url = /<?(?:https?:\/\/|www\.|(?:github|linkedin)\.com\/)[^\s>|]+>?/gi;
  for (const raw of rest) {
    let line = raw.trim();
    const mail = line.match(email)?.[0];
    if (mail && !data.personalInfo.email) {
      data.personalInfo.email = mail;
      line = line.replace(mail, '').replace(/<mailto:\s*>/gi, '');
    }
    const urls: string[] = [];
    line = line.replace(url, (link) => {
      urls.push(link.replace(/^<|>$/g, ''));
      return '';
    });
    data.personalInfo.links.push(...urls);
    const number = line.match(phone)?.[0];
    if (number && !data.personalInfo.phone) {
      data.personalInfo.phone = number;
      line = line.replace(number, '');
    }
    const pieces = line.split(/\s*[|•·]\s*/).map((part) => part.trim())
      .filter((part) => part && !/^(?:github|linkedin|portfolio|website)$/i.test(part));
    if (pieces.length === 1 && !mail && !number && !urls.length &&
        !data.personalInfo.headline && !pieces[0].includes(',')) {
      data.personalInfo.headline = pieces[0];
    } else {
      data.personalInfo.extra = [...(data.personalInfo.extra ?? []), ...pieces];
    }
  }
}

type EntryKind = 'experience' | 'education' | 'projects';
type Entry = { header: string; dates: string; body: string[] };

function splitEntries(lines: string[], kind: EntryKind): Entry[] {
  const entries: Entry[] = [];
  let entry: Entry | undefined;
  let separated = false;
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line) {
      separated = true;
      continue;
    }
    const [header, dates] = splitDates(line);
    const isBody = bulletPattern.test(raw) || techPattern.test(line) || gradePattern.test(line) || startsLikeBullet.test(line);
    const nextEducation = institutionPattern.test(header) && !degreePattern.test(header);
    const hasBody = entry?.body.some((item) => bulletPattern.test(item) || techPattern.test(item.trim()));
    const continuation = /^\s{2}/.test(raw);
    const nextRole = kind === 'experience' && rolePattern.test(header) && !continuation &&
      Boolean(dates || (hasBody && lines.slice(index + 1, index + 3).some((item) => {
        const [label, date] = splitDates(item.trim());
        return !label && Boolean(date);
      })));
    const projectHeader = !continuation && !/[.!?;]$/.test(header) && header.length <= 135;
    const newEntry = header && !isBody && (
      !entry || nextRole ||
      (kind === 'education' && (nextEducation || (dates && !degreePattern.test(header)))) ||
      (kind === 'projects' && projectHeader && (hasBody || dates || separated)) ||
      (kind === 'experience' && separated && rolePattern.test(header))
    );
    if (newEntry) {
      entry = { header, dates, body: [] };
      entries.push(entry);
    } else if (entry) {
      if (!header && dates && !entry.dates) entry.dates = dates;
      else entry.body.push(raw);
    } else {
      entry = { header: '', dates: '', body: [raw] };
      entries.push(entry);
    }
    separated = false;
  }
  return entries;
}

function readBody(lines: string[]) {
  const bullets: string[] = [];
  const notes: string[] = [];
  let tech = '';
  let continuing: 'bullet' | 'tech' | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    const bullet = bulletText(raw);
    if (bullet !== null) {
      bullets.push(bullet);
      continuing = 'bullet';
    } else if (techPattern.test(line)) {
      const value = line.replace(techPattern, '');
      tech = tech ? tech + '\n' + value : value;
      continuing = 'tech';
    } else if (continuing && /^\s{2}/.test(raw)) {
      if (continuing === 'tech') tech += ' ' + line;
      else bullets[bullets.length - 1] += ' ' + line;
    } else {
      notes.push(line);
      continuing = null;
    }
  }
  return { bullets, notes, tech };
}

function readExperience(entry: Entry, id: string): ResumeExperience {
  const { bullets, tech, notes } = readBody(entry.body);
  const inlineCompany = /^(.+?)\s+at\s+(.+)$/i.exec(entry.header);
  const companyLine = inlineCompany?.[2] ?? (entry.header ? notes.shift() ?? '' : '');
  const [company, ...location] = companyLine.split(/\s+\|\s*/);
  return {
    id, title: inlineCompany?.[1] ?? entry.header, company, dates: entry.dates,
    location: location.join(' | '), bullets, tech, notes,
  };
}

function readProject(entry: Entry, id: string): ResumeProject {
  const { bullets, tech, notes } = readBody(entry.body);
  const links = [...entry.header.matchAll(/<(https?:\/\/[^>]+)>/gi)].map((match) => match[1]);
  return {
    id, title: entry.header.replace(/\s*<https?:\/\/[^>]+>/gi, ''), dates: entry.dates, tech, bullets, links, notes,
  };
}

function readEducation(entry: Entry, id: string): ResumeEducation {
  const inline = degreePattern.test(entry.header) ? /^(.+?),\s*(.+)$/.exec(entry.header) : null;
  const [school, ...location] = (inline?.[2] ?? entry.header).split(/\s+\|\s*/);
  const body = [...entry.body];
  const degreeLine = inline?.[1] ?? (school && body[0] && !bulletPattern.test(body[0]) &&
    !techPattern.test(body[0].trim()) && (!gradePattern.test(body[0]) || degreePattern.test(body[0].trim()))
    ? body.shift()!.trim() : '');
  const gradeAt = degreeLine.search(gradePattern);
  if (gradeAt >= 0) body.unshift(degreeLine.slice(gradeAt));
  return {
    id, institution: school, degree: (gradeAt < 0 ? degreeLine : degreeLine.slice(0, gradeAt)).trim(),
    dates: entry.dates, location: location.join(' | '), details: body.map((line) => line.trim()).join('\n'),
  };
}

function readSkills(lines: string[], data: StructuredResume) {
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const category = /^([^:：]+)[:：]\s*(.*)$/.exec(line);
    if (category) {
      data.skillGroups ??= [];
      data.skillGroups.push({ label: category[1].trim(), values: splitSkills(category[2]) });
    } else if (data.skillGroups?.length) {
      data.skillGroups.at(-1)!.values.push(...splitSkills(line));
    } else {
      data.skills.push(...splitSkills(line));
    }
  }
}

function splitSkills(text: string) {
  return text.trim().replace(/^[•●◦▪▫]\s*/, '').split(/\s*[,;|•·]\s*/).filter(Boolean);
}

export function parseStructuredResume(text: string): StructuredResume {
  const data = emptyStructuredResume();
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const sections: { title: string; kind: ResumeSectionKind | 'extra'; lines: string[] }[] = [];
  const header: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const current = sections.at(-1);
    // "Languages" in a grouped Skills block is a category unless separated.
    const skillLabel = current?.kind === 'skills' && raw.trim().endsWith(':') && !aliases.has(headingKey(raw)) &&
      !otherAliases.has(headingKey(raw));
    const kind = skillLabel ? null : sectionKind(raw);
    if (kind || (current && !skillLabel && isUnknownHeading(lines, i, current.lines))) {
      sections.push({ title: raw.trim().replace(/[:：]$/, ''), kind: kind ?? 'extra', lines: [] });
    } else {
      (current?.lines ?? header).push(raw);
    }
  }

  if (!sections.length) {
    data.unclassified = lines.filter((line) => line.trim());
    data.parseConfidence = 'low';
    data.warnings = [text.trim()
      ? 'No reliable section headings were found. Review the extracted text below.'
      : 'No selectable text was found. Try a text-based PDF or Word document.'];
    return data;
  }

  parseHeader(header, data);
  for (const { title, kind, lines: body } of sections) {
    if (kind === 'extra') {
      if (headingKey(title) === 'unclassified') {
        data.unclassified.push(...body.filter((line) => line.trim()));
        continue;
      }
      const id = `section-${data.customSections?.length ?? 0}`;
      (data.customSections ??= []).push({ id, title, items: body.filter((line) => line.trim()) });
      (data.sectionOrder ??= []).push({ kind, id, title });
      continue;
    }
    if (!data.sectionOrder?.some((section) => section.kind === kind)) {
      (data.sectionOrder ??= []).push({ kind, title });
    }
    switch (kind) {
      case 'summary': data.summary = [data.summary, body.join('\n').trim()].filter(Boolean).join('\n'); break;
      case 'experience':
        for (const entry of splitEntries(body, kind)) data.experience.push(readExperience(entry, `exp-${data.experience.length}`));
        break;
      case 'projects':
        for (const entry of splitEntries(body, kind)) data.projects.push(readProject(entry, `proj-${data.projects.length}`));
        break;
      case 'education':
        for (const entry of splitEntries(body, kind)) data.education.push(readEducation(entry, `edu-${data.education.length}`));
        break;
      case 'skills': readSkills(body, data); break;
      case 'certifications': data.certifications.push(...body.filter((line) => line.trim()).map((line) => bulletText(line) ?? line.trim())); break;
    }
  }
  return data;
}

export function formatResumeBullet(text: string): string {
  const indent = text.startsWith('  ') ? '  ' : '';
  const content = text.trim();
  return indent + (/^\d+[.)]\s/.test(content) ? content : '• ' + content);
}

interface SectionBlock {
  richRows?: Record<number, DescriptionLine>;
  id?: string;
  kind?: ResumeSectionKind | 'extra';
  title: string;
  lines: string[];
  entryHeaders?: { index: number; dateIndex?: number }[];
}

export function sectionOrder(data: StructuredResume) {
  const order = [...(data.sectionOrder ?? [])];
  const defaults: [ResumeSectionKind, string][] = usesGuidedLayout(data.pageStyle?.templateId)
    ? [['summary', 'Professional Summary'], ['experience', 'Work Experience'], ['education', 'Education'], ['projects', 'Projects'], ['skills', 'Skills'], ['certifications', 'Certifications']]
    : Object.entries(HEADINGS).map(([kind, names]) => [kind as ResumeSectionKind, names[0]]);
  for (const [kind, title] of defaults) {
    if (!order.some((section) => section.kind === kind)) {
      order.push({ kind, title });
    }
  }
  for (const section of data.customSections ?? []) {
    if (!order.some((item) => item.kind === 'extra' && item.id === section.id)) {
      order.push({ kind: 'extra', id: section.id, title: section.title });
    }
  }
  return order;
}

export function educationBody(entry: ResumeEducation): (string | DescriptionLine)[] {
  const parts = educationParts(entry.details);
  const rich = currentLines(entry.richDescription, parts.description);
  if (!rich) return [entry.details];
  const body: (string | DescriptionLine)[] = [...rich];
  if (parts.grade) body.splice(parts.gradeIndex, 0, parts.grade);
  return body;
}

export function resumeSectionBlocks(source: StructuredResume): SectionBlock[] {
  const data = visibleResume(source);
  const order = sectionOrder(data);
  const withBullets = (bullets: string[]) => bullets.filter((line) => line.trim()).map(formatResumeBullet);
  return order.flatMap((section): SectionBlock[] => {
    let lines: string[];
    let title = section.title;
    const richRows: Record<number, DescriptionLine> = {};
    function append(result: string[], item: string | DescriptionLine) {
      if (typeof item === 'string') { if (item) result.push(...item.split('\n')); return; }
      richRows[result.length] = item;
      result.push([item.prefix, item.runs.map(run => run.text).join('')].filter(Boolean).join(' '));
    }
    const entryHeaders: NonNullable<SectionBlock['entryHeaders']> = [];
    const entryLines = (entries: { title: string; dates: string; body: (string | DescriptionLine)[] }[]) =>
      entries.reduce<string[]>((result, entry) => {
        if (![entry.title, entry.dates, ...entry.body].some(line => typeof line === 'string' ? line.trim() : line.runs.length)) return result;
        if (result.length) result.push('');
        if (entry.title) entryHeaders.push({
          index: result.length,
          dateIndex: entry.dates ? result.length + 1 : undefined,
        });
        for (const item of [entry.title, entry.dates, ...entry.body]) append(result, item);
        return result;
      }, []);
    switch (section.kind) {
      case 'summary': {
        lines = [];
        for (const item of currentLines(data.richSummary, data.summary) ?? [data.summary]) append(lines, item);
        break;
      }
      case 'experience':
        lines = entryLines(data.experience.map((entry) => ({
          title: entry.title, dates: entry.dates,
          body: [[entry.company, entry.location].filter(Boolean).join(' | '), ...(entry.notes ?? []),
            ...(currentLines(entry.richDescription, entry.bullets.join('\n')) ?? withBullets(entry.bullets)), entry.tech?.trim() ? 'Technologies / Skills Used: ' + entry.tech : ''],
        })));
        break;
      case 'education':
        lines = entryLines(data.education.map((entry) => ({
          title: [entry.institution, entry.location].filter(Boolean).join(' | '), dates: entry.dates,
          body: [entry.degree, ...educationBody(entry)],
        })));
        break;
      case 'projects':
        lines = entryLines(data.projects.map((entry) => ({
          title: [entry.title, ...(entry.links ?? []).filter(url => url.trim()).map((url) => '<' + url + '>')].filter(Boolean).join(' '),
          dates: entry.dates,
          body: [...(entry.notes ?? []), ...(currentLines(entry.richDescription, entry.bullets.join('\n')) ?? withBullets(entry.bullets)), entry.tech?.trim() ? 'Technologies / Tools Used: ' + entry.tech : ''],
        })));
        break;
      case 'skills':
        lines = [
          data.skills.map(value => value.trim()).filter(Boolean).join(', '),
          ...(data.skillGroups ?? []).filter(group => group.values.some(value => value.trim())).map(({ label, values }) => (label.trim() ? label + ': ' : '') + values.map(value => value.trim()).filter(Boolean).join(', ')),
        ].filter(Boolean);
        break;
      case 'certifications': lines = withBullets(data.certifications); break;
      case 'extra': {
        const extra = data.customSections?.find((item) => item.id === section.id);
        if (!extra || extra.hidden) return [];
        title = extra.title;
        lines = extra.items;
        break;
      }
    }
    return lines.some((line) => line.trim()) ? [{ title, lines, entryHeaders, richRows, kind: section.kind, ...(section.kind === 'extra' && { id: section.id }) }] : [];
  }).concat(data.unclassified.some((line) => line.trim())
    ? [{ title: 'Unclassified', lines: data.unclassified }]
    : []);
}

export function resumeDisplayRows(section: SectionBlock) {
  const headers = new Map(section.entryHeaders?.map((entry) => [entry.index, entry]));
  const dates = new Set(section.entryHeaders?.map((entry) => entry.dateIndex));
  return section.lines.flatMap((text, index) => {
    if (dates.has(index)) return [];
    const header = headers.get(index);
    return [{ text, rich: section.richRows?.[index], bold: Boolean(header), right: header?.dateIndex === undefined ? '' : section.lines[header.dateIndex] }];
  });
}

export function resumeLocation(info: StructuredResume['personalInfo']): string {
  return [info.city, info.state, info.country].map(value => value?.trim()).filter(Boolean).join(', ');
}

export function resumeContactLines(data: StructuredResume): string[] {
  const { email, phone, links, extra } = data.personalInfo;
  return [email, phone, ...links.map((url, i) => {
    const label = data.personalInfo.linkDetails?.[i]?.label.trim();
    return url.trim() && label ? label + ' <' + url + '>' : url;
  }), resumeLocation(data.personalInfo), ...(extra ?? [])].filter(item => item.trim());
}

export function serializeStructuredResume(data: StructuredResume): string {
  const header = [data.personalInfo.name, data.personalInfo.headline, ...resumeContactLines(data)].filter(Boolean);
  return [header.join('\n'), ...resumeSectionBlocks(data).map(({ title, lines }) =>
    [title, ...lines.map(line => paragraph(line).text)].join('\n'))].filter(Boolean).join('\n\n');
}
