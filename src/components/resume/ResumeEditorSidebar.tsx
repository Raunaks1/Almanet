import { educationParts } from '../../lib/resume/richDescription';
import { RichDescriptionEditor as Description } from './RichDescriptionEditor';
import { DateOptions, Lines, LinkFields, RowActions, Technologies } from './EditorFields';
import { move, toggle as toggleValue } from '../../lib/resume/editorModel';
import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  ChevronDown,
  FolderGit2,
  GraduationCap,
  Info,
  Plus,
  Trash2,
  User,
  Wrench,
} from 'lucide-react';
import type { ATSIssue } from '../../lib/resume/atsLogic';
import { AIChatPanel } from './AIChatPanel';
import type {
  ResumeEducation,
  ResumeExperience,
  ResumeProject,
  StructuredResume,
} from '../../types/resume';
import { Select } from '../ui';
import { cx } from '../ui/internal';
import styles from './ResumeEditorSidebar.module.css';
export type EditorSectionId =
  | 'summary'
  | 'experience'
  | 'projects'
  | 'education'
  | 'skills'
  | 'certifications';
function EducationDescription({ entry, patch }: { entry: ResumeEducation; patch: (value: Partial<ResumeEducation>) => void }) {
  const { gradeIndex, grade, description } = educationParts(entry.details);
  function withGrade(value: string, gradeLine?: string) {
    const lines = value ? value.split('\n') : [];
    if (gradeLine) lines.splice(Math.max(0, gradeIndex), 0, gradeLine);
    return lines.join('\n');
  }
  return <>
    <Field label="Grade"><input className={styles.input} value={grade?.replace(/^[^:：]+[:：]\s*/, '') ?? ''}
      onChange={e => patch({ details: withGrade(description, e.target.value ? (grade?.split(/[:：]/)[0] ?? 'Grade') + ': ' + e.target.value : '') })} /></Field>
    <Description label="Description" rich={entry.richDescription} value={description}
      change={(value, richDescription) => patch({ details: withGrade(value, grade), richDescription })} />
  </>;
}

interface ResumeEditorSidebarProps {
  data: StructuredResume;
  onChange: (next: StructuredResume) => void;
  issues: ATSIssue[];
  missingKeywords: string[];
  /** Job context can come from the board or a manual analysis. */
  jobDescription?: string;
  focus?: { section: EditorSectionId; field?: string };
  className?: string;
  /** Parse confidence from the structured parser. */
  parseConfidence?: 'high' | 'medium' | 'low';
  /** Parser warnings to display. */
  parseWarnings?: string[];
  /** Unclassified lines the parser couldn't place. */
  unclassified?: string[];
  /** Re-run extraction and parsing from the stored file. */
  onReRead?: () => void;
}
const SECTIONS: Array<{
  id: EditorSectionId;
  label: string;
  icon: React.ElementType;
  hint: string;
}> = [
  { id: 'summary', label: 'Summary & Contact', icon: User, hint: 'Name, headline, links' },
  { id: 'experience', label: 'Experience', icon: Briefcase, hint: 'Roles, companies, dates, bullets' },
  { id: 'projects', label: 'Projects', icon: FolderGit2, hint: 'Personal & academic work' },
  { id: 'education', label: 'Education', icon: GraduationCap, hint: 'Degrees & institutions' },
  { id: 'skills', label: 'Skills', icon: Wrench, hint: 'Technologies & tools' },
  { id: 'certifications', label: 'Certifications', icon: Award, hint: 'Licenses & courses' },
];
/** Map an ATS issue to the section that can fix it. */
function sectionForIssue(issue: ATSIssue): EditorSectionId {
  const id = issue.id.toLowerCase();
  if (/summary|objective|profile/.test(id)) return 'summary';
  if (/education/.test(id)) return 'education';
  if (/skill/.test(id)) return 'skills';
  if (/email|phone|contact/.test(id)) return 'summary';
  if (/certification/.test(id)) return 'certifications';
  return 'experience';
}
/** ATS issues mapped to a given editor section. */
function issuesForSection(sectionId: EditorSectionId, issues: ATSIssue[]): ATSIssue[] {
  return issues.filter((issue) => sectionForIssue(issue) === sectionId);
}
/**
 * Inline ATS alert banner shown at the top of a section that has detectable
 * issues. Keeps the warning next to the fields the user needs to fix.
 */
