import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, FileText, PanelLeft, PencilLine, SlidersHorizontal, ListChecks, BriefcaseBusiness } from 'lucide-react';
import type { EditorJob, ResumeSectionKind, StructuredResume } from '../../types/resume';
import type { EditorJobContext } from '../../lib/ai';
import { jobResult, readiness } from '../../lib/resume/editorAnalysis';
import { layoutResume } from '../../lib/resume/pdfExport';
import { ResumeEditorSidebar } from './ResumeEditorSidebar';
import { ResumeWorkspace } from './ResumeWorkspace';
import { usesOriginalTemplate } from '../../lib/resume/originals';
import { CompiledResume } from './CompiledResume';
import { ResumePreview } from './ResumePreview';
import { ResumeOriginalPreview } from './ResumeOriginalPreview';
import { Customise, JobPanel, ReadinessPanel } from './StudioPanels';
import s from './ResumeEditorLayout.module.css';

export interface LayoutProps {
  initialTool?: 'content' | 'template';
  createdResume?: boolean;
  data: StructuredResume;
  onChange: (data: StructuredResume) => void;
  jobContext: EditorJobContext | null;
  jobId: string;
  initialIssue: string | null;
  resumeName: string;
  filePath: string;
  mimeType: string | null;
  isMobile: boolean;
  reading: boolean;
  hasChanges: boolean;
  saveState: string;
  parseWarnings: string[];
  onSave: () => void;
  onBack: () => void;
  onCancel: () => void;
  onExportPdf: () => void;
  onReRead: () => void;
  previewMode: 'original' | 'optimised';
  setPreviewMode: (mode: 'original' | 'optimised') => void;
}

const tabs = ['Edit content', 'Customise', 'ATS readiness', 'Optimise for a job'];
const icons = [PencilLine, SlidersHorizontal, ListChecks, BriefcaseBusiness];

export function ResumeEditorLayout(props: LayoutProps) {
  const [classic, setClassic] = useState(!!props.initialIssue);
  if (!classic) return <ResumeWorkspace {...props} openClassic={() => setClassic(true)} />;
  return <ClassicLayout {...props} openStudio={() => setClassic(false)} />;
}

