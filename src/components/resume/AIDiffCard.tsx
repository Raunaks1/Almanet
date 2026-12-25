import { Button } from '../ui';
import styles from './AIDiffCard.module.css';

interface Props {
  before: string;
  after: string;
  stale?: boolean;
  blocked?: boolean;
  onEdit: (value: string) => void;
  onReject: () => void;
  onAccept: () => void;
}

export function AIDiffCard({ before, after, stale, blocked, onEdit, onReject, onAccept }: Props) {
  return (
    <section className={styles.root} aria-label="Review suggested rewrite">
      <div><strong>Original</strong><p>{before}</p></div>
      <label><strong>Proposed wording</strong>
        <textarea rows={4} value={after} onChange={event => onEdit(event.target.value)} />
      </label>
      {stale && <p role="status">The source changed. Discard this suggestion and request a fresh rewrite.</p>}
      <div className={styles.actions}>
        <Button type="button" size="sm" onClick={onAccept} disabled={blocked || stale || !after.trim()}>Apply to draft</Button>
        <Button type="button" variant="secondary" size="sm" onClick={onReject}>Discard</Button>
      </div>
    </section>
  );
}
