/**
 * AIChatPanel — collapsible side AI assistant inside Editor Mode.
 *
 * Aware of the current job description, StructuredResume, and active ATS
 * issues. Offers quick prompt chips and, when it proposes a field edit,
 * surfaces an "Apply to [Section]" button that opens a Before/After diff
 * before applying.
 *
 * All AI calls route through the existing `improveResumeText` (Supabase Edge
 * Function in production, local FreeLLMAPI router via Vite proxy in dev).
 * Never logs resume text, prompts, or responses containing PII.
 */

import React, { useCallback, useRef, useState } from 'react';
import { ArrowLeft, Send, Sparkles, Trash2 } from 'lucide-react';
import type { AiMode } from '../../lib/ai';
import { generateBulletHints, improveResumeText } from '../../lib/ai';
import type { StructuredResume } from '../../types/resume';
import type { ATSIssueDetail } from '../../lib/resume/atsEngine';
import { Button } from '../ui';
import { cx } from '../ui/internal';
import { AIDiffCard } from './AIDiffCard';
import styles from './AIChatPanel.module.css';

interface AIChatPanelProps {
  /** Whether the panel is open. */
  open: boolean;
  /** Close the panel. */
  onClose: () => void;
  /** Current structured resume. */
  resume: StructuredResume;
  /** Apply a field edit to the resume. */
  onFieldChange: (path: string, value: string) => void;
  /** Current job description (for keyword alignment context). */
  jobDescription?: string;
  /** Missing keywords from the ATS analysis. */
  missingKeywords?: string[];
  /** Active ATS issues for context. */
  atsIssues?: ATSIssueDetail[];
  /** Whether an AI request is in flight. */
  busy?: boolean;
}

const QUICK_CHIPS = [
  { label: 'Rewrite Experience #1 for this JD', target: 'experience-0' as const, mode: 'align-keywords' as AiMode },
  { label: 'Suggest tighter summary', target: 'summary' as const, mode: 'tighten' as AiMode },
  { label: 'Add impact/metrics to bullets', target: 'bullets' as const, mode: 'add-impact' as AiMode },
  { label: 'Explain missing must-have keywords', target: 'keywords' as const, mode: 'align-keywords' as AiMode },
] as const;

