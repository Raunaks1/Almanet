import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../lib/useAuth';
import { createdResumeKey } from '../lib/resume/createdResumes';
import { readResumeDraft, writeResumeDraft } from '../lib/resume/editorDraft';
import { validLink } from '../lib/resume/editorModel';
import { exportResumePdf } from '../lib/resume/pdfExport';
import { emptyStructuredResume } from '../types/resume';
import type { StructuredResume } from '../types/resume';
import { ResumeEditorLayout } from '../components/resume/ResumeEditorLayout';
import { useMediaQuery } from '../components/ui/useMediaQuery';
import { useToast } from '../components/ui';
import styles from './ResumeEditor.module.css';

function CreatedResumeSession({ userId, id }: { userId: string; id: string }) {
  const navigate = useNavigate();
  const { show } = useToast();
  const isMobile = useMediaQuery('(max-width: 1199px)');
  const key = createdResumeKey(userId, id);
  const [saved] = useState(() => readResumeDraft(localStorage, key));
  const [baseline, setBaseline] = useState<StructuredResume>(() => saved ?? { ...emptyStructuredResume(), documentTitle: 'Untitled resume' });
  const [data, setData] = useState(baseline);
  const [saveState, setSaveState] = useState(saved ? 'Saved on this device' : 'New resume');
  const [revision, setRevision] = useState(0);
  const stored = useRef<string | null>(null);
  const dirty = data !== baseline;
  useEffect(() => {
    try { stored.current = localStorage.getItem(key); } catch { /* Save reports unavailable storage. */ }
  }, [key]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function save() {
    if (data.personalInfo.links.some((url, i) => url.trim() && data.personalInfo.linkDetails?.[i] && !validLink(url, data.personalInfo.linkDetails[i].type))) {
      setSaveState('Check contact links');
      show({ title: 'Check contact links', variant: 'warning' });
      return;
    }
    try {
      if (localStorage.getItem(key) !== stored.current) {
        setSaveState('Save failed');
        show({ title: 'Another window saved this resume', description: 'Export your edits before reloading.', variant: 'warning' });
        return;
      }
      writeResumeDraft(localStorage, key, data);
      stored.current = localStorage.getItem(key);
      setBaseline(data);
      setSaveState('Saved on this device');
    } catch {
      setSaveState('Save failed');
      show({ title: 'Unable to save this resume', description: 'Keep the editor open or export a PDF.', variant: 'danger' });
    }
  }
  return <div className={styles.page}>
    <ResumeEditorLayout key={revision} data={data} onChange={next => { setData(next); setSaveState('Unsaved changes'); }}
      initialTool={!saved && revision === 0 ? 'template' : 'content'} createdResume
      jobContext={null} jobId="" initialIssue={null} resumeName="Untitled resume" filePath="" mimeType={null}
      isMobile={isMobile} reading={false} hasChanges={dirty} saveState={saveState} parseWarnings={[]}
      onSave={save} onBack={() => { if (!dirty || confirm('Leave and discard unsaved changes?')) navigate('/jobs'); }}
      onCancel={() => { setData(baseline); setRevision(value => value + 1); setSaveState(stored.current ? 'Saved on this device' : 'New resume'); }}
      onExportPdf={() => exportResumePdf(data)} onReRead={() => {}} previewMode="optimised" setPreviewMode={() => {}} />
  </div>;
}

export default function CreateResume() {
  const { draftId } = useParams();
  const { user, loading } = useAuth();
  if (loading || !user || !draftId) return <div className={styles.loading}>Loading resume…</div>;
  return <CreatedResumeSession key={`${user.id}_${draftId}`} userId={user.id} id={draftId} />;
}