function ClassicLayout(props: LayoutProps & { openStudio: () => void }) {
  const { data, onChange: change, jobContext, reading, isMobile, resumeName, previewMode, setPreviewMode } = props;
  const [preview, setPreview] = useState(false);
  const [width, setWidth] = useState(46);
  const [area, setArea] = useState(props.initialIssue ? 2 : 0);
  const [focus, setFocus] = useState<{ section: ResumeSectionKind; field?: string }>();
  const [error, setError] = useState('');
  const pane = useRef<HTMLDivElement>(null);
  const report = useMemo(() => reading ? null : readiness(data), [data, reading]);
  const layout = useMemo(() => layoutResume(data), [data]);
  const board: EditorJob | undefined = jobContext ? { id: 'board-' + props.jobId, title: jobContext.title || 'Selected job',
    company: jobContext.company ?? '', description: jobContext.description, required: jobContext.required, optional: jobContext.optional } : undefined;
  const selected = data.analyses?.find(job => job.id === (data.selectedAnalysis ?? board?.id)) ?? board;
  const result = useMemo(() => !reading && selected ? jobResult(data, selected) : undefined, [data, reading, selected]);
  const jump = (section: ResumeSectionKind, field?: string) => {
    setArea(0);
    setFocus({ section, field });
  };
  const full = preview && !isMobile;
  const count = layout.pages.length;
  return <div className={s.root}>
    <header className={s.bar}>
      <button aria-label="Back to optimisation" onClick={props.onBack}><ArrowLeft /></button>
      <button onClick={props.openStudio}>Studio</button>
      <input aria-label="Document title" className={s.title} value={data.documentTitle ?? resumeName} disabled={reading}
        onChange={e => change({ ...data, documentTitle: e.target.value })} />
      <button onClick={() => setPreview(value => !value)} aria-pressed={preview}>{preview ? <PanelLeft /> : <FileText />}{preview ? 'Edit' : 'Preview'}</button>
      <button disabled={!report} onClick={() => {
        try { props.onExportPdf(); setError(''); } catch { setError('Could not export PDF. Try another page layout.'); }
      }}><Download />PDF</button>
    </header>
    {reading ? <p role="status">Reading your document…</p> :
      <div className={s.body} style={{ gridTemplateColumns: full || isMobile ? 'minmax(0,1fr)' : 'minmax(0,' + width + 'fr) 16px minmax(0,' + (100-width) + 'fr)' }}>
        <div className={s.editor} hidden={preview}>
          <nav aria-label="Resume tools" className={s.tabs}>
            {tabs.map((tab, i) => {
              const Icon = icons[i];
              const score = i === 2 ? report?.score : i === 3 ? result?.score : null;
              return <button key={tab} aria-pressed={area === i} onClick={() => { setArea(i); pane.current?.scrollTo(0, 0); }}>
                <Icon />{tab}{score != null && <b>{score}%</b>}
              </button>;
            })}
          </nav>
          <div ref={pane} className={s.scroll}>
            <div hidden={area !== 0}>
              <ResumeEditorSidebar data={data} onChange={change} issues={report?.pending.flatMap(row => row.issue ?? []) ?? []}
                missingKeywords={[]} focus={focus}
                jobDescription={selected?.description} parseConfidence={data.parseConfidence}
                parseWarnings={props.parseWarnings} unclassified={data.unclassified} onReRead={props.onReRead} />
            </div>
            {area === 1 && <Customise data={data} change={change} pages={count} />}
            {area === 2 && <ReadinessPanel data={data} change={change} report={report} jump={jump} />}
            <div hidden={area !== 3}><JobPanel data={data} change={change} board={board} selected={selected} result={result} jump={jump} /></div>
          </div>
        </div>
        {!isMobile && !preview && <div role="separator" aria-orientation="vertical" aria-label="Editor width"
          aria-valuemin={38} aria-valuemax={62} aria-valuenow={width} tabIndex={0} className={s.split}
          onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={e => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const bounds = e.currentTarget.parentElement!.getBoundingClientRect();
            setWidth(Math.min(62, Math.max(38, Math.round(100 * (e.clientX - bounds.left) / bounds.width))));
          }}
          onKeyDown={e => {
            if (e.key === 'ArrowRight') setWidth(Math.min(62, width + 2));
            if (e.key === 'ArrowLeft') setWidth(Math.max(38, width - 2));
          }} />}
        <div className={s.preview} hidden={isMobile && !preview}>
          <div className={s.modes}>
            <button aria-pressed={previewMode === 'original'} onClick={() => setPreviewMode('original')}>Original</button>
            <button aria-pressed={previewMode === 'optimised'} onClick={() => setPreviewMode('optimised')}>Edited</button>
            <small>{previewMode === 'original' ? 'Uploaded file' : usesOriginalTemplate(data.pageStyle?.templateId) ? '' : count === 1 ? '1 page' : count + ' pages · Spills past page one'}</small>
          </div>
          <div className={s.scroll}>
            {previewMode === 'original' ? <ResumeOriginalPreview filePath={props.filePath} fileName={resumeName} mimeType={props.mimeType} />
              : usesOriginalTemplate(data.pageStyle?.templateId) ? <CompiledResume data={data} draftHints={props.createdResume} />
              : <ResumePreview data={data} layout={layout} className={s.paper} />}
          </div>
        </div>
      </div>}
    <footer className={s.bar}>
      <small role="status">{error || (reading ? 'Loading…' : props.saveState)}</small>
      <button disabled={!props.hasChanges || reading} onClick={props.onCancel}>Cancel</button>
      <button className={s.primary} disabled={reading || !props.hasChanges} onClick={props.onSave}>Save changes</button>
    </footer>
  </div>;
}
