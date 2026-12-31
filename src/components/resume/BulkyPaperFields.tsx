import { useState } from 'react';
import { PanelLeftOpen } from 'lucide-react';
import type { CSSProperties, KeyboardEvent } from 'react';
import type { StructuredResume } from '../../types/resume';
import { bindPaperField } from './bulkyFields';
import type { FieldRegion } from './bulkyRegions';
import { RichDescriptionEditor } from './RichDescriptionEditor';
import { sameTarget } from './workspaceModel';
import type { Target } from './workspaceModel';
import s from './ResumeWorkspace.module.css';

export interface PaperEditing {
  active?: Target;
  change: (data: StructuredResume) => void;
  record: (before: StructuredResume) => void;
}

interface Selection {
  region: FieldRegion;
  before: StructuredResume;
  raw: string;
}

function position(region: FieldRegion): CSSProperties {
  return {
    left: region.left * 100 + '%', width: region.width * 100 + '%',
    top: 'calc(' + region.top * 100 + 'cqw + ' + (region.page - 1) * 12 + 'px)',
    height: region.height * 100 + 'cqw',
  };
}

// Outside the replaceable PDF canvas subtree so rendering a new revision never
// destroys the input, its IME session or the selection inside a rich paragraph.
export function BulkyPaperFields({ data, regions, editing, openForm }: {
  data: StructuredResume; regions: FieldRegion[]; editing: PaperEditing; openForm: (target: Target) => void;
}) {
  const [selection, setSelection] = useState<Selection>();
  const available = regions.filter(r => !editing.active || sameTarget(r, editing.active) ||
    (r.key === 'skills' && editing.active.key === 'skills' && editing.active.index !== undefined));
  const current = selection && bindPaperField(data, selection.region);
  const region = selection && (available.find(r => r.id === selection.region.id) ?? selection.region);

  function start(target: FieldRegion) {
    const binding = bindPaperField(data, target);
    if (binding) setSelection({ before: data, region: target, raw: binding.value });
  }
  function finish(cancel = false) {
    if (!selection) return;
    if (selection.before !== data) {
      if (cancel) editing.change(selection.before);
      else if (!editing.active) editing.record(selection.before);
    }
    setSelection(undefined);
  }
  function showForm() {
    if (!region || editing.active) return;
    finish();
    openForm({ key: region.key, index: region.index });
  }
  function keyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.nativeEvent.isComposing || e.target instanceof HTMLButtonElement) return;
    if (e.key === 'F2') {
      e.preventDefault();
      showForm();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finish(true);
    } else if (e.key === 'Tab' && region) {
      const next = available[available.indexOf(region) + (e.shiftKey ? -1 : 1)];
      if (!next) return;
      e.preventDefault();
      finish();
      start(next);
    } else if (e.key === 'Enter' && region?.field !== 'description' && !current?.choices) {
      e.preventDefault();
      finish();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      finish();
    }
  }

  return <>
    {available.map(r => {
      const binding = bindPaperField(data, r);
      return binding && <button type="button" key={r.id} className={s.paperField} style={position(r)}
        data-editing={sameTarget(r, editing.active) ? '' : undefined}
        aria-label={'Type ' + binding.label + ' on the page'} onClick={() => start(r)} />;
    })}
    {region && selection && current && <div key={region.id} className={s.paperInput}
      style={{ ...position(region), height: 'auto', left: 'min(' + region.left * 100 + '%, max(0%, 100% - 180px))' }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) finish(); }}
      onKeyDownCapture={keyDown}>
      {region.field === 'description'
        ? <RichDescriptionEditor inline label={current.label} value={current.value} rich={current.rich} bullets={current.bullets}
            change={(value, rich) => editing.change(current.update(value, rich))} />
        : current.choices
          ? <select autoFocus value={current.value} aria-label={current.label} onChange={e => editing.change(current.update(e.target.value))}>
              <option value="">Select {current.label.toLowerCase()}</option>
              {current.choices.map(choice => <option key={choice}>{choice}</option>)}
            </select>
          : <input autoFocus aria-label={current.label} placeholder={current.label} value={selection.raw}
              type={region.field.startsWith('url') ? 'url' : region.field === 'email' ? 'email' : region.field === 'phone' ? 'tel' : 'text'}
              onChange={e => {
                setSelection({ ...selection, raw: e.target.value });
                editing.change(current.update(e.target.value));
              }} />}
      {!editing.active && <button type="button" className={s.openForm} title="Open in side panel (F2)" aria-keyshortcuts="F2"
        aria-label={'Edit ' + current.label + ' in side panel'} tabIndex={-1}
        onMouseDown={event => event.preventDefault()}
        onClick={showForm}><PanelLeftOpen size={17} /></button>}
    </div>}
  </>;
}
