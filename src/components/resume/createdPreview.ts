import { usesGuidedLayout } from '../../lib/resume/originals';
import type { StructuredResume } from '../../types/resume';

const field = (value: string, hint: string) => value.trim() ? value : '[' + hint + ']';
const lines = (values: string[], hint: string) => values.some(value => value.trim()) ? values : ['[' + hint + ']'];

// Project hints onto the live draft only at the document boundary.
export function createdPreview(data: StructuredResume): StructuredResume {
  const { personalInfo, experience, projects, education } = data;
  // These templates typeset prompts separately from actual text.
  if (usesGuidedLayout(data.pageStyle?.templateId)) return data;
  const positions = experience.length ? experience : [{ id: 'preview-position', title: '', company: '', dates: '', bullets: [] }];
  const schools = education.length ? education : [{ id: 'preview-school', institution: '', degree: '', dates: '', details: '' }];
  const work = projects.length ? projects : [{ id: 'preview-project', title: '', tech: '', dates: '', bullets: [] }];
  return {
    ...data,
    personalInfo: {
      ...personalInfo,
      name: field(personalInfo.name, 'Your name'),
      headline: field(personalInfo.headline, 'Professional headline'),
      phone: field(personalInfo.phone, 'Phone'),
      email: field(personalInfo.email, 'Email'),
    },
    summary: field(data.summary, 'Introduce your background and the work you want to do.'),
    experience: positions.map(entry => ({
      ...entry, title: field(entry.title, 'Position title'), company: field(entry.company, 'Employer'),
      dates: field(entry.dates, 'Dates'),
      bullets: lines(entry.bullets, 'Describe a contribution or result.'),
    })),
    education: schools.map(entry => ({
      ...entry, institution: field(entry.institution, 'School or university'), degree: field(entry.degree, 'Qualification'),
      dates: field(entry.dates, 'Dates'),
    })),
    projects: work.map(entry => ({
      ...entry, title: field(entry.title, 'Project title'), dates: field(entry.dates, 'Dates'),
      bullets: lines(entry.bullets, 'Describe what you built.'),
    })),
    skills: data.skillGroups?.length ? data.skills : lines(data.skills, 'Your skills'),
    skillGroups: data.skillGroups?.map(group => ({ ...group, values: lines(group.values, 'Skills') })),
    certifications: data.certifications.length
      ? data.certifications.map(value => field(value, 'Credential and issuer'))
      : ['[Credential and issuer]'],
  };
}
