/**
 * Unit tests for atsEngine.ts — synthetic fixtures only.
 * No real resume text or personal data.
 */

import { describe, it, expect } from 'vitest';
import {
  matchKeywordsWithAliases,
  computeOverallScore,
  runATSChecker,
  ignoreATSRule,
  unignoreATSRule,
  isATSRuleIgnored,
  type ATSAction,
} from './atsEngine';
import type { StructuredResume } from '../../types/resume';

function makeResume(overrides: Partial<StructuredResume> = {}): StructuredResume {
  return {
    personalInfo: { name: '', email: '', phone: '', links: [], headline: '' },
    summary: '',
    education: [],
    experience: [],
    projects: [],
    skills: [],
    certifications: [],
    unclassified: [],
    parseConfidence: 'high',
    warnings: [],
    ...overrides,
  };
}

/* ── 5-tier placement matrix ──────────────────────────────────────────── */

describe('5-tier placement matrix', () => {
  it('tier 4 perfect: keyword in summary AND skills/bullets/title/headline', () => {
    const data = makeResume({
      summary: 'Experienced React developer with TypeScript skills.',
      skills: ['React', 'TypeScript'],
      experience: [{ id: 'e1', title: 'React Developer', company: 'Acme', dates: '2022-2024', bullets: ['Built with React'] }],
    });
    const result = matchKeywordsWithAliases(
      [{ keyword: 'React', weight: 'must-have', aliases: ['reactjs'] }],
      data,
    );
    const r = result.mustHave[0];
    expect(r.tier).toBe('perfect');
    expect(r.score).toBe(100);
    expect(r.foundIn).toContain('summary');
    expect(r.foundIn).toContain('skills');
  });

  it('tier 3 strong: keyword in skills AND bullets', () => {
    const data = makeResume({
      skills: ['Python'],
      experience: [{ id: 'e1', title: 'Dev', company: 'Acme', dates: '2022-2024', bullets: ['Built with Python'] }],
    });
    const result = matchKeywordsWithAliases(
      [{ keyword: 'Python', weight: 'must-have' }],
      data,
    );
    expect(result.mustHave[0].tier).toBe('strong');
    expect(result.mustHave[0].score).toBe(75);
  });

  it('tier 2 moderate: keyword in bullets only', () => {
    const data = makeResume({
      experience: [{ id: 'e1', title: 'Dev', company: 'Acme', dates: '2022-2024', bullets: ['Used Java for backend'] }],
    });
    const result = matchKeywordsWithAliases(
      [{ keyword: 'Java', weight: 'must-have' }],
      data,
    );
    expect(result.mustHave[0].tier).toBe('moderate');
    expect(result.mustHave[0].score).toBe(50);
  });

  it('tier 1 weak: keyword in skills only (not in bullets)', () => {
    const data = makeResume({
      skills: ['Go'],
      experience: [{ id: 'e1', title: 'Dev', company: 'Acme', dates: '2022-2024', bullets: ['Built services'] }],
    });
    const result = matchKeywordsWithAliases(
      [{ keyword: 'Go', weight: 'must-have' }],
      data,
    );
    expect(result.mustHave[0].tier).toBe('weak');
    expect(result.mustHave[0].score).toBe(25);
  });

  it('tier 0 missing: keyword absent everywhere', () => {
    const data = makeResume({
      skills: ['React'],
      experience: [{ id: 'e1', title: 'Dev', company: 'Acme', dates: '2022-2024', bullets: ['Built with React'] }],
    });
    const result = matchKeywordsWithAliases(
      [{ keyword: 'Rust', weight: 'must-have' }],
      data,
    );
    expect(result.mustHave[0].tier).toBe('missing');
    expect(result.mustHave[0].score).toBe(0);
  });
});

/* ── Alias matching ───────────────────────────────────────────────────── */

