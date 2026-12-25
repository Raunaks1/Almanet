import type { EditorJob, ResumeSectionKind, StructuredResume } from '../../types/resume';
import { computeATSReadiness } from './atsLogic';
import { matchKeywordsWithAliases, type KeywordDef } from './atsEngine';
import { findKeywords, SKILL_DICTIONARY } from './skillDictionary';
import { serializeStructuredResume } from './parseResume';
import { resumeSectionBlocks } from './structuredResumeParser';
import { visibleResume } from './editorModel';

export const checks = [
  ['missing-email', 'Email address', 'summary', 'Email'],
  ['missing-phone', 'Phone number', 'summary', 'Phone'],
  ['missing-skills', 'Skills section', 'skills', 'Skills'],
  ['missing-experience', 'Work experience', 'experience', 'Job title'],
  ['missing-education', 'Education section', 'education', 'Institution'],
  ['missing-summary', 'Professional summary', 'summary', 'Professional summary'],
  ['length', '250–900 words', 'experience', 'Bullets'],
  ['weak-verbs', 'Action verbs', 'experience', 'Bullets'],
  ['no-metrics', 'Measurable results', 'experience', 'Bullets'],
  ['long-lines', 'Line length', 'summary', 'Professional summary'],
] as const;

export function readiness(data: StructuredResume) {
  const text = serializeStructuredResume(data);
  if (!text.trim()) return null;
  const result = computeATSReadiness(text);
  const visible = visibleResume(data);
  const rows = checks.map(([key, label, section, field], i) => {
    const issue = result.issues.find(item => key === 'length' ? /^ats-too-/.test(item.id) : item.id === 'ats-' + key);
    let target: ResumeSectionKind = section;
    if (issue && i >= 6) {
      for (const kind of ['projects', 'experience', 'education', 'skills', 'summary', 'certifications'] as const) {
        const block = resumeSectionBlocks(visible).find(item => item.kind === kind)?.lines.join('\n');
        if (block && computeATSReadiness(block).issues.some(item => item.id === issue.id)) { target = kind; break; }
      }
    }
    return { key, label, section: target, field: target === 'summary' && i >= 6 ? 'Professional summary' : field,
      issue, stage: i < 3 ? 0 : i < 6 ? 1 : 2,
      ignored: !!issue && data.ignoredChecks?.includes(issue.id) };
  });
  const pending = rows.filter(row => row.issue && !row.ignored);
  return { ...result, rows, pending, stage: pending[0]?.stage, label: result.score >= 70 ? 'Strong' : result.score >= 40 ? 'Fair' : 'Needs work' };
}

export function requirements(job: EditorJob): KeywordDef[] {
  const optional: string[] = [];
  const required: string[] = [];
  let group = required;
  for (const sentence of job.description.split(/\n|[.;]\s+|(?=\b(?:optional|preferred|bonus|required|must.have|nice.to.have)\s*:)/i)) {
    if (/^\s*(optional|preferred|bonus|nice.to.have)/i.test(sentence)) group = optional;
    if (/^\s*(required|must.have|requirements)/i.test(sentence)) group = required;
    const destination = /\b(preferred|optional|a plus|nice.to.have)\b/i.test(sentence) ? optional : group;
    destination.push(sentence);
  }
  const definitions = new Map<string, KeywordDef>();
  function add(lines: string[], manual: string | undefined, weight: KeywordDef['weight']) {
    const words = [...findKeywords(lines.join('\n')).map(hit => hit.canonical), ...(manual ?? '').split(',')];
    for (const raw of words) {
      const term = raw.trim().toLowerCase();
      if (!term) continue;
      const skill = SKILL_DICTIONARY.find(item => item.canonical.toLowerCase() === term || item.aliases.includes(term));
      const keyword = skill?.canonical ?? term;
      definitions.set(keyword, { keyword, aliases: skill?.aliases, weight });
    }
  }
  add(optional, job.optional, 'good-to-have');
  add(required, job.required, 'must-have');
  return Array.from(definitions.values());
}

export function jobResult(data: StructuredResume, job: EditorJob) {
  const defs = requirements(job);
  const match = matchKeywordsWithAliases(defs, data);
  const visible = visibleResume(data);
  const titles = [visible.personalInfo.headline, ...visible.experience.map(entry => entry.title)];
  const role = job.title.toLowerCase().trim();
  const criteria = [{ label: job.title, found: !!role && titles.some(title => title.trim().toLowerCase() === role) }];
  const degree = job.description.match(/\b(bachelor(?:'s)?|master(?:'s)?|b\.?tech|m\.?tech|ph\.?d)\b/i)?.[0];
  if (degree) criteria.push({ label: degree + ' degree', found: visible.education.some(item => item.degree.toLowerCase().includes(degree.toLowerCase())) });
  const years = job.description.match(/\b[1-9]\d*\+?\s+years?\b/i)?.[0];
  if (years) criteria.push({ label: years + ' of relevant experience', found: false });
  return { ...match, criteria, score: defs.length && serializeStructuredResume(data).trim() ? match.keywordScore : null };
}

export function unsafeRewrite(source: string, proposed: string) {
  const skills = new Set(findKeywords(source).map(hit => hit.canonical));
  const numbers = (text: string) => text.match(/\d+(?:[.,]\d+)*%?/g)?.sort().join('|');
  return numbers(source) !== numbers(proposed) ||
    findKeywords(proposed).some(hit => !skills.has(hit.canonical));
}
