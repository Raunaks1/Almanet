import { DEFAULT_RESUME_PAGE } from '../../types/resume';
import type { ResumePageStyle, StructuredResume } from '../../types/resume';
import { sectionOrder } from './structuredResumeParser';

export type TemplateCategory = 'Technical' | 'College' | 'Professional' | 'ATS-friendly';
export type TemplateDensity = 'Low content' | 'Medium content' | 'High content';
export interface TemplateDesign {
  header: 'center' | 'left' | 'right';
  heading: 'rule' | 'band' | 'plain' | 'accent-rule';
  nameScale: number;
  headingScale: number;
  accent: string;
  columns?: 2;
  educationTable?: boolean;
  uppercase?: boolean;
}
export interface ResumeTemplate {
  id: string;
  name: string;
  description: string;
  categories: TemplateCategory[];
  density: TemplateDensity;
  style: ResumePageStyle;
  design: TemplateDesign;
  source?: { author: string; url: string; license: string };
}
const base: TemplateDesign = { header: 'center', heading: 'rule', nameScale: 1.8, headingScale: 1.12, accent: '#1d1d1f' };
const letter = { width: 612, height: 792 };
const compact = { margin: 32, bodySize: 10, leading: 1.2 };
const serif = { family: 'serif' } as const;
const lowContent = { ...serif, bodySize: 11.5, margin: 26.25, leading: 1.3, sectionSpacing: .65 };
const mediumContent = { ...serif, bodySize: 11, margin: 26.25, leading: 1.2, sectionSpacing: .4 };
const college = { ...compact, family: 'sans-serif' } as const;
function entry(id: string, name: string, description: string, categories: TemplateCategory[], density: TemplateDensity,
  style: Partial<ResumePageStyle>, design: Partial<TemplateDesign>, source?: ResumeTemplate['source']): ResumeTemplate {
  return { id, name, description, categories, density, style: { ...DEFAULT_RESUME_PAGE, leading: 1.34, ...style, templateId: id }, design: { ...base, ...design }, source };
}
const modern = { author: 'Xavier Danaux and moderncv contributors', url: 'https://github.com/xdanaux/moderncv', license: 'LPPL 1.3c' };
export const resumeTemplates: ResumeTemplate[] = [
  entry('jakes', "Jake's Resume", 'Classic software engineering format', ['Technical', 'ATS-friendly'], 'High content', { ...letter, ...compact, ...serif }, { nameScale: 2.35, uppercase: true }, { author: 'Jake Gutierrez', url: 'https://github.com/jakegut/resume', license: 'MIT' }),
  entry('sourabh', "Sourabh Bajaj's Resume", 'Traditional technical format', ['Technical', 'ATS-friendly'], 'Medium content', { ...letter, ...serif, margin: 40, leading: 1.25 }, { nameScale: 2, header: 'left', uppercase: true }, { author: 'Sourabh Bajaj', url: 'https://github.com/sb2nov/resume', license: 'MIT (layout)' }),
  entry('awesome', 'Awesome CV', 'Contemporary accent headings', ['Professional', 'Technical'], 'Medium content', { margin: 40, leading: 1.3 }, { header: 'left', heading: 'accent-rule', accent: '#a62339', nameScale: 2.6 }, { author: 'Claud D. Park', url: 'https://github.com/posquit0/Awesome-CV', license: 'LPPL 1.3c (original class)' }),
  entry('deedy', 'Deedy Resume', 'Two-column developer resume', ['Technical'], 'High content', { ...letter, ...compact }, { columns: 2, heading: 'plain', accent: '#4b5563', nameScale: 2.8, uppercase: true }, { author: 'Debarghya Das', url: 'https://github.com/deedy/Deedy-Resume', license: 'Apache 2.0' }),
  entry('modern-classic', 'ModernCV Classic', 'Professional accent and clean headings', ['Professional'], 'Medium content', { margin: 52 }, { header: 'left', heading: 'accent-rule', accent: '#275a85', nameScale: 2.5 }, modern),
  entry('modern-banking', 'ModernCV Banking', 'Formal centred finance format', ['Professional', 'ATS-friendly'], 'Medium content', { ...serif, margin: 48 }, { heading: 'accent-rule', accent: '#364959', nameScale: 2.4 }, modern),
  entry('modern-casual', 'ModernCV Casual', 'Open layout with coloured titles', ['Professional'], 'Low content', { margin: 56, leading: 1.5 }, { header: 'right', heading: 'plain', accent: '#316d50', nameScale: 2.7 }, modern),
  entry('modern-oldstyle', 'ModernCV Oldstyle', 'Traditional serif typography', ['Professional'], 'Medium content', { ...serif, margin: 54 }, { header: 'left', heading: 'plain', accent: '#594438', nameScale: 2.2 }, modern),
  entry('kgp-style', 'Kharagpur placement style', 'Academic table and shaded section headings · Almanet adaptation', ['College'], 'High content', college, { heading: 'band', educationTable: true, uppercase: true, nameScale: 1.9 }),
  entry('iitm-compact', 'IIT Madras Compact', 'Compact campus placement layout', ['College'], 'High content', { ...college, margin: 26.25, bodySize: 10.5 }, { header: 'left', educationTable: true, nameScale: 2.35 }, { author: 'Akshay Rangasai D', url: 'https://github.com/akshayrangasai/IITMLatextResume', license: 'MIT (repository)' }),
  entry('iitm-research', 'IIT Madras Research', 'Research and postgraduate CV', ['College', 'Professional'], 'Medium content', { margin: 50, leading: 1.45 }, { header: 'left', heading: 'accent-rule', accent: '#315c78', nameScale: 2.3 }, { author: 'Rajib Das Bhagat, based on Xavier Danaux', url: 'https://www.overleaf.com/latex/templates/iit-madras-resume-template-2-page/mvnnrbhhkmhs', license: 'LPPL 1.3c' }),
  entry('bombay-style', 'Bombay placement style', 'Academic table and bold headings · Almanet adaptation', ['College'], 'High content', { ...college, margin: 36 }, { educationTable: true, heading: 'band', header: 'left', uppercase: true }),
  entry('mnit', 'NIT Jaipur', 'Engineering placement format', ['College'], 'High content', { ...compact, ...serif }, { header: 'left', heading: 'band', uppercase: true }, { author: 'Shubham Soni', url: 'https://www.overleaf.com/latex/templates/mnit-jaipur-resume-template/tvpksfpqhtvj', license: 'CC BY 4.0 (gallery)' }),
  entry('college-professional', 'College professional', 'University placement layout · Almanet original', ['College'], 'Medium content', { ...serif, margin: 38 }, { header: 'left', heading: 'accent-rule', accent: '#243b62', educationTable: true }),
  entry('classic', 'Classic', 'Centred traditional format', ['ATS-friendly', 'Professional'], 'Medium content', serif, {}),
  entry('minimal', 'Minimal', 'Clean and spacious', ['ATS-friendly', 'Professional'], 'Low content', { margin: 56, leading: 1.5 }, {}),
  entry('studio', 'Studio', 'Blue headings and left alignment', ['Professional', 'ATS-friendly'], 'Medium content', { template: 'studio' }, { header: 'left', heading: 'plain', accent: '#155b87' }),
  entry('low', 'Low Content', 'Spacious serif résumé with blue headings, academic details and grouped skills', ['ATS-friendly'], 'Low content', lowContent, { uppercase: true, heading: 'accent-rule', accent: '#3375bf', nameScale: 2.13, headingScale: 1.145 }),
  entry('medium', 'Medium Content', 'Balanced serif résumé with a small-caps name, black rules and grouped skills', ['ATS-friendly'], 'Medium content', mediumContent, { uppercase: true, heading: 'accent-rule', accent: '#000000', nameScale: 2.14, headingScale: 1.13 }),
  entry('bulky', 'Bulky Content', 'Compact technical résumé with a bordered education table and grouped skills', ['ATS-friendly', 'Technical'], 'High content', { ...compact, ...serif, margin: 26.25 }, { uppercase: true, heading: 'accent-rule', accent: '#3333b3', educationTable: true, nameScale: 2.16, headingScale: 1.168 }),
];

