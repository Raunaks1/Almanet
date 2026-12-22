/**
 * AIDiffCard — Before vs. After diff for section-wise AI rewrites.
 *
 * Shows the original text and the AI-suggested rewrite side by side,
 * with Accept / Reject / Try again controls so nothing silently
 * overwrites user text or invents experience.
 *
 * Purely presentational; all state lives in the parent.
 */

import React from 'react';
import { ArrowRight, Sparkles, X, RefreshCw } from 'lucide-react';
import type { AiMode } from '../../lib/ai';
import styles from './AIDiffCard.module.css';

interface AIDiffCardProps {
  /** The original text before AI rewrote it. */
  before: string;
  /** The AI-suggested rewrite. */
  after: string;
  /** Which section/field is being edited (for the apply button label). */
  targetLabel: string;
  /** The AI mode used (for display). */
  mode: AiMode;
  /** Whether a rewrite request is in flight. */
  busy: boolean;
  /** Accept the rewrite and replace `before` with `after`. */
  onAccept: () => void;
  /** Reject and discard the rewrite. */
  onReject: () => void;
  /** Request another rewrite (same target, possibly different mode). */
  onTryAgain: () => void;
}

const MODE_LABELS: Record<AiMode, string> = {
  'add-impact': 'Add Impact / Metrics',
  tighten: 'Tighten Wording',
  'align-keywords': 'Align to Job Keywords',
};

export const AIDiffCard: React.FC<AIDiffCardProps> = ({
  before,
  after,
  targetLabel,
  mode,
  busy,
  onAccept,
  onReject,
  onTryAgain,
}) => {
  const modeLabel = MODE_LABELS[mode];

  return (
    <section className={styles.root} aria-label="AI rewrite preview">
      <header className={styles.header}>
        <span className={styles.modeBadge}>{modeLabel}</span>
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onReject}
          aria-label="Dismiss AI rewrite"
        >
          <X size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div className={styles.columns}>
        <div className={styles.column}>
          <h4 className={styles.columnTitle}>Before</h4>
          <div className={styles.textBox}>{before}</div>
        </div>
        <div className={styles.column}>
          <h4 className={styles.columnTitle}>After (AI)</h4>
          <div className={styles.textBox}>{after}</div>
        </div>
      </div>

      <footer className={styles.footer}>
        <button
          type="button"
          className={styles.rejectBtn}
          onClick={onReject}
          disabled={busy}
        >
          Reject
        </button>
        <button
          type="button"
          className={styles.tryAgainBtn}
          onClick={onTryAgain}
          disabled={busy}
        >
          <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
          Try again
        </button>
        <button
          type="button"
          className={styles.acceptBtn}
          onClick={onAccept}
          disabled={busy}
        >
          <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />
          {busy ? 'Applying…' : `Apply to ${targetLabel}`}
        </button>
      </footer>
    </section>
  );
};
