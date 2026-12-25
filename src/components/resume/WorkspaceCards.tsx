import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  AlignLeft, ArrowDown, ArrowUp, Award, BriefcaseBusiness, ChevronDown, CircleUserRound,
  Ellipsis, Eye, EyeOff, FileQuestion, FolderOpen, GraduationCap, GripVertical, Layers3,
  ListPlus, Pencil, Plus, Shapes, Trash2,
} from 'lucide-react';
import { Menu } from '../ui/Menu';
import type { MenuItem } from '../ui/Menu';
import { move } from '../../lib/resume/editorModel';
import { sectionOrder } from '../../lib/resume/structuredResumeParser';
import type { StructuredResume } from '../../types/resume';
import { itemName, updateCard } from './workspaceModel';
import type { Action, CardSection, CardRow, Target } from './workspaceModel';
import s from './ResumeWorkspace.module.css';

const icons = {
  contact: CircleUserRound, summary: AlignLeft, experience: BriefcaseBusiness, education: GraduationCap,
  projects: FolderOpen, skills: Shapes, certifications: Award, extra: Layers3, unclassified: FileQuestion,
};
export function SectionIcon({ kind }: { kind: CardSection['kind'] }) {
  const Icon = icons[kind];
  return <span className={s.tile} data-kind={kind}><Icon size={18} /></span>;
}

export function ActionMenu({ label, items, children }: { label: string; items: MenuItem[]; children?: ReactNode }) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  return <>
    <button className={s.icon} ref={ref} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={!!anchor}
      onClick={e => setAnchor(e.currentTarget.getBoundingClientRect())}>{children ?? <Ellipsis size={18} />}</button>
    {anchor && <Menu open anchor={anchor} triggerRef={ref} items={items} onClose={() => {
      setAnchor(null);
      ref.current?.focus({ preventScroll: true });
    }} />}
  </>;
}

interface Props {
  data: StructuredResume;
  cards: CardSection[];
  change: (next: StructuredResume) => void;
  edit: (target: Target) => void;
  add: (card: CardSection) => void;
  addSection: () => void;
  hover: (target?: Target) => void;
  collapsed: Set<string>;
  toggle: (key: string) => void;
  warnings: string[];
  reRead: () => void;
}