function ATSBanner({ issues }: { issues: ATSIssue[] }) {
  if (issues.length === 0) return null;
  const issue = issues[0];
  const Icon = issue.severity === 'error' ? AlertTriangle : Info;
  return (
    <div className={styles.atsBanner}>
      <Icon size={13} strokeWidth={1.75} className={styles.atsBannerIcon} aria-hidden="true" />
      <div className={styles.atsBannerBody}>
        <span className={styles.atsBannerTitle}>
          {issue.severity === 'error' ? 'ATS issue' : 'ATS suggestion'}
        </span>
        <span className={styles.atsBannerText}>{issue.title}</span>
      </div>
    </div>
  );
}
let idSeq = 0;
function newId(prefix: string): string {
  idSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${idSeq}`;
}
export const ResumeEditorSidebar: React.FC<ResumeEditorSidebarProps> = ({
  data,
  onChange,
  issues,
  missingKeywords,
  jobDescription,
  focus,
  className,
  parseConfidence,
  parseWarnings,
  unclassified,
  onReRead,
}) => {
  const [open, setOpen] = useState<EditorSectionId | null>('summary');
  /** Whether the "Text we couldn't place" collapsible is open. */
  const [unclassifiedOpen, setUnclassifiedOpen] = useState(false);
  /** Map of unclassified index → chosen move-to section id. */
  const [unclassifiedTargets, setUnclassifiedTargets] = useState<Record<number, string>>({});
  const groups = data.skillGroups ?? [];
  const extras = data.customSections ?? [];
  /** Remove a line from the unclassified list (manual fix). */
  const removeUnclassified = (index: number) => {
    onChange({ ...data, unclassified: (unclassified ?? []).filter((_, i) => i !== index) });
  };
  useEffect(() => {
    if (!focus) return;
    setOpen(focus.section);
    const frame = requestAnimationFrame(() => {
      const head = document.getElementById('editor-section-' + focus.section);
      const panel = head?.nextElementSibling;
      const inputs = Array.from(panel?.querySelectorAll<HTMLElement>('input,textarea') ?? []);
      const target = inputs.find(input => focus.field && (input.getAttribute('aria-label') === focus.field ||
        input.closest('label')?.textContent?.includes(focus.field))) ?? inputs[0] ?? panel?.querySelector('button') ?? head;
      target?.focus();
      target?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus]);

  /** Move an unclassified line into a recognised section (user-driven fix). */
  const moveUnclassified = (index: number, target: string) => {
    const line = unclassified?.[index];
    if (!line) return;
    const remaining = (unclassified ?? []).filter((_, i) => i !== index);
    switch (target) {
      case 'summary':
        onChange({
          ...data,
          summary: data.summary ? `${data.summary} ${line}` : line,
          unclassified: remaining,
        });
        break;
      case 'skills':
        onChange({ ...data, skills: [...data.skills.filter(Boolean), line], unclassified: remaining });
        break;
      case 'certifications':
        onChange({
          ...data,
          certifications: [...data.certifications.filter(Boolean), line],
          unclassified: remaining,
        });
        break;
      case 'experience':
        onChange({
          ...data,
          experience: [
            ...data.experience,
            { id: newId('exp'), title: line, company: '', dates: '', bullets: [] },
          ],
          unclassified: remaining,
        });
        break;
      case 'projects':
        onChange({
          ...data,
          projects: [
            ...data.projects,
            { id: newId('proj'), title: line, tech: '', dates: '', bullets: [] },
          ],
          unclassified: remaining,
        });
        break;
      case 'education':
        onChange({
          ...data,
          education: [
            ...data.education,
            { id: newId('edu'), institution: line, degree: '', dates: '', details: '' },
          ],
          unclassified: remaining,
        });
        break;
      default:
        break;
    }
  };
  const toggle = (id: EditorSectionId) => setOpen((cur) => (cur === id ? null : id));
  const patchExperience = (id: string, patch: Partial<ResumeExperience>) =>
    onChange({
      ...data,
      experience: data.experience.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    });
  const patchProject = (id: string, patch: Partial<ResumeProject>) =>
    onChange({
      ...data,
      projects: data.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  const patchEducation = (id: string, patch: Partial<ResumeEducation>) =>
    onChange({
      ...data,
      education: data.education.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    });
  const renderBody = (id: EditorSectionId) => {
    switch (id) {
      case 'summary': {
        const sectionIssues = issuesForSection('summary', issues);
        return (
          <>
            <ATSBanner issues={sectionIssues} />
            <div className={styles.form}>
              <Field label="Full name">
                <input
                  className={styles.input}
                  value={data.personalInfo.name}
                  onChange={(e) =>
                    onChange({
                      ...data,
                      personalInfo: { ...data.personalInfo, name: e.target.value, firstName: undefined, lastName: undefined },
                    })
                  }
                  placeholder="e.g. Priya Sharma"
                />
              </Field>
              <Field label="Headline">
                <input className={styles.input} value={data.personalInfo.headline}
                  onChange={(e) => onChange({ ...data, personalInfo: { ...data.personalInfo, headline: e.target.value } })} />
              </Field>
              <Field label="Email">
                <input
                  className={styles.input}
                  value={data.personalInfo.email}
                  onChange={(e) =>
                    onChange({
                      ...data,
                      personalInfo: { ...data.personalInfo, email: e.target.value },
                    })
                  }
                  placeholder="priya@example.com"
                />
              </Field>
              <Field label="Phone">
                <input
                  className={styles.input}
                  value={data.personalInfo.phone}
                  onChange={(e) =>
                    onChange({
                      ...data,
                      personalInfo: { ...data.personalInfo, phone: e.target.value },
                    })
                  }
                  placeholder="+91 98765 43210"
                />
              </Field>
              <LinkFields info={data.personalInfo} change={personalInfo => onChange({ ...data, personalInfo })} />
                <Field label="Additional contact details">
                  <BulletInput values={data.personalInfo.extra ?? []}
                    onChange={(extra) => onChange({ ...data, personalInfo: { ...data.personalInfo, extra } })} />
                </Field>
              <Description value={data.summary} rich={data.richSummary} change={(summary, richSummary) => onChange({ ...data, summary, richSummary })} />
                <AIChatPanel blocks={[data.summary]}
                    keywords={missingKeywords} description={jobDescription ?? ''}
                    onApply={(_index, value) => onChange({ ...data, summary: value })} />
            </div>
            </>
          );
        }
      case 'experience': {
        const sectionIssues = issuesForSection('experience', issues);
        return (
          <>
            <ATSBanner issues={sectionIssues} />
            <div className={styles.form}>
              {data.experience.length === 0 && (
                <p className={styles.emptyNote}>No experience entries yet.</p>
              )}
              {data.experience.map((e, idx) => (
                <div key={e.id} className={styles.card}>
                  <div className={styles.cardHead}>
                    <strong>Entry {idx + 1}</strong>
                    <RowActions name={'experience ' + (idx + 1)} index={idx} count={data.experience.length} hidden={!!e.hidden}
                      reorder={to => onChange({ ...data, experience: move(data.experience, idx, to) })}
                      hide={() => patchExperience(e.id, { hidden: !e.hidden })}
                      remove={() => onChange({ ...data, experience: data.experience.filter(item => item.id !== e.id) })} />
                  </div>
                  <div className={styles.gridRow}>
                    <Field label="Job title">
                      <input
                        className={styles.input}
                        value={e.title}
                        onChange={(ev) => patchExperience(e.id, { title: ev.target.value })}
                        placeholder="Software Engineer"
                      />
                    </Field>
                    <Field label="Company">
                      <input
                        className={styles.input}
                        value={e.company}
                        onChange={(ev) => patchExperience(e.id, { company: ev.target.value })}
                        placeholder="Acme Corp"
                      />
                    </Field>
                  </div>
                  <Field label="Dates">
                    <input
                      className={styles.input}
                      value={e.dates}
                      onChange={(ev) => patchExperience(e.id, { dates: ev.target.value })}
                      placeholder="Jan 2024 — Present"
                    />
                  </Field>
                  <DateOptions entry={e} patch={options => patchExperience(e.id, options)} />
                  <Field label="Location">
                    <input className={styles.input} value={e.location ?? ''}
                      onChange={(ev) => patchExperience(e.id, { location: ev.target.value })} />
                  </Field>
                  <Technologies value={e.tech ?? ''} change={tech => patchExperience(e.id, { tech })} />
                  {Boolean(e.notes?.length) && (
                    <Field label="Additional details">
                      <BulletInput values={e.notes ?? []} onChange={(notes) => patchExperience(e.id, { notes })} />
                    </Field>
                  )}
                  <Description bullets rich={e.richDescription} value={e.bullets.join('\n')} change={(text, richDescription) => patchExperience(e.id, { richDescription, bullets: text.split('\n') })} />
                    <AIChatPanel blocks={e.bullets} bullets
                    keywords={missingKeywords} description={jobDescription ?? ''}
                    onApply={(index, value) => patchExperience(e.id, { bullets: e.bullets.map((line, i) => i === index ? value : line) })} />
                </div>
              ))}
              <button
                type="button"
                className={styles.addBtn}
                onClick={() =>
                  onChange({
                    ...data,
                    experience: [
                      ...data.experience,
                      { id: newId('exp'), title: '', company: '', dates: '', bullets: [] },
                    ],
                  })
                }
              >
                <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                Add experience
              </button>
            </div>
            </>
          );
        }
      case 'projects': {
        const sectionIssues = issuesForSection('projects', issues);
        return (
          <>
            <ATSBanner issues={sectionIssues} />
            <div className={styles.form}>
              {data.projects.length === 0 && (
                <p className={styles.emptyNote}>No projects yet.</p>
              )}
              {data.projects.map((p, idx) => (
                <div key={p.id} className={styles.card}>
                  <div className={styles.cardHead}>
                    <strong>Entry {idx + 1}</strong>
                    <RowActions name={'projects ' + (idx + 1)} index={idx} count={data.projects.length} hidden={!!p.hidden}
                      reorder={to => onChange({ ...data, projects: move(data.projects, idx, to) })}
                      hide={() => patchProject(p.id, { hidden: !p.hidden })}
                      remove={() => onChange({ ...data, projects: data.projects.filter(item => item.id !== p.id) })} />
                  </div>
                  <Field label="Project title">
                    <input
                      className={styles.input}
                      value={p.title}
                      onChange={(ev) => patchProject(p.id, { title: ev.target.value })}
                      placeholder="E-Commerce Platform"
                    />
                  </Field>
                  <Technologies value={p.tech} change={tech => patchProject(p.id, { tech })} />
                  <Field label="Dates">
                    <input
                      className={styles.input}
                      value={p.dates}
                      onChange={(ev) => patchProject(p.id, { dates: ev.target.value })}
                      placeholder="Jan 2024 — Present"
                    />
                  </Field>
                  <DateOptions entry={p} patch={options => patchProject(p.id, options)} />
                    <Field label="Project links">
                      <BulletInput values={p.links ?? []} onChange={(links) => patchProject(p.id, { links })} />
                    </Field>
                  {Boolean(p.notes?.length) && (
                    <Field label="Additional details">
                      <BulletInput values={p.notes ?? []} onChange={(notes) => patchProject(p.id, { notes })} />
                    </Field>
                  )}
                  <Description bullets rich={p.richDescription} value={p.bullets.join('\n')} change={(text, richDescription) => patchProject(p.id, { richDescription, bullets: text.split('\n') })} />
                    <AIChatPanel blocks={p.bullets} bullets
                    keywords={missingKeywords} description={jobDescription ?? ''}
                    onApply={(index, value) => patchProject(p.id, { bullets: p.bullets.map((line, i) => i === index ? value : line) })} />
                </div>
              ))}
              <button
                type="button"
                className={styles.addBtn}
                onClick={() =>
                  onChange({
                    ...data,
                    projects: [
                      ...data.projects,
                      { id: newId('proj'), title: '', tech: '', dates: '', bullets: [] },
                    ],
                  })
                }
              >
                <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                Add project
              </button>
              <details>
                <summary>Fictional example project</summary>
                <p>Sample reading list · React · Built a filter for a fictional library catalogue.</p>
                <button className={styles.addBtn} onClick={() => onChange({ ...data, projects: [...data.projects, {
                  id: newId('proj'), title: 'Sample reading list (fictional)', tech: 'React', dates: '',
                  bullets: ['Built a filter for a fictional library catalogue.'],
                }] })}>Append fictional project</button>
              </details>
            </div>
            </>
          );
        }
      case 'education': {
        const sectionIssues = issuesForSection('education', issues);
        return (
          <>
            <ATSBanner issues={sectionIssues} />
            <div className={styles.form}>
              {data.education.length === 0 && (
                <p className={styles.emptyNote}>No education entries yet.</p>
              )}
              {data.education.map((e, idx) => (
                <div key={e.id} className={styles.card}>
                  <div className={styles.cardHead}>
                    <strong>Entry {idx + 1}</strong>
                    <RowActions name={'education ' + (idx + 1)} index={idx} count={data.education.length} hidden={!!e.hidden}
                      reorder={to => onChange({ ...data, education: move(data.education, idx, to) })}
                      hide={() => patchEducation(e.id, { hidden: !e.hidden })}
                      remove={() => onChange({ ...data, education: data.education.filter(item => item.id !== e.id) })} />
                  </div>
                  <Field label="Institution">
                    <input
                      className={styles.input}
                      value={e.institution}
                      onChange={(ev) => patchEducation(e.id, { institution: ev.target.value })}
                      placeholder="University of Mumbai"
                    />
                  </Field>
                  <Field label="Degree">
                    <input
                      className={styles.input}
                      value={e.degree}
                      onChange={(ev) => patchEducation(e.id, { degree: ev.target.value })}
                      placeholder="B.Tech, Computer Engineering"
                    />
                  </Field>
                  <Field label="Dates">
                    <input
                      className={styles.input}
                      value={e.dates}
                      onChange={(ev) => patchEducation(e.id, { dates: ev.target.value })}
                      placeholder="2020 — 2024"
                    />
                  </Field>
                  <DateOptions entry={e} patch={options => patchEducation(e.id, options)} />
                  <Field label="Location">
                    <input className={styles.input} value={e.location ?? ''}
                      onChange={(ev) => patchEducation(e.id, { location: ev.target.value })} />
                  </Field>
                  <EducationDescription entry={e} patch={value => patchEducation(e.id, value)} />
                </div>
              ))}
              <button
                type="button"
                className={styles.addBtn}
                onClick={() =>
                  onChange({
                    ...data,
                    education: [
                      ...data.education,
                      { id: newId('edu'), institution: '', degree: '', dates: '', details: '' },
                    ],
                  })
                }
              >
                <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                Add education
              </button>
            </div>
            </>
          );
        }
      case 'skills': {
        const sectionIssues = issuesForSection('skills', issues);
        return (
          <>
            <ATSBanner issues={sectionIssues} />
            <div className={styles.form}>
              <SkillList label="Skills" values={data.skills} change={skills => onChange({ ...data, skills })} />
              {groups.map((group, i) => {
                const patch = (props: Partial<typeof group>) => onChange({ ...data, skillGroups: groups.with(i, { ...group, ...props }) });
                return <div key={i} className={styles.card}>
                  <RowActions name={'group ' + (i + 1)} index={i} count={groups.length} hidden={!!group.hidden}
                    reorder={to => onChange({ ...data, skillGroups: move(groups, i, to) })}
                    hide={() => patch({ hidden: !group.hidden })}
                    remove={() => onChange({ ...data, skillGroups: groups.filter((_, n) => n !== i) })} />
                  <label>Group name<input value={group.label} onChange={e => patch({ label: e.target.value })} /></label>
                  <SkillList label="Group skills" values={group.values} change={values => patch({ values })} />
                </div>;
              })}
              <button className={styles.addBtn} onClick={() => onChange({ ...data, skillGroups: [...groups, { label: '', values: [] }] })}>Add skill group</button>
            </div>
            </>
          );
        }
      case 'certifications': {
        const sectionIssues = issuesForSection('certifications', issues);
        return (
          <>
            <ATSBanner issues={sectionIssues} />
            <div className={styles.form}>
              <Lines name="certification" items={data.certifications} hidden={data.hiddenCertifications}
                change={(certifications, hiddenCertifications) => onChange({ ...data, certifications, hiddenCertifications })} />
            </div>
            </>
          );
        }
      default:
        return null;
    }
  };
  return (
    <div className={cx(styles.root, className)}>
      {(parseConfidence === 'low' || !!parseWarnings?.length) && <div className={styles.card}>
        {parseWarnings?.map(message => <p key={message}>{message}</p>)}
        <button className={styles.addBtn} onClick={onReRead}>Re-read my resume</button>
      </div>}
      {/* ── Unclassified text ── */}
      {unclassified && unclassified.length > 0 && (
        <section className={styles.unclassifiedSection} aria-label="Unclassified text">
          <button
            type="button"
            className={styles.unclassifiedHead}
            onClick={() => setUnclassifiedOpen((o) => !o)}
            aria-expanded={unclassifiedOpen}
          >
            <h3 className={styles.unclassifiedTitle}>Text we couldn't place</h3>
            <ChevronDown
              size={16}
              strokeWidth={1.75}
              className={cx(styles.accChevron, unclassifiedOpen && styles.accChevronOpen)}
              aria-hidden="true"
            />
          </button>
          {unclassifiedOpen ? (
            <div className={styles.unclassifiedBody}>
              {unclassified.map((line, i) => (
                <div key={i} className={styles.unclassifiedItem}>
                  <span className={styles.unclassifiedText}>{line}</span>
                  <div className={styles.unclassifiedActions}>
                    <Select
                      value={unclassifiedTargets[i] ?? ''}
                      onChange={(e) => {
                        setUnclassifiedTargets({});
                        moveUnclassified(i, e.target.value);
                      }}
                      aria-label={`Move ${line} to…`}
                      className={styles.unclassifiedSelect}
                    >
                      <option value="" disabled>
                        Move to…
                      </option>
                      <option value="summary">Summary</option>
                      <option value="experience">Experience</option>
                      <option value="projects">Projects</option>
                      <option value="education">Education</option>
                      <option value="skills">Skills</option>
                      <option value="certifications">Certifications</option>
                    </Select>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => { if (confirm('Delete this line?')) removeUnclassified(i); }}
                      aria-label={`Delete "${line}"`}
                    >
                      <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      )}
      {/* ── Section accordion ── */}
      <div className={styles.accordion}>
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const isOpen = open === sec.id;
          return (
            <div key={sec.id} className={cx(styles.accItem, isOpen && styles.accItemOpen)}>
              <button
                type="button"
                id={`editor-section-${sec.id}`}
                className={styles.accHead}
                onClick={() => toggle(sec.id)}
                aria-expanded={isOpen}
              >
                <Icon size={15} strokeWidth={1.75} className={styles.accIcon} aria-hidden="true" />
                <span className={styles.accLabelWrap}>
                  <span className={styles.accLabel}>{sec.label}{data.hiddenSections?.includes(sec.id) ? ' · Hidden' : ''}</span>
                  <span className={styles.accHint}>{sec.hint}</span>
                </span>
                <ChevronDown
                  size={16}
                  strokeWidth={1.75}
                  className={cx(styles.accChevron, isOpen && styles.accChevronOpen)}
                  aria-hidden="true"
                />
              </button>
              <div hidden={!isOpen} className={styles.accBody}>
                {data.hiddenSections?.includes(sec.id) && <button className={styles.addBtn}
                  onClick={() => onChange({ ...data, hiddenSections: toggleValue(data.hiddenSections, sec.id) })}>Show section in resume</button>}
                {renderBody(sec.id)}
              </div>
            </div>
          );
        })}
        {extras.map((section, index) => {
          const patch = (values: Partial<typeof section>) => onChange({ ...data, customSections: extras.with(index, { ...section, ...values }) });
          return <details key={section.id ?? index} className={styles.card}>
            <summary>{section.title || 'Custom section'}{section.hidden && ' · Hidden'}</summary>
            <label>Section name<input value={section.title} onChange={e => patch({ title: e.target.value })} /></label>
            <Lines name="item" items={section.items} hidden={section.hiddenItems} change={(items, hiddenItems) => patch({ items, hiddenItems })} />
            <button className={styles.addBtn} onClick={() => {
              if (confirm('Delete this section and all its entries?')) onChange({ ...data,
                customSections: extras.filter((_, n) => n !== index),
                sectionOrder: data.sectionOrder?.filter(item => item.kind !== 'extra' || item.id !== section.id) });
            }}>Delete section</button>
          </details>;
        })}
        <button className={styles.addBtn} onClick={() => onChange({ ...data,
          customSections: [...extras, { id: newId('custom'), title: '', items: [] }] })}>Add custom section</button>
      </div>
    </div>
  );
};
/* ── Small building blocks ────────────────────────────────────────────── */
function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>
        {label}
        {hint ? <span className={styles.fieldHint}>{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}
function SkillList({ label, values, change }: { label: string; values: string[]; change: (items: string[]) => void }) {
  return <label>{label}
    <textarea rows={2} value={values.join(',')} placeholder="Separate skills with commas"
      onChange={event => change(event.target.value.split(','))}
      onBlur={() => change(values.map(value => value.trim()).filter(Boolean))} />
  </label>;
}

function BulletInput({
  values,
  onChange,
  placeholder,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}) {
  return (
    <textarea
      className={styles.bulletInput}
      value={values.join('\n')}
      onChange={(e) => onChange(e.target.value.split('\n'))}
      placeholder={placeholder}
      rows={4}
      spellCheck={false}
    />
  );
}
