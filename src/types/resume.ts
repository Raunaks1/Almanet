import type { RichDescription } from '../lib/resume/richDescription';
/**
 * Structured resume data model for the Editor Mode live split-screen editor.
 *
 * This is a flat, editor-friendly representation parsed from the raw
 * `extracted_text` string stored in Supabase. It lives entirely in client
 * state — the Supabase schema is untouched.
 */

export interface PersonalInfo {
  firstName?: string;
  lastName?: string;
  city?: string;
  state?: string;
  country?: string;
  photo?: string;
  name: string;
  email: string;
  phone: string;
  links: string[];
  linkDetails?: LinkDetail[];
  headline: string;
  extra?: string[];
}

export interface LinkDetail {
  label: string;
  type: 'Website' | 'LinkedIn' | 'GitHub';
}

export interface EntryOptions {
  richDescription?: RichDescription;
  hidden?: boolean;
  current?: boolean;
  yearsOnly?: boolean;
}

export interface EditorJob {
  id: string;
  title: string;
  company: string;
  description: string;
  url?: string;
  required?: string;
  optional?: string;
  confirmed?: string[];
  analysedAt?: string;
  savedScore?: number;
}

export interface ResumeEducation extends EntryOptions {
  id: string;
  institution: string;
  location?: string;
  degree: string;
  dates: string;
  details: string;
}

export interface ResumeExperience extends EntryOptions {
  id: string;
  title: string;
  company: string;
  tech?: string;
  notes?: string[];
  /** Optional location (e.g. "Pune, India") shown under the company. */
  location?: string;
  dates: string;
  bullets: string[];
}

export interface ResumeProject extends EntryOptions {
  id: string;
  title: string;
  tech: string;
  links?: string[];
  notes?: string[];
  dates: string;
  bullets: string[];
}

export type ResumeSectionKind = 'summary' | 'education' | 'experience' | 'projects' | 'skills' | 'certifications';

export const DEFAULT_RESUME_PAGE = {
  width: 595.28, height: 841.89, margin: 48, bodySize: 10.5, family: 'sans-serif',
} as const;

export interface ResumePageStyle {
  template?: 'classic' | 'studio';
  templateId?: string;
  accent?: string;
  sectionSpacing?: number;
  leading?: number;
  width: number;
  height: number;
  margin: number;
  bodySize: number;
  family: 'serif' | 'sans-serif';
}

export interface StructuredResume {
  documentTitle?: string;
  hiddenSections?: ResumeSectionKind[];
  hiddenCertifications?: number[];
  ignoredChecks?: string[];
  analyses?: EditorJob[];
  selectedAnalysis?: string;
  pageStyle?: ResumePageStyle;
  skillGroups?: { label: string; values: string[]; hidden?: boolean }[];
  customSections?: { id?: string; title: string; items: string[]; hiddenItems?: number[]; hidden?: boolean }[];
  sectionOrder?: (
    | { kind: ResumeSectionKind; title: string }
    | { kind: 'extra'; id?: string; title: string }
  )[];
  personalInfo: PersonalInfo;
  summary: string;
  richSummary?: RichDescription;
  education: ResumeEducation[];
  experience: ResumeExperience[];
  projects: ResumeProject[];
  skills: string[];
  certifications: string[];
  unclassified: string[];
  parseConfidence: 'high' | 'medium' | 'low';
  warnings: string[];
  /** Version of extraction from uploaded file bytes, when verified by the caller. */
  extractor?: number;
}

export function emptyStructuredResume(): StructuredResume {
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
  };
}
