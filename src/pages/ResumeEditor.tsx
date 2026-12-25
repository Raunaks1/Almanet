import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useResumes } from '../lib/resume/useResumes';
import { validLink } from '../lib/resume/editorModel';
import { parseRawTextToStructured } from '../lib/resume/parseResume';
import { exportResumePdf } from '../lib/resume/pdfExport';
import { fetchResumeFile } from '../lib/resume/fetchResumeFile';
import { createResumeReadGuard, readResumeDraft, resumeDraftKey, writeResumeDraft } from '../lib/resume/editorDraft';
import { updateResumeContent } from '../lib/resumes';
import type { Resume } from '../lib/resumes';
import { extractResumeDocument, RESUME_EXTRACTOR_VERSION } from '../lib/extractResumeText';
import { clearPendingAiRewrite, readEditorJobContext, readPendingAiRewrite, splitTextToBullets } from '../lib/ai';
import type { PendingAiRewrite } from '../lib/ai';
import type { StructuredResume } from '../types/resume';
import { ResumeEditorLayout } from '../components/resume/ResumeEditorLayout';
import { useMediaQuery } from '../components/ui/useMediaQuery';
import { useToast } from '../components/ui';
import styles from './ResumeEditor.module.css';

function readHandoff(resumeId: string, type: 'source' | 'issue') {
  try { return localStorage.getItem(`almanet_editor_${type}_${resumeId}`); }
  catch { return null; }
}

/** Apply only to the block the user picked, even if re-extraction changed entry order. */
function applyRewrite(data: StructuredResume, reference: StructuredResume, pending: PendingAiRewrite | null): StructuredResume {
  if (!pending?.source) return data;
  if (pending.target.kind === 'summary') {
    return !data.hiddenSections?.includes('summary') && pending.source === data.summary.trim() && data.summary === reference.summary ? { ...data, summary: pending.text.replace(/\s+/g, ' ').trim() } : data;
  }
  const field = pending.target.kind === 'experience' ? 'experience' : 'projects';
  const before = reference[field][pending.target.index];
  if (!before || before.hidden || data.hiddenSections?.includes(field) || before.bullets.join('\n') !== pending.source) return data;
  const matching = data[field].filter((entry) => entry.title === before.title &&
    entry.bullets.join('\n') === before.bullets.join('\n'));
  if (matching.length !== 1) return data;
  const patch = <T extends { id: string; bullets: string[] }>(entries: T[]) =>
    entries.map((entry) => entry.id === matching[0].id ? { ...entry, bullets: splitTextToBullets(pending.text) } : entry);
  return field === 'experience' ? { ...data, experience: patch(data.experience) } : { ...data, projects: patch(data.projects) };
}