export const AIChatPanel: React.FC<AIChatPanelProps> = ({
  open,
  onClose,
  resume,
  onFieldChange,
  jobDescription,
  missingKeywords = [],
  atsIssues = [],
  busy = false,
}) => {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [diff, setDiff] = useState<{
    before: string;
    after: string;
    targetLabel: string;
    mode: AiMode;
  } | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const addAssistant = useCallback((text: string) => {
    setMessages((prev) => [...prev, { role: 'assistant', text }]);
  }, []);

  const handleSend = useCallback(async () => {
    const value = input.trim();
    if (!value) return;
    setMessages((prev) => [...prev, { role: 'user', text: value }]);
    setInput('');

    // Deterministic, offline-capable hints for common requests.
    const lower = value.toLowerCase();
    if (/bullet|impact|metric/.test(lower)) {
      const hints = resume.experience.flatMap((e, i) =>
        e.bullets.map((b, j) => `Experience #${i + 1} bullet ${j + 1}: ${b}`),
      );
      const hintText = hints.length
        ? 'Deterministic hints (no AI needed):\n' + hints.slice(0, 5).map((h) => `• ${h}`).join('\n')
        : 'No experience bullets found yet. Add some in the editor first.';
      addAssistant(hintText);
      return;
    }

    // For section rewrite requests, route through improveResumeText.
    const chip = QUICK_CHIPS.find((c) => value.toLowerCase().includes(c.label.toLowerCase().slice(0, 20)));
    if (chip) {
      let sourceText = '';
      let targetLabel = '';
      if (chip.target === 'summary') {
        sourceText = resume.summary;
        targetLabel = 'Summary';
      } else if (chip.target.startsWith('experience-')) {
        const idx = Number(chip.target.split('-')[1]);
        const e = resume.experience[idx];
        sourceText = e.bullets.join('\n');
        targetLabel = `Experience #${idx + 1}`;
      } else if (chip.target === 'bullets') {
        const first = resume.experience[0];
        sourceText = first?.bullets.join('\n') ?? '';
        targetLabel = 'Experience bullets';
      }

      try {
        const result = await improveResumeText(sourceText, missingKeywords, jobDescription ?? '', chip.mode);
        if (result.error) {
          addAssistant(`AI couldn't rewrite: ${result.error}`);
        } else if (result.changed) {
          setDiff({ before: sourceText, after: result.text, targetLabel, mode: chip.mode });
          addAssistant(`Here's a rewrite for ${targetLabel}. Review and apply below.`);
        } else {
          addAssistant('AI kept the text as it is — no changes suggested.');
        }
      } catch {
        addAssistant('AI is unavailable right now. Try again later.');
      }
      return;
    }

    // Generic fallback: suggest using quick chips or deterministic hints.
    addAssistant(
      'I can help rewrite specific sections. Try a quick chip above, or ask about a specific bullet. ' +
      'If no AI backend is reachable, rule-based hints are still available.',
    );
  }, [input, resume, missingKeywords, jobDescription, busy]);

  const handleApplyDiff = useCallback(() => {
    if (!diff) return;
    // Apply to the first matching field path based on target label.
    let path = '';
    if (diff.targetLabel === 'Summary') {
      path = 'summary';
    } else if (diff.targetLabel.startsWith('Experience #')) {
      const idx = Number(diff.targetLabel.split('#')[1]) - 1;
      path = `experience.${idx}.bullets.0`;
    } else if (diff.targetLabel === 'Experience bullets') {
      path = `experience.0.bullets.0`;
    }
    if (path) {
      onFieldChange(path, diff.after);
    }
    setDiff(null);
  }, [diff, onFieldChange]);

  const atsIssueText = atsIssues.length
    ? '\n\nActive ATS issues:\n' + atsIssues.map((i) => `• ${i.message}`).join('\n')
    : '';

  return (
    <aside className={cx(sidebar.root, open && sidebar.open)} aria-label="AI assistant">
      <button
        type="button"
        className={sidebar.toggle}
        onClick={onClose}
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
      >
        {open ? (
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className={sidebar.content}>
          <header className={sidebar.header}>
            <h3 className={sidebar.title}>AI Assistant</h3>
            <button
              type="button"
              className={sidebar.clearBtn}
              onClick={() => {
                setMessages([]);
                setDiff(null);
              }}
              aria-label="Clear chat"
            >
              <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </header>

          <div className={sidebar.messages}>
            {messages.map((m, i) => (
              <div
                key={i}
                className={cx(sidebar.message, m.role === 'user' && sidebar.messageUser)}
              >
                {m.role === 'user' ? <span className={sidebar.userLabel}>You:</span> : null}
                <span className={sidebar.bubble}>{m.text}</span>
                {atsIssueText && i === messages.length - 1 && m.role === 'assistant' ? (
                  <p className={sidebar.atsNote}>{atsIssueText}</p>
                ) : null}
              </div>
            ))}
            {messages.length === 0 && (
              <p className={sidebar.empty}>
                Ask me to rewrite a section, or pick a quick chip below.
              </p>
            )}
          </div>

          {diff && (
            <AIDiffCard
              before={diff.before}
              after={diff.after}
              targetLabel={diff.targetLabel}
              mode={diff.mode}
              busy={busy}
              onAccept={handleApplyDiff}
              onReject={() => setDiff(null)}
              onTryAgain={() => {
                // Re-trigger the last chip by simulating a send
                void handleSend();
              }}
            />
          )}

          <div className={sidebar.chips}>
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                className={sidebar.chip}
                onClick={() => {
                  setInput(chip.label);
                  void handleSend();
                }}
                disabled={busy}
              >
                <Sparkles size={12} strokeWidth={1.75} aria-hidden="true" />
                {chip.label}
              </button>
            ))}
          </div>

          <div className={sidebar.inputWrap}>
            <textarea
              ref={inputRef}
              className={sidebar.input}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Ask me to rewrite a section…"
              rows={1}
              disabled={busy}
            />
            <button
              type="button"
              className={sidebar.sendBtn}
              onClick={handleSend}
              disabled={busy || !input.trim()}
            >
              <Send size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <p className={sidebar.hint}>
            No AI backend reachable? Rule-based hints are still active.{' '}
            {busy ? 'AI is working…' : ''}
          </p>
        </div>
      )}
    </aside>
  );
};