describe('alias matching', () => {
  it('matches alias "reactjs" to canonical "React"', () => {
    const data = makeResume({
      skills: ['reactjs'],
    });
    const result = matchKeywordsWithAliases(
      [{ keyword: 'React', weight: 'must-have', aliases: ['reactjs', 'react.js'] }],
      data,
    );
    expect(result.mustHave[0].tier).toBe('weak'); // in skills only, not bullets
    expect(result.mustHave[0].score).toBe(25);
  });

  it('matches alias "gcp" / "google cloud" to canonical "GCP"', () => {
    const data = makeResume({
      skills: ['Google Cloud'],
    });
    const result = matchKeywordsWithAliases(
      [{ keyword: 'GCP', weight: 'must-have', aliases: ['gcp', 'google cloud', 'google cloud platform'] }],
      data,
    );
    expect(result.mustHave[0].tier).toBe('weak');
  });

  it('matches multi-word alias "next.js" in bullets', () => {
    const data = makeResume({
      experience: [{ id: 'e1', title: 'Dev', company: 'Acme', dates: '2022-2024', bullets: ['Built with Next.js'] }],
    });
    const result = matchKeywordsWithAliases(
      [{ keyword: 'Next.js', weight: 'must-have', aliases: ['nextjs', 'next'] }],
      data,
    );
    expect(result.mustHave[0].tier).toBe('moderate');
  });
});

/* ── keywordScore / overall formulas ──────────────────────────────────── */

describe('keywordScore and overall formulas', () => {
  it('keywordScore = 0.70 * mustHave + 0.30 * goodToHave', () => {
    const data = makeResume({
      summary: 'React and Python developer.',
      skills: ['React', 'Python'],
      experience: [{ id: 'e1', title: 'Dev', company: 'Acme', dates: '2022-2024', bullets: ['React work', 'Python work'] }],
    });
    const result = matchKeywordsWithAliases(
      [
        { keyword: 'React', weight: 'must-have' },    // perfect = 100 (summary+skills)
        { keyword: 'Python', weight: 'must-have' },    // perfect = 100 (summary+skills)
        { keyword: 'SQL', weight: 'good-to-have' },     // missing = 0
      ],
      data,
    );
    // mustHave avg = (100 + 100) / 2 = 100, goodToHave avg = 0 / 1 = 0
    // keywordScore = round(0.70 * 100 + 0.30 * 0) = 70
    expect(result.keywordScore).toBe(70);
  });

  it('keywordScore normalizes when only mustHave exists', () => {
    const data = makeResume({
      summary: 'React developer.',
      skills: ['React'],
      experience: [{ id: 'e1', title: 'Dev', company: 'Acme', dates: '2022-2024', bullets: ['React'] }],
    });
    const result = matchKeywordsWithAliases(
      [{ keyword: 'React', weight: 'must-have' }],
      data,
    );
    expect(result.keywordScore).toBe(100);
  });

  it('keywordScore is 0 when no keywords', () => {
    const data = makeResume({ skills: [], experience: [] });
    const result = matchKeywordsWithAliases([], data);
    expect(result.keywordScore).toBe(0);
  });

  it('overall with role-alignment: 0.25*ats + 0.50*keyword + 0.25*role', () => {
    const overall = computeOverallScore(80, 100, 80);
    expect(overall.overall).toBe(Math.round(0.25 * 80 + 0.50 * 100 + 0.25 * 80)); // = 90
    expect(overall.matchTier).toBe('strong');
  });

  it('overall without role-alignment: 0.25*ats + 0.75*keyword', () => {
    const overall = computeOverallScore(100, 100);
    expect(overall.overall).toBe(Math.round(0.25 * 100 + 0.75 * 100)); // = 100
    expect(overall.matchTier).toBe('strong');
  });

  it('matchTier strong >= 80', () => {
    expect(computeOverallScore(100, 100).matchTier).toBe('strong');
    expect(computeOverallScore(80, 80).matchTier).toBe('strong');
  });

  it('matchTier fair 50-79', () => {
    expect(computeOverallScore(60, 60).matchTier).toBe('fair');
    expect(computeOverallScore(50, 50).matchTier).toBe('fair');
  });

  it('matchTier poor < 50', () => {
    expect(computeOverallScore(30, 30).matchTier).toBe('poor');
    expect(computeOverallScore(49, 49).matchTier).toBe('poor');
  });
});

/* ── IGNORE_RULE math ─────────────────────────────────────────────────── */

