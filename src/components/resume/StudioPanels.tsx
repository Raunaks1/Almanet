import { useEffect, useState } from 'react';
import type { EditorJob, ResumeSectionKind, StructuredResume } from '../../types/resume';
import { toggle, validLink } from '../../lib/resume/editorModel';
import { jobResult, readiness } from '../../lib/resume/editorAnalysis';
import { TemplatePanel } from './TemplatePanel';
import s from './ResumeEditorLayout.module.css';

interface Props {
  data: StructuredResume;
  change: (next: StructuredResume) => void;
}
type Jump = (section: ResumeSectionKind, field?: string) => void;

export function Customise({ data, change }: Props & { pages: number }) {
  return <TemplatePanel data={data} change={change} />;
}

export function ReadinessPanel({ data, change, report, jump }: Props & { report: ReturnType<typeof readiness>; jump: Jump }) {
  const [view, setView] = useState('Pending');
  if (!report) return <section><h2>ATS readiness</h2><p>Add visible resume text to start checking.</p><button onClick={() => jump('summary')}>Edit contact details</button></section>;
  const { stage, pending, rows, label, score } = report;
  const groups = { Pending: pending, Completed: rows.filter(row => !row.issue), Ignored: rows.filter(row => row.ignored) };
  const current = groups[view as keyof typeof groups];
  return <div className={s.stack}>
    <section><h2>{score}% · {label}</h2><progress value={score} max={100} />
      <p>{report.wordCount} words · Almanet checks structure and wording. Ignored checks still affect readiness.</p>
      <div className={s.row}>{Object.entries(groups).map(([key, values]) =>
        <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>{key} {values.length}</button>)}</div>
      {view === 'Pending' && stage !== undefined && <p>Step {stage + 1} of 3 · {['Contact and skills','Background','Writing'][stage]}. Resolve or ignore this group to see the next.</p>}
      {!current.length && <p>No {view.toLowerCase()} checks.</p>}
    </section>
    {current.filter(row => view !== 'Pending' || row.stage === stage).map(({ key, issue, section, field, label, ignored }) =>
      <section key={key}><strong>{issue?.title ?? label}</strong>
        {issue && <><p>{issue.description} {issue.reason}</p><div className={s.row}>
          {!ignored && <button onClick={() => jump(section, field)}>Fix</button>}
          <button onClick={() => change({ ...data, ignoredChecks: toggle(data.ignoredChecks, issue.id) })}>{ignored ? 'Restore' : 'Ignore'}</button>
        </div></>}
      </section>)}
  </div>;
}

const blank: EditorJob = { id: '', company: '', title: '', description: '' };

export function JobPanel({ data, change, selected, board, result, jump }: Props & {
  selected?: EditorJob; board?: EditorJob; result?: ReturnType<typeof jobResult>; jump: Jump;
}) {
  const [job, setJob] = useState(blank);
  const [status, setStatus] = useState('');
  const history = data.analyses ?? [];
  const busy = status === 'Analysing requirements…';
  function analyse() {
    if (!job.title.trim() || !job.company.trim() || !job.description.trim()) {
      setStatus('Enter a company, job title and description.'); return;
    }
    if (job.url && !validLink(job.url)) { setStatus('Enter a full posting URL or leave it blank.'); return; }
    setStatus('Analysing requirements…');
  }
  // Defer analysis until the browser can paint the progress state. Cancel on edits or navigation.
  useEffect(() => {
    if (!busy) return;
    const handle = requestAnimationFrame(() => {
      try {
        const score = jobResult(data, job).score;
        if (score === null) {
          setStatus('Add visible resume text and at least one recognised skill or manual keyword, then retry.');
          return;
        }
        const entry = { ...job, id: crypto.randomUUID(), savedScore: score, analysedAt: new Date().toISOString() };
        change({ ...data, analyses: [entry, ...(data.analyses ?? [])], selectedAnalysis: entry.id });
        setStatus('Added to history. Save changes to keep it on this device.');
        setJob(blank);
      } catch { setStatus('Analysis failed. Check your inputs and retry.'); }
    });
    return () => cancelAnimationFrame(handle);
  }, [busy, job, data, change]);
  const select = (id: string) => { setStatus(''); change({ ...data, selectedAnalysis: id }); };
  return <div className={s.stack}>
    {(board || history.length > 0) && <section>
      <h2>Job history</h2>
      {board && <button aria-pressed={board.id === selected?.id} onClick={() => select(board.id)}>Job board · {board.title}</button>}
      {history.filter(item => item.id !== board?.id).map(item => <button key={item.id} aria-pressed={item.id === selected?.id} onClick={() => select(item.id)}>
        {item.title} · {item.company} · {item.savedScore}% at analysis
      </button>)}
    </section>}
    <section><h2>Analyse a job</h2>
      {(['company', 'title', 'url', 'description', 'required', 'optional'] as const).map((key, i) => {
        const props = { value: job[key] ?? '', disabled: busy, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
          setJob({ ...job, [key]: e.target.value }); setStatus('');
        } };
        return <label key={key}>{['Company', 'Job title', 'Posting URL (optional)', 'Job description', 'Extra required keywords (comma separated)', 'Extra optional keywords (comma separated)'][i]}
          {key === 'description' ? <textarea rows={5} {...props} /> : <input {...props} />}</label>;
      })}
      <button disabled={busy} onClick={analyse}>{status && !busy && job.title ? 'Retry analysis' : 'Analyse job'}</button>
      <small role="status">{status}</small>
    </section>
    {result && selected && <section>
      <h2>{selected.title} · {selected.company}</h2>
      <details><summary>Job description</summary><p>{selected.description}</p>{selected.url && <p>{selected.url}</p>}</details>
      <strong>{result.score === null ? 'Insufficient text or recognised skills' : result.score + '% job match'}</strong>
      <p>Live keyword evidence only. Required terms count for 70% and optional terms for 30%. A single group counts for 100%. Readiness and role checks are separate.</p>
      <p>Terms come from recognised skills and your additions. Label optional requirements on their own line. Missing means no visible term or known alias matched.</p>
      {[result.mustHave, result.goodToHave].map((items, i) => <div key={i}>
        <h3>{i ? 'Optional' : 'Required'}</h3>
        {!items.length && <p>No terms detected.</p>}
        {items.map(item => <p key={item.canonical}><strong>{item.canonical}</strong> · {item.score}% · {item.foundIn.join(', ') || 'Missing'}</p>)}
      </div>)}
      <h3>Role alignment</h3><p>Checks use exact titles and degree wording. Verify other requirements yourself. Your confirmations never change the score.</p>
      {result.criteria.map(({ label, found }) => found ? <p key={label}>{label} · Detected</p> :
        <label key={label}><input type="checkbox" checked={!!selected.confirmed?.includes(label)} onChange={() => {
          const updated = { ...selected, confirmed: toggle(selected.confirmed, label) };
          change({ ...data, analyses: history.some(item => item.id === updated.id)
            ? history.map(item => item.id === updated.id ? updated : item) : [...history, updated] });
        }} /> I confirm · {label} (self-reported)</label>)}
      <button onClick={() => jump('summary', 'Professional summary')}>Review summary with AI</button>
      <button onClick={() => jump('projects', 'Bullets')}>Tailor a project</button>
    </section>}
  </div>;
}
