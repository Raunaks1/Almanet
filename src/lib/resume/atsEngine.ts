import { visibleResume } from './editorModel';
/**
 * Hybrid ATS Engine — pure, deterministic, browser-only.
 *
 * Combines:
 * 1. Keyword matching with aliases ({ keyword, aliases? }) — matches canonical names
 *    against resume sections (summary, skills/tech, bullets, title/role, headline).
 * 2. 5-tier placement matrix per keyword (perfect/strong/moderate/weak/missing).
 * 3. Weighted scoring: keywordScore (0.70/0.30), overall (0.25/0.50/0.25 or 0.25/0.75).
 * 4. Deterministic ATS checker (~25 rules) with IGNORE_RULE support via localStorage.
 * 5. Match tiers (strong/fair/poor) and Job-Ready readiness signal.
 *
 * Zero AI calls. Never logs resume text or personal data.
 */

import type { StructuredResume } from '../../types/resume';

/* ── Types ──────────────────────────────────────────────────────────────── */

export type KeywordWeight = 'must-have' | 'good-to-have';
export type PlacementTierName = 'perfect' | 'strong' | 'moderate' | 'weak' | 'missing';
export type MatchTier = 'strong' | 'fair' | 'poor';
export type ATSIssueSeverity = 'BLOCK' | 'WARN';
export type ATSAction =
  | 'HIGHLIGHT_EDITOR_FIELD'
  | 'ADD_SECTION'
  | 'NORMALIZE_PUNCTUATION'
  | 'NORMALIZE_FONT_SIZES'
  | 'FIT_RESUME_TO_PAGE'
  | 'REORDER_SECTIONS'
  | 'REORDER_ENTRIES_CHRONOLOGICALLY'
  | 'REMOVE_ITEMS'
  | 'IGNORE_RULE';

export interface KeywordDef {
  keyword: string;
  weight: KeywordWeight;
  aliases?: string[];
}

export interface PlacementResult {
  canonical: string;
  tier: PlacementTierName;
  score: number; // 100, 75, 50, 25, 0
  foundIn: string[]; // which sections contained it
}

export interface KeywordMatchResult {
  mustHave: PlacementResult[];
  goodToHave: PlacementResult[];
  keywordScore: number; // 0-100
}

export interface OverallScoreResult {
  keywordScore: number;
  atsScore: number;
  roleAlignmentScore?: number;
  overall: number; // 0-100
  matchTier: MatchTier;
}

export interface ATSIssueDetail {
  id: string;
  severity: ATSIssueSeverity;
  category: string;
  message: string;
  detail: string;
  action: ATSAction;
}

export interface ATSCheckResult {
  issues: ATSIssueDetail[];
  ignoredCount: number;
  atsScore: number; // 0-100, ignores ignored rules
  ignoredRuleIds: string[];
}

/* ── Constants ──────────────────────────────────────────────────────────── */

const TIER_SCORES: Record<PlacementTierName, number> = {
  perfect: 100,
  strong: 75,
  moderate: 50,
  weak: 25,
  missing: 0,
};

const localStoragePrefix = 'almanet_ats_ignored_';

// In-memory fallback for environments where localStorage is unavailable.
const memoryStore = new Map<string, Set<string>>();

function storageKey(resumeId: string): string {
  return `${localStoragePrefix}${resumeId}`;
}

/* ── Helpers ────────────────────────────────────────────────────────────── */

function canonicalise(k: string): string {
  return k.toLowerCase().trim();
}

function wordBoundRegex(phrase: string): RegExp {
  const body = phrase.split(/\s+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  return new RegExp(`(?<!\\w)(${body})(?!\\w)`, 'gi');
}

function findInText(text: string, phrase: string): { count: number; offsets: number[] } {
  const low = text.toLowerCase();
  const re = wordBoundRegex(phrase);
  const matches = [...low.matchAll(re)];
  return { count: matches.length, offsets: matches.map((m) => m.index ?? 0) };
}

function getIgnoredRuleIds(resumeId: string): Set<string> {
  if (!resumeId) return new Set();
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(storageKey(resumeId));
      if (raw) return new Set(JSON.parse(raw));
    }
  } catch {
    // fall through to memory store
  }
  return memoryStore.get(storageKey(resumeId)) ?? new Set();
}