// Older drafts stored the generic preset in full. Resolve that exact spacing
// preset for display and export without rewriting saved drafts or custom sizes.
export function pageSettings(style: ResumePageStyle): ResumePageStyle {
  if (style.templateId === 'low' && style.bodySize === 12 && style.margin === 60 &&
      style.leading === 1.6 && style.sectionSpacing === undefined) {
    return { ...style, ...lowContent, family: style.family };
  }
  if (style.templateId === 'medium' && style.bodySize === 10.5 && style.margin === 44 &&
      style.leading === 1.3 && style.sectionSpacing === undefined) {
    return { ...style, ...mediumContent, family: style.family };
  }
  return style;
}
export function templateDesign(style?: ResumePageStyle): TemplateDesign {
  return resumeTemplates.find(item => item.id === style?.templateId)?.design ??
    (style?.template === 'studio' ? { ...base, header: 'left', heading: 'plain', accent: '#155b87' } : base);
}
export function applyResumeTemplate(data: StructuredResume, template: ResumeTemplate): StructuredResume {
  const hasContent = Boolean(data.summary.trim() || data.education.length || data.experience.length || data.projects.length || data.skills.length || data.skillGroups?.length || data.certifications.length || data.customSections?.length);
  return { ...data, ...(hasContent && !data.sectionOrder ? { sectionOrder: sectionOrder(data) } : {}), pageStyle: { ...template.style } };
}
