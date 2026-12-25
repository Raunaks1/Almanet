import { unsafeRewrite } from '../../lib/resume/editorAnalysis';
import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { improveResumeText } from '../../lib/ai';
import { Button, Select } from '../ui';
import { AIDiffCard } from './AIDiffCard';
import styles from './AIChatPanel.module.css';

interface Props {
  blocks: string[];
  bullets?: boolean;
  keywords: string[];
  description: string;
  onApply: (index: number, value: string) => void;
}

export function AIChatPanel({ blocks, bullets, keywords, description, onApply }: Props) {
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [review, setReview] = useState<{ before: string; after: string; snapshot: string } | null>(null);
  const text = blocks[index] ?? '';
  const active = useRef<AbortController | null>(null);
  const [undo, setUndo] = useState<{ index: number; before: string; after: string } | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const snapshot = JSON.stringify([blocks, description, index]);
  const unsafe = review && unsafeRewrite(review.before, review.after);
  const stale = Boolean(review && review.snapshot !== snapshot);

  async function request() {
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setNotice('');
    try {
      const result = await improveResumeText(text, keywords.filter(term => text.toLowerCase().includes(term.toLowerCase())),
        description || 'Improve clarity while preserving all facts.', controller.signal);
      if (controller.signal.aborted) return;
      if (result.error || !result.changed) {
        setNotice(result.error ? 'The AI service is unavailable. Your text is unchanged. Try again later.' : 'The assistant suggested no changes.');
      } else {
        setReview({ before: text, after: result.text, snapshot });
      }
    } catch {
      if (!controller.signal.aborted) setNotice('The assistant is unavailable. Try again or edit the text directly.');
    } finally {
      if (active.current === controller) setBusy(false);
    }
  }

  return (
    <section className={styles.root} aria-label="Job tailoring assistant">
      <strong>Job tailoring assistant</strong>
      {bullets && blocks.length > 0 && (
        <Select aria-label="Bullet to tailor" value={index} disabled={busy || !!review}
          onChange={event => { setIndex(Number(event.target.value)); setNotice(''); }}>
          {blocks.map((block, i) => <option key={i} value={i}>Bullet {i + 1} · {block.slice(0, 60)}</option>)}
        </Select>
      )}
      <p>Requesting a rewrite sends the selected {bullets ? 'bullet' : 'summary'} and any selected job context to AI. Review every claim before applying.</p>
      {busy && <button onClick={() => { active.current?.abort(); setBusy(false); setNotice('Cancelled.'); }}>Stop generating</button>}
      {undo && blocks[undo.index] === undo.after && !busy && !review && <button onClick={() => {
        onApply(undo.index, undo.before); setUndo(null); setNotice('Original restored.');
      }}>Undo rewrite</button>}
      {unsafe && <p role="alert">The suggestion changed numbers or introduced a skill. Correct it before applying.</p>}
      {review ? (
        <AIDiffCard before={review.before} after={review.after} stale={stale} blocked={!!unsafe}
          onEdit={after => setReview({ ...review, after })}
          onReject={() => { setReview(null); setNotice('Suggestion discarded.'); }}
          onAccept={() => {
            if (stale || unsafe) return;
            setUndo({ index, before: review.before, after: review.after.trim() });
            onApply(index, review.after.trim());
            setReview(null);
            setNotice('Applied. Save changes to keep this revision.');
          }} />
      ) : (
        <Button type="button" size="sm" variant="tinted" loading={busy}
          disabled={busy || !text.trim() || text.length > 6000}
          iconLeft={<Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />}
          onClick={() => void request()}>{busy ? 'Requesting rewrite…' : description ? 'Tailor to this job' : 'Improve with AI'}</Button>
      )}
      <p role="status">{notice || (!text.trim() ? 'Enter text to request a rewrite.' : text.length > 6000 ? 'Select a block of up to 6,000 characters.' : '')}</p>
    </section>
  );
}
