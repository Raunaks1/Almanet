import { createdPreview } from './createdPreview';
import { initialSkillGroups } from './skillCategories';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Download, Ellipsis, FileText, LayoutPanelLeft, PanelsTopLeft, Pencil, Redo2, Undo2, X, Palette } from 'lucide-react';
import type { StructuredResume } from '../../types/resume';
import { addRow, cardSections, sameTarget } from './workspaceModel';
import type { CardSection, Target } from './workspaceModel';
import type { LayoutProps } from './ResumeEditorLayout';
import { ActionMenu, WorkspaceCards } from './WorkspaceCards';
import { WorkspaceForm } from './WorkspaceForm';
import { WorkspaceDocument } from './WorkspaceDocument';
import { TemplatePanel } from './TemplatePanel';
import s from './ResumeWorkspace.module.css';

interface Edit {
  target: Target;
  before: StructuredResume;
  adding: boolean;
  newSection: boolean;
  fromCanvas: boolean;
}

export function ResumeWorkspace(props: LayoutProps & { openClassic: () => void }) {
  const { data, onChange, hasChanges, reading, setPreviewMode, saveState } = props;
  const root = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState(false);
  const [tool, setTool] = useState<'content' | 'template'>(props.initialTool ?? 'content');
  const [choosingFirstTemplate, setChoosingFirstTemplate] = useState(props.initialTool === 'template');
  const [library, setLibrary] = useState(false);
  const [draft, setDraft] = useState<Edit>();
  const [hover, setHover] = useState<Target>();
  const [collapsed, setCollapsed] = useState(() => new Set(['education', 'projects', 'skills', 'certifications']));
  const [history, setHistory] = useState<{ past: StructuredResume[]; future: StructuredResume[] }>({ past: [], future: [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const cards = useMemo(() => cardSections(data), [data]);
  const preview = useMemo(() => props.createdResume ? createdPreview(data) : data, [data, props.createdResume]);
  const previewCards = useMemo(() => preview === data ? cards : cardSections(preview), [preview, data, cards]);
  const active = cards.find(card => card.key === draft?.target.key);
  const returnTo = useRef<string>('');
  const overviewScroll = useRef(0);
  const overview = useRef<HTMLDivElement>(null);
  const compact = useCallback(() => (root.current?.clientWidth ?? 0) < 760, []);
  const canUndo = !draft && !reading && history.past.length > 0;
  const canRedo = !draft && !reading && history.future.length > 0;
  const changed = !!draft && data !== draft.before;
  const saveError = saveState === 'Save failed' || saveState === 'Check contact links' ? saveState : '';
  const status = error || saveError || (changed ? 'Unsaved draft' : !hasChanges && saveState === 'Unsaved changes' ? 'No pending changes' : saveState);

  function record(before: StructuredResume) {
    setHistory(h => ({ past: [...h.past.slice(-49), before], future: [] }));
  }
  function commit(next: StructuredResume) {
    if (data === next) return;
    record(data);
    setError('');
    setHover(undefined);
    onChange(next);
  }
  function undo() {
    if (!canUndo) return;
    onChange(history.past.at(-1)!);
    setHistory({ past: history.past.slice(0, -1), future: [data, ...history.future] });
    setError('');
    setHover(undefined);
  }
  function redo() {
    if (!canRedo) return;
    onChange(history.future[0]);
    setHistory({ past: [...history.past, data], future: history.future.slice(1) });
    setError('');
    setHover(undefined);
  }
  function toggle(key: string, expand = false) {
    setCollapsed(old => {
      const ids = new Set(old);
      if (expand || ids.has(key)) ids.delete(key);
      else ids.add(key);
      return ids;
    });
  }

  function edit(target: Target, next?: StructuredResume, newSection = false) {
    if (target.key === 'unclassified' && target.index === undefined) target = { key: target.key, index: 0 };
    setTool('content');
    const key = target.key;
    const small = compact();
    if (sameTarget(draft?.target, target) || (draft?.newSection && draft.target.key === key)) {
      if (small) setCanvas(false);
      return;
    }
    // A click on a different part of the live paper must never commit the current form.
    if (changed && !confirm('Discard the unsaved changes to this entry?')) return;
    const before = draft?.before ?? data;
    if (changed) onChange(before);
    if (next) onChange(next);
    if (!draft) overviewScroll.current = overview.current?.scrollTop ?? 0;
    setDraft({ target, before, adding: !!next, newSection, fromCanvas: canvas });
    if (small) setCanvas(false);
    toggle(key, true);
    setPreviewMode('optimised');
    setError('');
    setHover(undefined);
  }
  function add(card: CardSection, skillLabel?: string) {
    if (card.kind === 'skills' && !data.skillGroups) {
      const groups = initialSkillGroups();
      const index = skillLabel ? groups.findIndex(group => group.label === skillLabel) : groups.length;
      if (!skillLabel) groups.push({ label: '', values: [] });
      edit({ key: card.key, index }, { ...data, skillGroups: groups });
      return;
    }
    const index = card.rows.length - Number(card.kind === 'skills');
    edit({ key: card.key, index }, addRow(data, card, skillLabel));
  }
  function addSection() {
    const extras = data.customSections ?? [];
    const section = { id: crypto.randomUUID(), title: '', items: [''] };
    edit({ key: 'extra-' + extras.length, index: 0 }, { ...data, customSections: [...extras, section] }, true);
  }
  const finish = useCallback(() => {
    if (!draft) return;
    returnTo.current = draft.target.key;
    if (compact()) setCanvas(draft.fromCanvas);
    setDraft(undefined);
  }, [compact, draft]);
  function cancel() {
    if (changed) onChange(draft!.before);
    finish();
  }
  function backToSections() {
    if (!changed || confirm('Discard the unsaved changes to this entry?')) cancel();
  }
  function save() {
    if (reading) return;
    setError('');
    if (!hasChanges) { finish(); return; }
    props.onSave();
    if (draft) setSaving(true);
  }
  // The session owns validation, storage conflict detection and persistence. A failed
  // save leaves hasChanges set, so the focused form and its snapshot must stay open.
  useLayoutEffect(() => {
    if (!saving) return;
    setSaving(false);
    if (hasChanges && compact()) setCanvas(false);
    if (!hasChanges && draft) {
      if (changed) record(draft.before);
      finish();
    }
  }, [changed, compact, draft, finish, hasChanges, saving]);
  useLayoutEffect(() => {
    if (draft || !returnTo.current) return;
    const key = returnTo.current;
    returnTo.current = '';
    if (!overview.current) return;
    overview.current.scrollTop = overviewScroll.current;
    const el = overview.current.querySelector<HTMLElement>('[data-card="' + key + '"]');
    if (el) {
      const bounds = overview.current.getBoundingClientRect();
      const card = el.getBoundingClientRect();
      if (card.top < bounds.top || card.height > bounds.height) overview.current.scrollTop += card.top - bounds.top - 12;
      else if (card.bottom > bounds.bottom) overview.current.scrollTop += card.bottom - bounds.bottom + 12;
    }
    el?.querySelector('button')?.focus({ preventScroll: true });
  }, [draft]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.defaultPrevented || reading) return;
      if (e.key === 'Escape' && draft) {
        if (compact() && canvas) setCanvas(false);
        else backToSections();
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        save();
      } else if (!draft && !(e.target instanceof HTMLElement && e.target.closest('.' + s.paperInput)) && (key === 'z' || key === 'y')) {
        e.preventDefault();
        if (e.shiftKey || key === 'y') redo();
        else undo();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  });
  function exportPdf() {
    setError('');
    try { props.onExportPdf(); }
    catch { setError('Could not export PDF. Try another page layout.'); }
  }

  return <div ref={root} className={s.root} data-canvas={canvas} data-library={library} data-focus={!!draft}>
    <header className={s.bar}>
      <div className={s.left}>
        <button className={s.icon} title={props.createdResume ? "Back to jobs" : "Back to optimisation"} aria-label={props.createdResume ? "Back to jobs" : "Back to optimisation"} onClick={props.onBack}><ArrowLeft size={19} /></button>
        <button className={s.title} disabled={reading || !!draft} onClick={() => edit({ key: 'title' })} aria-label="Rename resume">
          <span><strong className={s.clip}>{data.documentTitle || props.resumeName}</strong>{!draft && <Pencil size={13} />}</span>
          <small role="status">{!reading && !hasChanges && !error && <Check size={13} />}{reading ? 'Reading document…' : status}</small>
        </button>
      </div>
      <div className={s.modes} role="group" aria-label="Editor layout">
        <button aria-pressed={!canvas} onClick={() => { setCanvas(false); setLibrary(false); }}>
          <LayoutPanelLeft size={16} /><span className={s.wide}>Studio</span><span className={s.narrow}>{draft ? 'Editor' : 'Sections'}</span>
        </button>
        <button aria-pressed={canvas} onClick={() => { setCanvas(true); setLibrary(false); setPreviewMode('optimised'); setHover(undefined); }}>
          <FileText size={16} /><span className={s.wide}>Canvas</span><span className={s.narrow}>Preview</span>
        </button>
      </div>
      <div className={s.actions}>
        <button className={s.icon} aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo}><Undo2 size={18} /></button>
        <button className={s.icon} aria-label="Redo" title="Redo" disabled={!canRedo} onClick={redo}><Redo2 size={18} /></button>
        {!reading && !draft && <ActionMenu label="Editor options" items={[
          { label: 'Rename resume', icon: <Pencil size={16} />, onSelect: () => edit({ key: 'title' }) },
          ...(!props.createdResume ? [{ label: 'Classic editor', icon: <PanelsTopLeft size={16} />, onSelect: props.openClassic }] : []),
          { label: 'Discard all changes', disabled: !hasChanges, destructive: true, onSelect: () => {
            if (confirm('Discard all changes since the last save?')) props.onCancel();
          } },
        ]}><Ellipsis size={19} /></ActionMenu>}
        <button className={s.download} disabled={reading} title="Export PDF" aria-label="Export PDF" onClick={exportPdf}>
          <Download size={16} /><span>PDF</span>
        </button>
      </div>
    </header>
    {reading ? <div className={s.loading} role="status">Reading your document…</div> :
      <div className={s.body}>
        <aside className={s.rail} aria-label="Resume editor">
          {draft ? <WorkspaceForm key={draft.target.key + '/' + draft.target.index} card={active} data={data} target={draft.target}
            adding={draft.adding} newSection={draft.newSection} resumeName={props.resumeName} change={onChange}
            cancel={cancel} save={save} back={backToSections} error={saveError} /> :
            <div className={s.scroll} ref={overview}>
              <nav className={s.toolNav} aria-label="Resume editing tools">
                <button type="button" aria-pressed={tool === 'content'} onClick={() => setTool('content')}><Pencil size={17} />Edit content</button>
                <button type="button" aria-pressed={tool === 'template'} onClick={() => { setTool('template'); setPreviewMode('optimised'); setHover(undefined); }}><Palette size={17} />Customize template</button>
              </nav>
              {canvas && <button className={s.close} aria-label="Close sections" onClick={() => setLibrary(false)}><X size={18} /></button>}
              {tool === 'template' ? <TemplatePanel data={data} change={commit} autoContinue={choosingFirstTemplate} editContent={() => { setChoosingFirstTemplate(false); setTool('content'); }} /> : <WorkspaceCards data={data} cards={cards} change={commit} edit={edit} add={add} addSection={addSection}
                hover={setHover} collapsed={collapsed} toggle={toggle} warnings={props.parseWarnings} reRead={props.onReRead} />}
            </div>}
        </aside>
        <WorkspaceDocument editing={{ active: draft?.target, change: onChange, record }} createdResume={props.createdResume} data={preview} cards={previewCards} resumeName={props.resumeName} filePath={props.filePath} mimeType={props.mimeType}
          previewMode={props.previewMode} setPreviewMode={setPreviewMode} active={draft?.target} hover={hover} edit={target => {
            const card = cards.find(item => item.key === target.key);
            if (card && target.index === 0 && !card.rows.length) add(card);
            else edit(target);
          }} canvas={canvas} />
        {canvas && !library && !draft && <button className={s.library} onClick={() => setLibrary(true)}>
          <LayoutPanelLeft size={16} />Sections
        </button>}
      </div>}
    {!draft && hasChanges && !reading && <div className={s.pending}>
      <small>{saveError || 'Unsaved changes'}</small>
      <button className={s.secondary} onClick={props.onCancel}>Cancel</button>
      <button className={s.primary} onClick={save}>Save changes</button>
    </div>}
  </div>;
}

