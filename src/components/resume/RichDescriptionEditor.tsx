import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { FontSize, TextStyle } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { AlignLeft, Bold, Italic, Underline, Link2, List, ListOrdered, MoreHorizontal, Sparkles, Subscript as SubIcon, Superscript as SuperIcon } from 'lucide-react';
import { legacyDescription, plainDescription, safeHref } from '../../lib/resume/richDescription';
import type { RichDescription } from '../../lib/resume/richDescription';
import s from './RichDescriptionEditor.module.css';

const extensions = [
  StarterKit.configure({ heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false,
    strike: false, trailingNode: false, link: { openOnClick: false, autolink: false, isAllowedUri: url => !!safeHref(url) } }),
  TextStyle, FontSize, Subscript, Superscript, TextAlign.configure({ types: ['paragraph'] }),
];

interface Props {
  value: string; rich?: RichDescription; bullets?: boolean; label?: string; inline?: boolean;
  change: (value: string, rich: RichDescription) => void;
}
export function RichDescriptionEditor({ value, rich, bullets, label = 'Professional summary', inline, change }: Props) {
  const content = () => rich?.plain === value ? rich.doc : legacyDescription(value, bullets);
  const [menu, setMenu] = useState<null | 'link' | 'alignment' | 'more'>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState('');
  const request = useRef<AbortController | null>(null);
  const selection = useRef({ from: 0, to: 0 });
  const editor = useEditor({
    extensions, immediatelyRender: false, shouldRerenderOnTransaction: true, content: content(),
    editorProps: { attributes: { role: 'textbox', 'aria-label': label, 'aria-multiline': 'true' } },
    onUpdate: ({ editor: current }) => {
      const doc = current.getJSON();
      const plain = plainDescription(doc);
      change(plain, { doc, plain });
      request.current?.abort();
      setProposal(''); setBusy(false);
    },
  });
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!editor) return;
    const next = rich?.plain === value ? rich.doc : legacyDescription(value, bullets);
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(next)) {
      editor.commands.setContent(next, { emitUpdate: false });
      request.current?.abort(); setProposal(''); setBusy(false); setMenu(null);
    }
  }, [editor, rich, value, bullets]);
  useEffect(() => {
    if (inline && editor) editor.commands.focus('end', { scrollIntoView: false });
  }, [inline, editor]);
  if (inline) return editor ? <EditorContent className={s.content} editor={editor} /> : null;
  if (!editor) return <label>{label}<textarea readOnly value={value} /></label>;
  const chain = () => editor.chain().focus();
  const size = parseInt(editor.getAttributes('textStyle').fontSize) || 14;
  const button = (name: string, icon: ReactNode, click: () => void, pressed?: boolean) =>
    <button key={name} type="button" title={name} aria-label={name} aria-pressed={pressed}
      onMouseDown={e => e.preventDefault()} onClick={click}>{icon}</button>;
  async function improve() {
    if (!editor) return;
    const { doc, selection: range } = editor.state;
    const from = range.empty ? 0 : range.from;
    const to = range.empty ? doc.content.size : range.to;
    const original = doc.textBetween(from, to, '\n');
    if (!original.trim() || original.length > 6000) { setError('Select between 1 and 6,000 characters to improve.'); return; }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    selection.current = { from, to };
    setBusy(true); setProposal(''); setMenu(null); setError('');
    try {
      const { improveResumeText } = await import('../../lib/ai');
      const result = await improveResumeText(original, [], '', controller.signal, 'description');
      if (controller.signal.aborted || editor.isDestroyed || editor.state.doc !== doc) return;
      if (result.changed) setProposal(result.text);
      else setError(result.error ?? 'The suggested text matches your description.');
    } catch { if (!controller.signal.aborted) setError('The rewrite could not be loaded.'); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  function apply() {
    if (!editor) return;
    const { from, to } = selection.current;
    const pieces: { from: number; to: number }[] = [];
    editor.state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.isTextblock) pieces.push({ from: Math.max(from, pos + 1), to: Math.min(to, pos + 1 + node.content.size) });
    });
    const lines = proposal.split(/\r?\n/);
    if (lines.length === pieces.length) {
      const tr = editor.state.tr;
      pieces.forEach((_, i) => {
        const n = pieces.length - 1 - i;
        tr.insertText(lines[n], pieces[n].from, pieces[n].to);
      });
      editor.view.dispatch(tr);
    } else {
      const blocks = lines.map(line => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] }));
      chain().insertContentAt({ from, to }, blocks).run();
    }
    setProposal('');
  }
  const sizeControls = <>
    {button('Decrease font size', 'A−', () => chain().setFontSize(Math.max(8, size - 1) + 'px').run())}
    <small aria-label="Font size">{size}px</small>
    {button('Increase font size', 'A+', () => chain().setFontSize(Math.min(40, size + 1) + 'px').run())}
  </>;
  return <section className={s.root} aria-label={label}>
    <strong>{label}</strong>
    <div className={s.tools} role="group" aria-label={label + ' formatting'}>
      <button type="button" disabled={busy} onClick={improve}><Sparkles size={16} />{busy ? 'Rewriting…' : 'Improve with AI'}</button>
      <span className={s.wide}>{sizeControls}</span>
      {button('Bold', <Bold />, () => chain().toggleBold().run(), editor.isActive('bold'))}
      {button('Italic', <Italic />, () => chain().toggleItalic().run(), editor.isActive('italic'))}
      {button('Underline', <Underline />, () => chain().toggleUnderline().run(), editor.isActive('underline'))}
      {button('Edit link', <Link2 />, () => { setUrl(editor.getAttributes('link').href ?? ''); setError(''); setMenu(menu === 'link' ? null : 'link'); }, editor.isActive('link'))}
      {button('Bulleted list', <List />, () => chain().toggleBulletList().run(), editor.isActive('bulletList'))}
      {button('Numbered list', <ListOrdered />, () => chain().toggleOrderedList().run(), editor.isActive('orderedList'))}
      {button('Paragraph alignment', <AlignLeft />, () => setMenu(menu === 'alignment' ? null : 'alignment'), menu === 'alignment')}
      {button('More formatting', <MoreHorizontal />, () => setMenu(menu === 'more' ? null : 'more'), menu === 'more')}
    </div>
    {menu === 'alignment' && <div className={s.tools}>{['left','center','right','justify'].map(align =>
      button(align, align, () => { chain().setTextAlign(align).run(); setMenu(null); }, editor.isActive({ textAlign: align })))}</div>}
    {menu === 'more' && <div className={s.tools}>
      <span className={s.narrow}>{sizeControls}</span>
      {button('Subscript', <SubIcon />, () => chain().unsetSuperscript().toggleSubscript().run(), editor.isActive('subscript'))}
      {button('Superscript', <SuperIcon />, () => chain().unsetSubscript().toggleSuperscript().run(), editor.isActive('superscript'))}
    </div>}
    {menu === 'link' && <div className={s.link}><label>Link address<input type="url" autoFocus value={url} placeholder="https://example.com"
      onChange={e => setUrl(e.target.value)} /></label>
      <button type="button" onClick={() => {
        const href = safeHref(url.trim());
        if (!href) { setError('Enter an HTTP, HTTPS, or email link.'); return; }
        const edit = chain().extendMarkRange('link');
        if (editor.state.selection.empty && !editor.isActive('link')) edit.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
        else edit.setLink({ href }).run();
        setError(''); setMenu(null);
      }}>Apply link</button>
      <button type="button" onClick={() => { chain().extendMarkRange('link').unsetLink().run(); setMenu(null); }}>Remove link</button>
    </div>}
    <EditorContent className={s.content} editor={editor} />
    {error && <small role="status">{error}</small>}
    {proposal && <div className={s.review}><strong>Suggested rewrite</strong><p>{proposal}</p>
      <button type="button" onClick={apply}>Apply rewrite</button><button type="button" onClick={() => setProposal('')}>Discard</button></div>}
  </section>;
}