function saveIgnoredRuleIds(resumeId: string, ids: Set<string>): void {
  if (!resumeId) return;
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey(resumeId), JSON.stringify([...ids]));
    }
    memoryStore.set(storageKey(resumeId), new Set(ids));
  } catch {
    memoryStore.set(storageKey(resumeId), new Set(ids));
  }
}

/* ── Section text extraction from StructuredResume ─────────────────────── */

interface SectionTexts {
  summary: string;
  headline: string;
  skills: string[];
  tech: string[];
  bullets: string[];
  titleRole: string[];
  customSections: { title: string; items: string[] }[];
  allText: string;
}

function extractSectionTexts(data: StructuredResume): SectionTexts {
  const skills = [...data.skills, ...(data.skillGroups ?? []).flatMap(group => group.values)];
  const tech: string[] = [...data.certifications]; // treat certifications as tech-ish
  const bullets: string[] = [];
  const titleRole: string[] = [];
  const customSections: { title: string; items: string[] }[] = [];

  for (const e of data.experience) {
    titleRole.push(e.title);
    titleRole.push(e.company);
    if (e.location) titleRole.push(e.location);
    if (e.tech) tech.push(e.tech);
    bullets.push(...e.bullets, ...(e.notes ?? []));
  }
  for (const p of data.projects) {
    titleRole.push(p.title);
    if (p.tech) tech.push(p.tech);
    bullets.push(...p.bullets, ...(p.notes ?? []));
  }
  for (const edu of data.education) {
    titleRole.push(edu.institution);
    titleRole.push(edu.degree);
    bullets.push(edu.details);
  }

  if (data.customSections) {
    for (const cs of data.customSections) {
      if (cs.hidden) continue;
      customSections.push(cs);
      bullets.push(...cs.items);
    }
  }

  return {
    summary: data.summary,
    headline: data.personalInfo.headline,
    skills,
    tech,
    bullets,
    titleRole,
    customSections,
    allText: [data.summary, data.personalInfo.headline, ...skills, ...tech, ...bullets, ...titleRole].join(' '),
  };
}

/* ── 1. Keyword matching with aliases ───────────────────────────────────── */

/** Normalise keywords into a flat map: canonical -> { aliases, weight } */
function normaliseKeywords(keywords: KeywordDef[]): Map<string, { aliases: string[]; weight: KeywordWeight }> {
  const map = new Map<string, { aliases: string[]; weight: KeywordWeight }>();
  for (const kw of keywords) {
    const canonical = canonicalise(kw.keyword);
    if (!canonical) continue;
    const aliases = new Set<string>([canonical, ...(kw.aliases ?? [])]);
    map.set(canonical, { aliases: Array.from(aliases), weight: kw.weight });
  }
  return map;
}

/** Determine placement tier for one keyword against section texts. */
function placeKeyword(keyword: string, aliases: string[], sections: SectionTexts): PlacementResult {
  const allAliases = [canonicalise(keyword), ...aliases.map(canonicalise)];
  const foundIn: string[] = [];

  const inSummary = allAliases.some((a) => findInText(sections.summary, a).count > 0);
  const inHeadline = allAliases.some((a) => findInText(sections.headline, a).count > 0);
  const inSkills = sections.skills.some((s) => allAliases.some((a) => findInText(s, a).count > 0));
  const inTech = sections.tech.some((s) => allAliases.some((a) => findInText(s, a).count > 0));
  const inBullets = sections.bullets.some((b) => allAliases.some((a) => findInText(b, a).count > 0));
  const inTitleRole = sections.titleRole.some((t) => allAliases.some((a) => findInText(t, a).count > 0));

  if (inSummary) foundIn.push('summary');
  if (inSkills) foundIn.push('skills');
  if (inTech) foundIn.push('tech');
  if (inBullets) foundIn.push('bullets');
  if (inTitleRole) foundIn.push('title/role');
  if (inHeadline) foundIn.push('headline');

  let tier: PlacementTierName;
  if (foundIn.length === 0) {
    tier = 'missing';
  } else if (
    inSummary &&
    (inSkills || inTech || inBullets || inTitleRole || inHeadline)
  ) {
    tier = 'perfect';
  } else if ((inSkills || inTech) && inBullets) {
    tier = 'strong';
  } else if (inBullets || inTitleRole || inHeadline || (inSummary && foundIn.length === 1)) {
    tier = 'moderate';
  } else if ((inSkills || inTech) && !inBullets) {
    tier = 'weak';
  } else {
    tier = 'moderate';
  }

  return {
    canonical: allAliases[0],
    tier,
    score: TIER_SCORES[tier],
    foundIn,
  };
}

