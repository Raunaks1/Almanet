import type { StructuredResume } from '../../types/resume';
import type { RichDescription } from '../../lib/resume/richDescription';
import { educationParts } from '../../lib/resume/richDescription';
import { employment, workplaces } from './employmentTypes';
import { initialSkillGroups } from './skillCategories';
import { addRow, cardSections } from './workspaceModel';

export interface PaperField {
  key: string;
  index: number;
  field: string;
}

interface Binding {
  label: string;
  value: string;
  choices?: string[];
  rich?: RichDescription;
  bullets?: boolean;
  update: (value: string, rich?: RichDescription) => StructuredResume;
}

const values = (text: string) => text.split(/[,;\n]/).map(value => value.trim()).filter(Boolean);
function linkAt(links: string[] = [], index: number, value: string) {
  return index === links.length ? [...links, value] : links.with(index, value);
}

// Field IDs come from the template, never from imported text. Read and write the
// same structured values used by the side panel, including its legacy notes.
export function bindPaperField(data: StructuredResume, { key, index, field }: PaperField): Binding | undefined {
  const url = /^url(\d+)$/.exec(field);
  const linkIndex = Number(url?.[1]);
  if (key === 'contact') {
    const info = data.personalInfo;
    const patch = (change: Partial<typeof info>) => ({ ...data, personalInfo: { ...info, ...change } });
    if (field === 'firstName' || field === 'lastName') {
      return {
        label: field === 'firstName' ? 'First name' : 'Last name', value: info[field] ?? '',
        update(value) {
          const parts = { firstName: info.firstName ?? '', lastName: info.lastName ?? '', [field]: value };
          return patch({ ...parts, name: [parts.firstName.trim(), parts.lastName.trim()].filter(Boolean).join(' ') });
        },
      };
    }
    if (field === 'location') return {
      label: 'City, state, country', value: [info.city, info.state, info.country].join(', ').replace(/(, )+$/, ''),
      update(value) {
        const [city, state, ...countries] = value.split(',').map(s => s.trim());
        return patch({ city, state, country: countries.join(', ') });
      },
    };
    if (url) return {
      label: 'Contact link ' + (linkIndex + 1), value: info.links[linkIndex] ?? '',
      update(value) {
        const links = linkAt(info.links, linkIndex, value);
        return patch({ links, linkDetails: links.map((_, i) => info.linkDetails?.[i] ?? { type: 'Website', label: '' }) });
      },
    };
    const labels = { name: 'Full name', headline: 'Headline', email: 'Email', phone: 'Phone number' };
    if (field === 'name' || field === 'headline' || field === 'email' || field === 'phone') {
      return { label: labels[field], value: info[field], update: value => patch({ [field]: value }) };
    }
  }
  if (key === 'summary') return {
    label: 'Professional summary', value: data.summary, rich: data.richSummary,
    update: (summary, richSummary) => ({ ...data, summary, richSummary }),
  };
  if (key === 'skills') {
    if (index === -1) return { label: 'General skills', value: data.skills.join(', '), update: v => ({ ...data, skills: values(v) }) };
    const groups = data.skillGroups ?? initialSkillGroups();
    const group = groups[index];
    if (group) return {
      label: group.label || 'Skills', value: group.values.join(', '),
      update: v => ({ ...data, skillGroups: groups.with(index, { ...group, values: values(v) }) }),
    };
  }
  if (key !== 'education' && key !== 'projects' && key !== 'experience') return;
  const isNew = index === 0 && !data[key].length;
  const entry = data[key][index];
  if (!entry && !isNew) return;
  // A blank prompt creates a row only on the first keystroke.
  const section = key;
  function patch(changes: Partial<(typeof data)[typeof section][number]>) {
    const next = isNew ? addRow(data, cardSections(data).find(c => c.key === key)!) : data;
    const rows = next[section];
    return { ...next, [key]: rows.map((row, i) => i === index ? { ...row, ...changes } : row) };
  }
  if (field === 'dates') return {
    label: key === 'experience' ? 'Employment dates' : key === 'projects' ? 'Project dates' : 'Study dates',
    value: entry?.dates ?? '', update: dates => patch({ dates }),
  };
  if (key === 'education') {
    const school = data.education[index];
    const details = school?.details ?? '';
    const { grade, gradeIndex, description } = educationParts(details);
    if (field === 'degree' || field === 'institution' || field === 'location') return {
      label: { degree: 'Degree', institution: 'Institution name', location: 'Institution location' }[field], value: school?.[field] ?? '',
      update: value => patch({ [field]: value }),
    };
    if (field === 'grade') return {
      label: 'CGPA or marks', value: grade?.replace(/^[^:：]+[:：]\s*/, '') ?? '',
      update(value) {
        const lines = details ? details.split('\n') : [];
        const type = grade?.split(/[:：]/)[0] ?? 'CGPA';
        lines.splice(Math.max(0, gradeIndex), grade ? 1 : 0, ...(value ? [type + ': ' + value] : []));
        return patch({ details: lines.join('\n') });
      },
    };
    if (field === 'description') return {
      label: 'Education details', value: description, rich: school?.richDescription,
      update(value, richDescription) {
        const lines = value ? value.split('\n') : [];
        if (grade) lines.splice(gradeIndex, 0, grade);
        return patch({ details: lines.join('\n'), richDescription });
      },
    };
    return;
  }
  const item = data[key][index];
  if (field === 'description') return {
    label: key === 'projects' ? 'Project description' : 'Responsibilities', value: item?.bullets.join('\n') ?? '',
    rich: item?.richDescription, bullets: true,
    update: (value, richDescription) => patch({ bullets: value.split('\n'), richDescription }),
  };
  if (field === 'title' || field === 'tech') return {
    label: field === 'tech' ? 'Tech stack' : key === 'projects' ? 'Project name' : 'Job title',
    value: item?.[field] ?? '', update: value => patch({ [field]: value }),
  };
  if (field === 'company' || field === 'location') return {
    label: field === 'company' ? 'Organization name' : 'Location', value: data.experience[index]?.[field] ?? '',
    update: value => patch({ [field]: value }),
  };
  if (url) {
    const links = data.projects[index]?.links;
    return { label: 'Project link ' + (linkIndex + 1), value: links?.[linkIndex] ?? '', update: value => patch({ links: linkAt(links, linkIndex, value) }) };
  }
  if (field === 'role' || field === 'employment' || field === 'workplace') {
    const label = { employment: 'Employment type', workplace: 'Location type', role: 'Role' }[field];
    const notes = item?.notes ?? [];
    const i = notes.findIndex(n => n.startsWith(label + ':'));
    return {
      label, value: notes[i]?.slice(label.length + 1).trim() ?? '',
      choices: field === 'role' ? undefined : field === 'employment' ? employment : workplaces,
      update(value) {
        const updated = [...notes];
        updated.splice(i < 0 ? notes.length : i, i < 0 ? 0 : 1, ...(value ? [label + ': ' + value] : []));
        return patch({ notes: updated });
      },
    };
  }
}