describe('IGNORE_RULE and atsScore', () => {
  it('atsScore excludes ignored rules', () => {
    const data = makeResume({
      personalInfo: { name: 'A', email: 'a@b.com', phone: '1234567890', links: [], headline: '' },
      skills: ['React'],
      experience: [{ id: 'e1', title: 'Dev', company: 'Acme', dates: '2022-2024', bullets: ['Built with React'] }],
      education: [{ id: 'edu1', institution: 'Uni', degree: 'BS', dates: '2020-2024', details: 'CGPA 8.0' }],
    });
    const result = runATSChecker(data, 'resume-1');
    const total = result.issues.length + result.ignoredCount;
    expect(total).toBeGreaterThan(0);

    // Ignore one rule and recompute
    ignoreATSRule('resume-1', result.issues[0].id);
    const result2 = runATSChecker(data, 'resume-1');
    expect(result2.ignoredCount).toBe(1);
    expect(result2.atsScore).toBeGreaterThanOrEqual(result.atsScore);

    // Clean up
    unignoreATSRule('resume-1', result.issues[0].id);
  });

  it('isATSRuleIgnored tracks ignored state', () => {
    const data = makeResume({
      personalInfo: { name: 'A', email: 'a@b.com', phone: '1234567890', links: [], headline: '' },
      skills: ['React'],
      experience: [{ id: 'e1', title: 'Dev', company: 'Acme', dates: '2022-2024', bullets: ['Built'] }],
      education: [{ id: 'edu1', institution: 'Uni', degree: 'BS', dates: '2020-2024', details: 'CGPA 8.0' }],
    });
    const result = runATSChecker(data, 'resume-2');
    const ruleId = result.issues[0].id;
    expect(isATSRuleIgnored('resume-2', ruleId)).toBe(false);
    ignoreATSRule('resume-2', ruleId);
    expect(isATSRuleIgnored('resume-2', ruleId)).toBe(true);
    unignoreATSRule('resume-2', ruleId);
    expect(isATSRuleIgnored('resume-2', ruleId)).toBe(false);
  });
});

/* ── Command generation ───────────────────────────────────────────────── */

describe('command generation', () => {
  it('emits supported actions', () => {
    const data = makeResume({
      personalInfo: { name: 'A', email: '', phone: '', links: [], headline: '' },
      skills: [],
      experience: [],
      education: [],
    });
    const result = runATSChecker(data, 'resume-3');
    const actions = result.issues.map((i) => i.action);
    // Should include ADD_SECTION, HIGHLIGHT_EDITOR_FIELD etc.
    expect(actions.some((a) => a === 'ADD_SECTION')).toBe(true);
    expect(actions.some((a) => a === 'HIGHLIGHT_EDITOR_FIELD')).toBe(true);
  });

  it('every issue has a valid action', () => {
    const data = makeResume({
      personalInfo: { name: 'A', email: 'a@b.com', phone: '1234567890', links: [], headline: '' },
      skills: ['React'],
      experience: [{ id: 'e1', title: 'Dev', company: 'Acme', dates: '2022-2024', bullets: ['Built with React'] }],
      education: [{ id: 'edu1', institution: 'Uni', degree: 'BS', dates: '2020-2024', details: 'CGPA 8.0' }],
    });
    const result = runATSChecker(data, 'resume-4');
    const validActions: ATSAction[] = [
      'HIGHLIGHT_EDITOR_FIELD', 'ADD_SECTION', 'NORMALIZE_PUNCTUATION',
      'NORMALIZE_FONT_SIZES', 'FIT_RESUME_TO_PAGE', 'REORDER_SECTIONS',
      'REORDER_ENTRIES_CHRONOLOGICALLY', 'REMOVE_ITEMS', 'IGNORE_RULE',
    ];
    for (const issue of result.issues) {
      expect(validActions).toContain(issue.action);
    }
  });

  it('empty resume generates missing core sections', () => {
    const data = makeResume({
      personalInfo: { name: '', email: '', phone: '', links: [], headline: '' },
      skills: [],
      experience: [],
      education: [],
    });
    const result = runATSChecker(data, 'resume-5');
    const ids = result.issues.map((i) => i.id);
    expect(ids.some((id) => id.includes('missing-experience'))).toBe(true);
    expect(ids.some((id) => id.includes('missing-education'))).toBe(true);
    expect(ids.some((id) => id.includes('missing-skills'))).toBe(true);
  });
});

/* ── Custom sections included in scoring ──────────────────────────────── */

describe('customSections in scoring', () => {
  it('includes customSections items in keyword matching', () => {
    const data = makeResume({
      customSections: [
        { id: 'awards', title: 'Awards', items: ['Best Hacker 2023', 'React Expert'], hidden: false },
      ],
    });
    const result = matchKeywordsWithAliases(
      [{ keyword: 'React', weight: 'must-have' }],
      data,
    );
    // React found in customSections items -> counted as bullet (via customSections.items pushed to bullets)
    expect(result.mustHave[0].tier).toBe('moderate'); // in bullets only
  });
});