/** Match all keywords against resume sections. Returns placement + score. */
export function matchKeywordsWithAliases(
  keywords: KeywordDef[],
  data: StructuredResume,
): KeywordMatchResult {
  const sections = extractSectionTexts(visibleResume(data));
  const normalised = normaliseKeywords(keywords);

  const mustHave: PlacementResult[] = [];
  const goodToHave: PlacementResult[] = [];

  for (const [canonical, { aliases, weight }] of normalised) {
    const placement = placeKeyword(canonical, aliases, sections);
    if (weight === 'must-have') mustHave.push(placement);
    else goodToHave.push(placement);
  }

  const avg = (arr: PlacementResult[]): number => {
    if (arr.length === 0) return 0;
    return arr.reduce((s, p) => s + p.score, 0) / arr.length;
  };

  const mustHaveAvg = avg(mustHave);
  const goodToHaveAvg = avg(goodToHave);

  // Normalize: if one bucket is empty, use only the other.
  let keywordScore: number;
  if (mustHave.length > 0 && goodToHave.length > 0) {
    keywordScore = Math.round(0.70 * mustHaveAvg + 0.30 * goodToHaveAvg);
  } else if (mustHave.length > 0) {
    keywordScore = Math.round(mustHaveAvg);
  } else if (goodToHave.length > 0) {
    keywordScore = Math.round(goodToHaveAvg);
  } else {
    keywordScore = 0;
  }

  return { mustHave, goodToHave, keywordScore };
}

/* ── 3. Overall score formulas ─────────────────────────────────────────── */

export function computeOverallScore(
  atsScore: number,
  keywordScore: number,
  roleAlignmentScore?: number,
): OverallScoreResult {
  let overall: number;
  if (roleAlignmentScore != null) {
    overall = Math.round(0.25 * atsScore + 0.50 * keywordScore + 0.25 * roleAlignmentScore);
  } else {
    overall = Math.round(0.25 * atsScore + 0.75 * keywordScore);
  }

  const matchTier: MatchTier = overall >= 80 ? 'strong' : overall >= 50 ? 'fair' : 'poor';

  return {
    keywordScore,
    atsScore,
    roleAlignmentScore,
    overall,
    matchTier,
  };
}

/* ── 4. Deterministic ATS checker (~25 rules) ──────────────────────────── */

function extractAllResumeText(data: StructuredResume): string {
  const sections = extractSectionTexts(visibleResume(data));
  return sections.allText;
}

