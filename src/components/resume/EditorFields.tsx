import { useRef } from 'react';
import { ArrowUp, ArrowDown, Eye, EyeOff, Trash2 } from 'lucide-react';
import type { EntryOptions, LinkDetail, PersonalInfo } from '../../types/resume';
import { move, toggle, validLink } from '../../lib/resume/editorModel';
import s from './ResumeEditorSidebar.module.css';

export function RowActions({ name, index, count, hidden, reorder, hide, remove }: {
  name: string; index: number; count: number; hidden: boolean;
  reorder: (next: number) => void; hide: () => void; remove?: () => void;
}) {
  return <div className={s.cardActions}>
    {hidden && <small>Hidden</small>}
    <button className={s.iconBtn} aria-label={'Move ' + name + ' up'} disabled={!index} onClick={() => reorder(index - 1)}><ArrowUp /></button>
    <button className={s.iconBtn} aria-label={'Move ' + name + ' down'} disabled={index === count - 1} onClick={() => reorder(index + 1)}><ArrowDown /></button>
    <button className={s.iconBtn} aria-label={(hidden ? 'Show ' : 'Hide ') + name} onClick={hide}>{hidden ? <EyeOff /> : <Eye />}</button>
    {remove && <button className={s.iconBtn} aria-label={'Delete ' + name}
      onClick={() => { if (window.confirm('Delete ' + name + ' from this draft?')) remove(); }}><Trash2 /></button>}
  </div>;
}

export function DateOptions({ entry, patch }: { entry: EntryOptions; patch: (next: EntryOptions) => void }) {
  return <div className={s.options}>
    <label><input type="checkbox" checked={!!entry.current} onChange={() => patch({ current: !entry.current })} /> Ongoing</label>
    <label><input type="checkbox" checked={!!entry.yearsOnly} onChange={() => patch({ yearsOnly: !entry.yearsOnly })} /> Years only</label>
  </div>;
}

export function LinkFields({ info, change }: { info: PersonalInfo; change: (next: PersonalInfo) => void }) {
  const details = info.links.map((_, i): LinkDetail => info.linkDetails?.[i] ?? { type: 'Website', label: '' });
  return <>
    {info.links.map((url, i) => {
      const detail = details[i];
      const patch = (value: Partial<LinkDetail>) => change({ ...info, linkDetails: details.with(i, { ...detail, ...value }) });
      const invalid = !!url && !validLink(url, detail.type);
      return <div className={s.card} key={i}>
        <div className={s.gridRow}>
          <label>Link type<select value={detail.type} onChange={e => patch({ type: e.target.value as LinkDetail['type'] })}>
            {['Website', 'LinkedIn', 'GitHub'].map(label => <option key={label}>{label}</option>)}
          </select></label>
          <label>Link label<input value={detail.label} onChange={e => patch({ label: e.target.value })} /></label>
        </div>
        <label>Link URL<input value={url} aria-invalid={invalid} placeholder="https://example.com"
          onChange={e => change({ ...info, links: info.links.with(i, e.target.value) })} /></label>
        {invalid && <small role="alert">Enter a full {detail.type} URL including https:// or change the link type. The label only affects display.</small>}
        <button className={s.addBtn} onClick={() => {
          if (confirm('Remove this contact link?')) change({ ...info, links: info.links.filter((_, n) => n !== i), linkDetails: details.filter((_, n) => n !== i) });
        }}>Remove link</button>
      </div>;
    })}
    <button className={s.addBtn} onClick={() => change({ ...info, links: [...info.links, ''] })}>Add contact link</button>
  </>;
}

export function Lines({ name, items, hidden = [], change }: {
  name: string; items: string[]; hidden?: number[]; change: (items: string[], hidden: number[]) => void;
}) {
  const indices = items.map((_, i) => i);
  const order = (next: number[]) => change(next.map(i => items[i]), next.flatMap((i, n) => hidden.includes(i) ? [n] : []));
  return <div className={s.form}>
    {items.map((item, i) => <div className={s.card} key={i}>
      <RowActions name={name + ' ' + (i + 1)} index={i} count={items.length} hidden={hidden.includes(i)}
        reorder={n => order(move(indices, i, n))} hide={() => change(items, toggle(hidden, i))}
        remove={() => order(indices.filter(n => n !== i))} />
      <textarea rows={2} aria-label={name + ' ' + (i + 1)} value={item} onChange={e => change(items.with(i, e.target.value), hidden)} />
    </div>)}
    <button className={s.addBtn} onClick={() => change([...items, ''], hidden)}>Add {name}</button>
  </div>;
}

export function Description({ value, change, bullets }: { value: string; change: (value: string) => void; bullets?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  function format(marker: string) {
    const field = ref.current!;
    const line = value.slice(0, field.selectionStart).split('\n').length - 1;
    const lines = value.split('\n');
    const content = lines[line];
    if (!content.trim()) return;
    const body = content.trim().replace(/^(\*\*|__)(.+)\1$/, '$2');
    lines[line] = content.match(/^\s*/)![0] + (content.trim().startsWith(marker) ? body : marker + body + marker);
    change(lines.join('\n'));
    field.focus();
  }
  return <div className={s.field}>
    <strong>{bullets ? 'Bullets' : 'Professional summary'}</strong>
    <div className={s.options}>
      <button onClick={() => format('**')}><b>Bold line</b></button>
      <button onClick={() => format('__')}><i>Italic line</i></button>
    </div>
    <textarea rows={5} ref={ref} value={value} aria-label={bullets ? 'Bullets' : 'Professional summary'} onChange={e => change(e.target.value)} />
    {bullets && <small>One bullet per line. Indent with two spaces for a nested bullet.</small>}
  </div>;
}

export function Technologies({ value, change }: { value: string; change: (next: string) => void }) {
  const tags = value.split(/[,;\n]/).map(tag => tag.trim()).filter(Boolean);
  return <div>
    <label>Technologies<input placeholder="Separate with commas" value={value} onChange={e => change(e.target.value)} /></label>
    <div className={s.options}>{tags.map((tag, i) => <button key={i} aria-label={'Remove ' + tag}
      onClick={() => { if (confirm('Remove ' + tag + '?')) change(tags.filter((_, n) => n !== i).join(', ')); }}>{tag} ×</button>)}</div>
  </div>;
}