const dragType = 'application/x-almanet-section';
export function WorkspaceCards({ data, cards, change, edit, add, addSection, hover, collapsed, toggle, warnings, reRead }: Props) {
  const [over, setOver] = useState('');
  const order = sectionOrder(data);

  function options(card: CardSection, row?: CardRow): MenuItem[] {
    const index = row?.index ?? card.order;
    const hidden = row ? row.hidden : card.hidden;
    const count = row ? card.rows.length - Number(card.kind === 'skills') : order.length;
    const update = (action: Action) => change(updateCard(data, card, row?.index, action));
    const items: MenuItem[] = [
      { label: row ? 'Edit entry' : 'Rename section', icon: <Pencil size={16} />, onSelect: () => edit({ key: card.key, index: row?.index }) },
      { label: 'Move up', icon: <ArrowUp size={16} />, disabled: !index, onSelect: () => update('up') },
      { label: 'Move down', icon: <ArrowDown size={16} />, disabled: index === count - 1, onSelect: () => update('down') },
    ];
    if (card.kind !== 'unclassified') items.push({
      label: hidden ? 'Show on resume' : 'Hide from resume', icon: hidden ? <Eye size={16} /> : <EyeOff size={16} />,
      onSelect: () => update('visibility'),
    });
    if (row || card.kind === 'extra') items.push({
      label: row ? 'Delete entry' : 'Delete section', destructive: true, icon: <Trash2 size={16} />,
      onSelect: () => { if (confirm('Delete “' + (row?.title ?? card.title) + '” from this draft?')) update('delete'); },
    });
    return items;
  }

  return <>
    <div className={s.heading}><h1>Resume sections</h1>
      <button className={s.link} onClick={addSection}><Plus size={16} />Add section</button>
    </div>
    {(warnings.length > 0 || data.parseConfidence === 'low') && <div className={s.warning}>
      {warnings.length ? warnings.map((message, i) => <p key={i}>{message}</p>) : 'Review the text imported from your document.'}
      <button className={s.link} onClick={reRead}>Re-read my resume</button>
    </div>}
    <div className={s.cards}>
      {cards.map(card => {
        const { key, title, kind, rows, hidden } = card;
        const fixed = card.order === -1;
        const open = !collapsed.has(key);
        const contact = kind === 'contact';
        const single = contact || kind === 'summary';
        const first = rows[0];
        const editFirst = () => edit({ key, index: 0 });
        return <section key={key} className={s.card} data-card={key} data-over={over === key || undefined}
          onMouseLeave={() => hover()}
          onDragOver={e => {
            if (!fixed && e.dataTransfer.types.includes(dragType)) { e.preventDefault(); setOver(key); }
          }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(''); }}
          onDrop={e => {
            setOver('');
            const from = cards.find(c => c.key === e.dataTransfer.getData(dragType));
            if (fixed || !from || from.order < 0 || from === card) return;
            e.preventDefault();
            change({ ...data, sectionOrder: move(order, from.order, card.order) });
          }}>
          <div className={s.cardHead}>
            {!fixed && <span className={s.grip} draggable title="Drag to reorder" aria-hidden="true"
              onDragStart={e => {
                e.dataTransfer.setData(dragType, key);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setDragImage(e.currentTarget.closest('section')!, 12, 22);
              }} onDragEnd={() => setOver('')}><GripVertical size={16} /></span>}
            <button className={s.cardTitle} aria-expanded={open} onClick={() => toggle(key)}
              onMouseEnter={() => hover(contact ? { key, index: 0 } : { key })} onMouseLeave={() => hover()}>
              <SectionIcon kind={kind} /><span className={s.clip}>{title}</span>
              {!single && <span className={s.count}>{kind === 'skills' && !data.skills.length ? rows.length - 1 : rows.length}</span>}
              {hidden && <EyeOff size={15} aria-label="Hidden" />}
            </button>
            {single && <button className={s.icon} title={'Edit ' + title} aria-label={'Edit ' + title} onClick={editFirst}><Pencil size={16} /></button>}
            {!fixed && <ActionMenu label={title + ' options'} items={options(card)} />}
            <button className={s.icon} aria-label={(open ? 'Collapse ' : 'Expand ') + title} aria-expanded={open}
              onClick={() => toggle(key)}><ChevronDown className={s.chevron} size={17} /></button>
          </div>
          {open && <div className={s.cardBody} data-muted={hidden || undefined}>
            {contact && <button className={s.identity} onMouseEnter={() => hover({ key, index: 0 })} onClick={editFirst}>
              <span className={s.avatar} aria-hidden="true">{data.personalInfo.name.trim().split(/\s+/).slice(0, 2).map(n => n[0]).join('') || <CircleUserRound size={22} />}</span>
              <span className={s.rowText}><strong className={s.clip}>{first.title}</strong><small className={s.clip}>{first.detail}</small></span>
            </button>}
            {kind === 'summary' && <button className={s.excerpt} onMouseEnter={() => hover({ key, index: 0 })} onClick={editFirst}>{first.title}</button>}
            {!single && rows.map(row => <div key={row.index} className={s.item} data-muted={row.hidden || undefined}
              onMouseEnter={() => hover({ key, index: row.index })} onMouseLeave={() => hover()}>
              <button className={s.itemText} onClick={() => edit({ key, index: row.index })}>
                <span className={s.rowText}>
                  <strong className={s.clip}>{row.title}</strong>
                  {row.detail && <small className={s.clip}>{row.detail}</small>}
                </span>
                {row.hidden && <EyeOff size={15} aria-label="Hidden" />}<Pencil size={15} />
              </button>
              {row.index >= 0 && <ActionMenu label={row.title + ' options'} items={options(card, row)} />}
            </div>)}
            {!single && kind !== 'unclassified' && <button className={s.link} onClick={() => add(card)}>
              <Plus size={16} />Add {itemName[kind]}</button>}
          </div>}
        </section>;
      })}
    </div>
    <button className={s.dashed} onClick={addSection}><ListPlus size={18} />Add section</button>
  </>;
}