export function ResumeEditorSession({ resume, jobId }: { resume: Resume; jobId: string }) {
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max-width: 1199px)');
  const { show: showToast } = useToast();
  const draftKey = resumeDraftKey(resume.user_id, jobId, resume.id);
  const [initial] = useState(() => {
    const saved = readResumeDraft(localStorage, draftKey);
    const pending = readPendingAiRewrite(resume.id);
    const staged = readHandoff(resume.id, 'source');
    const storedText = resume.extracted_text ?? '';
    const fromLegacyDraft = staged !== null && staged !== storedText;
    const parsed = saved ?? parseRawTextToStructured(staged ?? storedText);
    if (!saved && resume.parsed?.extractor === RESUME_EXTRACTOR_VERSION) {
      parsed.pageStyle = resume.parsed.pageStyle;
    }
    const refresh = !saved && !fromLegacyDraft && resume.parsed?.extractor !== RESUME_EXTRACTOR_VERSION;
    return {
      parsed, refresh, saved: Boolean(saved || fromLegacyDraft),
      pending: pending?.jobId === jobId ? pending : null,
    };
  });
  const [data, setData] = useState(() => initial.refresh
    ? initial.parsed : applyRewrite(initial.parsed, initial.parsed, initial.pending));
  const [baseline, setBaseline] = useState(initial.parsed);
  const [reading, setReading] = useState(initial.refresh);
  const [readError, setReadError] = useState('');
  const [activeIssueId] = useState(() => readHandoff(resume.id, 'issue'));
  const [jobContext] = useState(() => {
    const context = readEditorJobContext(resume.id);
    return context?.jobId && context.jobId !== jobId ? null : context;
  });
  const [previewMode, setPreviewMode] = useState<'original' | 'optimised'>('optimised');
  const guard = useRef(createResumeReadGuard()).current;
  const rewrite = useRef(initial.refresh ? initial.pending : null);
  const draftExists = useRef(initial.saved);
  const [saveState, setSaveState] = useState(initial.saved ? 'Saved on this device' : 'Original loaded');
  const storedRevision = useRef<string | null>(null);
  const [revision, setRevision] = useState(0);
  const dirty = data !== baseline;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    try {
      storedRevision.current = localStorage.getItem(draftKey);
      localStorage.removeItem(`almanet_editor_source_${resume.id}`);
      localStorage.removeItem(`almanet_editor_issue_${resume.id}`);
    } catch {
      // Storage can be unavailable in restricted browser sessions.
    }
    if (initial.pending && !initial.refresh) clearPendingAiRewrite(resume.id);
  }, [resume.id, initial, draftKey]);

  const readSource = useCallback(async () => {
    const request = guard.start();
    setReading(true);
    setReadError('');
    try {
      const buffer = await fetchResumeFile(resume.file_path);
      if (!guard.isCurrent(request)) return;
      const file = new File([buffer], resume.file_name, { type: resume.mime_type ?? '' });
      const extracted = await extractResumeDocument(file);
      if (!guard.isCurrent(request)) return;
      if (!extracted.text.trim()) {
        setReadError('No selectable text was found in the uploaded file.');
        showToast({
          title: 'No selectable text found',
          description: 'Try a text-based PDF or Word document.',
          variant: 'danger',
        });
        return;
      }

      const parsed = { ...parseRawTextToStructured(extracted.text), pageStyle: extracted.pageStyle,
        extractor: RESUME_EXTRACTOR_VERSION };
      const pending = rewrite.current;
      const next = applyRewrite(parsed, initial.parsed, pending);
      setBaseline(parsed);
      setData(next);
      if (pending) {
        rewrite.current = null;
        clearPendingAiRewrite(resume.id);
        if (next === parsed) showToast({
          title: 'Rewrite needs review',
          description: 'The source entry changed after re-reading. Select the correct entry and request the rewrite again.',
          variant: 'warning',
        });
      }

      try {
        const count = await updateResumeContent(resume.user_id, resume.id, extracted.text, parsed);
        if (count !== 1) throw new Error('Extraction not saved');
      } catch {
        if (guard.isCurrent(request)) showToast({
          title: 'Resume re-read for this session',
          description: 'The saved extraction could not be updated.',
          variant: 'warning',
        });
      }
    } catch {
      if (guard.isCurrent(request)) {
        setReadError('The uploaded file could not be read.');
        showToast({ title: 'Unable to re-read this resume', variant: 'danger' });
      }
    } finally {
      if (guard.isCurrent(request)) setReading(false);
    }
  }, [resume.file_path, resume.file_name, resume.mime_type, resume.user_id, resume.id, guard, initial.parsed, showToast]);

  const readSourceRef = useRef(readSource);
  readSourceRef.current = readSource;
  useEffect(() => {
    if (initial.refresh) void readSourceRef.current();
    return () => guard.invalidate();
  }, [initial.refresh, guard]);

  const change = (next: StructuredResume) => {
    guard.invalidate();
    setReading(false);
    setData(next);
    setSaveState('Unsaved changes');
    setPreviewMode('optimised');
  };
  const back = () => {
    if (!dirty || confirm('Leave and discard unsaved changes?')) navigate(`/jobs/${jobId}/optimise`);
  };
  const cancel = () => {
    guard.invalidate();
    setData(baseline);
    setRevision(value => value + 1);
    setSaveState(draftExists.current ? 'Saved on this device' : 'Original loaded');
  };
  const save = () => {
    try {
      if (data.personalInfo.links.some((url, i) => url.trim() && data.personalInfo.linkDetails?.[i] && !validLink(url, data.personalInfo.linkDetails[i].type))) {
        setSaveState('Check contact links');
        showToast({ title: 'Check the link type and URL under Summary & Contact.', variant: 'warning' });
        return;
      }
      if (localStorage.getItem(draftKey) !== storedRevision.current) {
        setSaveState('Save failed');
        showToast({ title: 'Another window saved this draft', description: 'Export your edits before reloading the newer version.', variant: 'warning' });
        return;
      }
      writeResumeDraft(localStorage, draftKey, data);
      storedRevision.current = localStorage.getItem(draftKey);
      setBaseline(data);
      draftExists.current = true;
      setSaveState('Saved on this device');
    } catch {
      setSaveState('Save failed');
      showToast({ title: 'Unable to save this draft', description: 'Keep the editor open or export a copy.', variant: 'danger' });
      return;
    }
  };
  const reRead = () => {
    if (reading) return;
    if (dirty || draftExists.current) {
      showToast({ title: 'Your draft was kept', description: 'Re-reading would replace edits in this draft.', variant: 'warning' });
      return;
    }
    void readSource();
  };

  return (
    <div className={styles.page}>
      <ResumeEditorLayout
        key={revision}
        data={data}
        onChange={change}
        initialIssue={activeIssueId}
        jobContext={jobContext}
        jobId={jobId}
        isMobile={isMobile}
        onCancel={cancel}
        saveState={dirty && saveState !== 'Save failed' && saveState !== 'Check contact links' ? 'Unsaved changes' : saveState}
        resumeName={resume.file_name ?? 'Resume'}
        filePath={resume.file_path}
        mimeType={resume.mime_type}
        hasChanges={dirty}
        onBack={back}
        onSave={save}
        onExportPdf={() => exportResumePdf(data)}
        parseWarnings={readError ? [...data.warnings, readError] : data.warnings}
        onReRead={reRead}
        reading={reading}
        previewMode={previewMode}
        setPreviewMode={setPreviewMode}
      />
    </div>
  );
}

export const ResumeEditor: React.FC = () => {
  const { jobId } = useParams();
  const [params] = useSearchParams();
  const { resumes, loading, error } = useResumes();
  const resume = resumes.find((entry) => entry.id === params.get('resumeId'));
  if (!resume || !jobId) {
    return <div className={styles.page}><div className={styles.loading}>
      <p>{loading ? 'Loading editor…' : error || 'Resume not found.'}</p>
    </div></div>;
  }
  return <ResumeEditorSession key={resumeDraftKey(resume.user_id, jobId, resume.id)} resume={resume} jobId={jobId} />;
};

export default ResumeEditor;