export function runATSChecker(
  data: StructuredResume,
  resumeId: string,
): ATSCheckResult {
  const issues: ATSIssueDetail[] = [];
  const ignored = getIgnoredRuleIds(resumeId);
  const text = extractAllResumeText(data);

  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const wordCount = words.length;

  // Section detection (lightweight)
  const lowerLines = text.split('\n').map((l) => l.toLowerCase().trim());
  const hasExperience = lowerLines.some((l) => /experience|employment|work experience/.test(l));
  const hasEducation = lowerLines.some((l) => /education|academic/.test(l));
  const hasSkills = lowerLines.some((l) => /skills|technical|tools|technologies/.test(l));
  const hasSummary = lowerLines.some((l) => /summary|objective|profile/.test(l));
  const hasProjects = lowerLines.some((l) => /project/.test(l));

  const allSectionsPresent = hasExperience && hasEducation && hasSkills && hasSummary;
  const missingCoreSections: string[] = [];
  if (!hasExperience) missingCoreSections.push('Experience');
  if (!hasEducation) missingCoreSections.push('Education');
  if (!hasSkills) missingCoreSections.push('Skills');
  if (!hasSummary) missingCoreSections.push('Summary/Objective');

  // ── 1. Missing core sections ──
  for (const section of missingCoreSections) {
    issues.push({
      id: `ats-missing-${section.toLowerCase().replace(/\s+/g, '-')}`,
      severity: section === 'Experience' ? 'BLOCK' : 'WARN',
      category: 'structure',
      message: `Missing ${section} section`,
      detail: `Your resume does not include a ${section} section.`,
      action: 'ADD_SECTION',
    });
  }

  // ── 2. Contact completeness ──
  const hasEmail = /\S+@\S+\.\S+/.test(text);
  const hasPhone = /(\+?\d[\d\s-]{7,})/.test(text);
  if (!hasEmail) {
    issues.push({
      id: 'ats-missing-email',
      severity: 'BLOCK',
      category: 'contact',
      message: 'Missing email address',
      detail: 'No email address found in resume text.',
      action: 'HIGHLIGHT_EDITOR_FIELD',
    });
  }
  if (!hasPhone) {
    issues.push({
      id: 'ats-missing-phone',
      severity: 'WARN',
      category: 'contact',
      message: 'Missing phone number',
      detail: 'No phone number detected.',
      action: 'HIGHLIGHT_EDITOR_FIELD',
    });
  }

  // ── 3. Skill count ──
  const skillCount = data.skills.length;
  if (skillCount < 3) {
    issues.push({
      id: 'ats-low-skill-count',
      severity: skillCount === 0 ? 'BLOCK' : 'WARN',
      category: 'content',
      message: 'Too few skills listed',
      detail: `Only ${skillCount} skill(s) listed. Add at least 3–5 relevant technologies.`,
      action: 'HIGHLIGHT_EDITOR_FIELD',
    });
  }

  // ── 4. Degree/CGPA details ──
  for (const edu of data.education) {
    if (!edu.degree.trim()) {
      issues.push({
        id: 'ats-missing-degree',
        severity: 'WARN',
        category: 'content',
        message: 'Missing degree in education entry',
        detail: `Education entry "${edu.institution}" has no degree specified.`,
        action: 'HIGHLIGHT_EDITOR_FIELD',
      });
    }
    if (!edu.details.trim()) {
      issues.push({
        id: 'ats-missing-cgpa-details',
        severity: 'WARN',
        category: 'content',
        message: 'Missing CGPA or coursework details',
        detail: `Education entry "${edu.institution}" lacks details (CGPA, honours, coursework).`,
        action: 'HIGHLIGHT_EDITOR_FIELD',
      });
    }
  }

  // ── 5. Bullet count/length ──
  const allBullets: string[] = [];
  for (const e of data.experience) allBullets.push(...e.bullets);
  for (const p of data.projects) allBullets.push(...p.bullets);
  for (const edu of data.education) if (edu.details.trim()) allBullets.push(edu.details);
  if (data.customSections) {
    for (const cs of data.customSections) allBullets.push(...cs.items);
  }

  const bulletsWithNoMetric = allBullets.filter((b) => !/\d/.test(b) && b.split(/\s+/).length > 8).length;
  if (bulletsWithNoMetric > 0) {
    issues.push({
      id: 'ats-no-metrics',
      severity: 'WARN',
      category: 'content',
      message: 'Bullets lack measurable results',
      detail: `${bulletsWithNoMetric} bullet(s) have no number or measurable outcome.`,
      action: 'HIGHLIGHT_EDITOR_FIELD',
    });
  }

  const weakVerbPrefixes = ['worked on', 'responsible for', 'helped', 'assisted with', 'participated in', 'involved in', 'tried to', 'familiar with', 'knowledge of'];
  const weakVerbBullets = allBullets.filter((b) =>
    weakVerbPrefixes.some((v) => b.toLowerCase().startsWith(v))
  ).length;
  if (weakVerbBullets > 0) {
    issues.push({
      id: 'ats-weak-verbs',
      severity: 'WARN',
      category: 'content',
      message: 'Weak action verbs detected',
      detail: `${weakVerbBullets} bullet(s) start with weak phrases like "worked on" or "responsible for".`,
      action: 'HIGHLIGHT_EDITOR_FIELD',
    });
  }

  // ── 6. Action-verb openings ──
  const strongVerbs = ['built', 'developed', 'implemented', 'designed', 'automated', 'led', 'reduced', 'managed', 'created', 'optimised', 'analysed', 'delivered', 'engineered', 'architected', 'deployed', 'migrated'];
  const actionStartedBullets = allBullets.filter((b) => strongVerbs.some((v) => b.toLowerCase().startsWith(v))).length;
  if (allBullets.length > 0 && actionStartedBullets === 0) {
    issues.push({
      id: 'ats-no-action-verbs',
      severity: 'WARN',
      category: 'content',
      message: 'No bullets start with strong action verbs',
      detail: `None of the ${allBullets.length} bullet(s) begin with a strong verb (Built, Developed, Led, etc.).`,
      action: 'HIGHLIGHT_EDITOR_FIELD',
    });
  }

  // ── 7. Empty sections ──
  if (data.skills.length === 0 && hasSkills) {
    issues.push({
      id: 'ats-empty-skills-section',
      severity: 'WARN',
      category: 'content',
      message: 'Empty Skills section',
      detail: 'Skills section exists but contains no entries.',
      action: 'HIGHLIGHT_EDITOR_FIELD',
    });
  }
  if (data.experience.length === 0 && hasExperience) {
    issues.push({
      id: 'ats-empty-experience-section',
      severity: 'WARN',
      category: 'content',
      message: 'Empty Experience section',
      detail: 'Experience section exists but contains no entries.',
      action: 'ADD_SECTION',
    });
  }

  // ── 8. Date consistency ──
  const dateRanges = text.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}\s*[-–]\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)?\s*\d{4}|Present/g) ?? [];
  const hasDates = dateRanges.length > 0;
  if (hasExperience && !hasDates) {
    issues.push({
      id: 'ats-missing-dates',
      severity: 'WARN',
      category: 'content',
      message: 'Missing date ranges',
      detail: 'Experience entries lack date ranges (e.g., "Jan 2022 - Present").',
      action: 'HIGHLIGHT_EDITOR_FIELD',
    });
  }

  // ── 9. Reverse chronological order (heuristic) ──
  // Simplified: just check that dates appear in experience entries
  const expWithDates = data.experience.filter((e) => /\d{4}/.test(e.dates)).length;
  if (data.experience.length > 1 && expWithDates === 0) {
    issues.push({
      id: 'ats-not-reverse-chronological',
      severity: 'WARN',
      category: 'content',
      message: 'Entries may not be in reverse chronological order',
      detail: 'List your most recent experience first.',
      action: 'REORDER_ENTRIES_CHRONOLOGICALLY',
    });
  }

  // ── 10. Punctuation consistency ──
  const bulletEndsWithPeriod = allBullets.filter((b) => b.trim().endsWith('.')).length;
  const bulletEndsNoPeriod = allBullets.filter((b) => b.trim().length > 0 && !b.trim().endsWith('.')).length;
  if (bulletEndsWithPeriod > 0 && bulletEndsNoPeriod > 0) {
    issues.push({
      id: 'ats-inconsistent-punctuation',
      severity: 'WARN',
      category: 'content',
      message: 'Inconsistent bullet punctuation',
      detail: 'Some bullets end with periods and others do not. Choose one style.',
      action: 'NORMALIZE_PUNCTUATION',
    });
  }

  // ── 11. Project URLs ──
  const hasProjectUrls = data.projects.some((p) => /https?:\/\//.test(p.title + ' ' + p.tech + ' ' + p.bullets.join(' ')));
  if (hasProjects && !hasProjectUrls) {
    issues.push({
      id: 'ats-missing-project-urls',
      severity: 'WARN',
      category: 'content',
      message: 'Project URLs missing',
      detail: 'Project entries lack links to live demos or repositories.',
      action: 'HIGHLIGHT_EDITOR_FIELD',
    });
  }

  // ── 12. High school removal hint ──
  const hasCollege = data.education.some((e) => /college|university|institute|b\.?tech|b\.?e\.?|m\.?tech|m\.?e\.?|bachelor|master/i.test(e.institution + ' ' + e.degree));
  const hasHighSchool = data.education.some((e) => /school|high school|secondary|10th|12th/i.test(e.institution));
  if (hasCollege && hasHighSchool) {
    issues.push({
      id: 'ats-remove-high-school',
      severity: 'WARN',
      category: 'content',
      message: 'Consider removing high school',
      detail: 'You have college/university education listed; high school can be omitted for space.',
      action: 'REMOVE_ITEMS',
    });
  }

  // ── 13. Font-size floor ──
  // Not directly detectable from text; emit as informational
  issues.push({
    id: 'ats-font-size-floor',
    severity: 'WARN',
    category: 'formatting',
    message: 'Check font sizes',
    detail: 'Ensure body text is at least 10pt and headings at least 12pt.',
    action: 'NORMALIZE_FONT_SIZES',
  });

  // ── 14. Reorder sections ──
  if (!allSectionsPresent && data.customSections && data.customSections.length > 0) {
    issues.push({
      id: 'ats-reorder-sections',
      severity: 'WARN',
      category: 'structure',
      message: 'Reorder sections for ATS',
      detail: 'Place core sections (Experience, Education, Skills) before custom sections.',
      action: 'REORDER_SECTIONS',
    });
  }

  // ── 15. Fit resume to page ──
  if (wordCount > 900) {
    issues.push({
      id: 'ats-fit-to-page',
      severity: 'WARN',
      category: 'formatting',
      message: 'Resume may exceed one page',
      detail: `~${wordCount} words detected. Consider trimming to fit one page.`,
      action: 'FIT_RESUME_TO_PAGE',
    });
  }

  // ── Apply ignored rules ──
  const activeIssues = issues.filter((i) => !ignored.has(i.id));
  const ignoredCount = issues.length - activeIssues.length;
  const total = Math.max(1, issues.length);
  const passed = total - activeIssues.length - ignoredCount;
  const atsScore = Math.round((passed / Math.max(1, total - ignoredCount)) * 100);

  return {
    issues: activeIssues,
    ignoredCount,
    atsScore,
    ignoredRuleIds: [...ignored],
  };
}

/** Ignore (hide) a rule ID for a given resume. */
export function ignoreATSRule(resumeId: string, ruleId: string): void {
  const ids = getIgnoredRuleIds(resumeId);
  ids.add(ruleId);
  saveIgnoredRuleIds(resumeId, ids);
}

/** Un-ignore a rule ID. */
export function unignoreATSRule(resumeId: string, ruleId: string): void {
  const ids = getIgnoredRuleIds(resumeId);
  ids.delete(ruleId);
  saveIgnoredRuleIds(resumeId, ids);
}

/** Check if a rule is ignored for a resume. */
export function isATSRuleIgnored(resumeId: string, ruleId: string): boolean {
  return getIgnoredRuleIds(resumeId).has(ruleId);
}

/* ── 5. Match tier + readiness ─────────────────────────────────────────── */

export function getMatchTier(overall: number): MatchTier {
  return overall >= 80 ? 'strong' : overall >= 50 ? 'fair' : 'poor';
}

export function isJobReady(overall: number, blockIssues: ATSIssueDetail[]): boolean {
  return overall >= 80 && blockIssues.filter((i) => i.severity === 'BLOCK').length === 0;
}
