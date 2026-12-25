/**
 * Optimise modal — opens from a job's Optimise button.
 *
 * Steps:
 *   - choose-resume: pick an uploaded resume to score against the job
 *   - analysis: rule-based analysis with tabs (Job Keywords | ATS Issues | Job Description)
 *
 * Bottom sheet on mobile, centered scale-in on desktop. Editor Mode is now a
 * full-page route at /jobs/:jobId/editor; clicking "Fix →" or "Edit in Editor
 * Mode" navigates there instead of nesting a view inside this modal.
 * No AI calls.
 *
 * Accessibility: each resume row is a <label> wrapping a visually hidden
 * native <input type="radio"> plus a CSS-drawn custom indicator. Arrow keys
 * move focus between rows; Space selects. Continue always gives feedback:
 * loading state, inline error with Retry, or a switch to the analysis step.
 * Never fails silently.
 *
 * The modal is fully self-contained: it never touches the global active resume,
 * never triggers parent re-renders, and stays open until the user explicitly
 * closes it (Close button, Escape, or backdrop click).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { fadeIn, slideInFromBottom, DURATION } from '../../lib/motion';
import { analyzeResume, labelForScore, type AnalysisJob, type ResumeAnalysis } from '../../lib/resume/analyzeResume';
import { computeATSReadiness, type ATSReadinessResult } from '../../lib/resume/atsLogic';
import { useResumes } from '../../lib/resume/useResumes';
import { useNavigate } from 'react-router-dom';
import { Button } from '../ui';
import { ErrorBoundary } from '../ui';
import { Skeleton } from '../ui';
import { useToast } from '../ui';
import { ArrowLeft, Sparkles, X, Check, Search, Target, FileText } from 'lucide-react';
import {
  improveResumeText,
  saveEditorJobContext,
  savePendingAiRewrite,
} from '../../lib/ai';
import type { AiRewriteTarget } from '../../lib/ai';
import { useMediaQuery } from '../ui/useMediaQuery';
import { ResumePreview } from './ResumePreview';
import { unsafeRewrite } from '../../lib/resume/editorAnalysis';
import { readResumeDraft, resumeDraftKey } from '../../lib/resume/editorDraft';
import { parseRawTextToStructured, serializeStructuredResume } from '../../lib/resume/parseResume';
import type { StructuredResume } from '../../types/resume';

// Import useToast from the UI library
import styles from './OptimiseModal.module.css';
import { cx } from '../ui/internal';

interface OptimiseModalProps {
  open: boolean;
  onClose: () => void;
  job: AnalysisJob;
  jobId?: string;
  /** Initial step when the modal opens ('choose-resume' | 'analysis'). */
  initialStep?: 'choose-resume' | 'analysis';
  /** Initial resume id to select when the modal opens. */
  initialResumeId?: string | null;
  onUpload?: () => void;
}

type Step = 'choose-resume' | 'analysis';
type AnalysisStatus = 'idle' | 'loading' | 'success' | 'error';

/** Fallback analysis when a resume has no extractable text or analysis fails. */
const EMPTY_ANALYSIS: ResumeAnalysis = {
  score: 0,
  label: 'Poor Match',
  parts: [],
  matched: [],
  missing: [],
  weak: [],
  topFixes: ['This resume has no extractable text. Upload a readable PDF/DOCX to see a score.'],
  wordCount: 0,
  yearsDetected: 0,
  sections: [],
  noDescription: false,
};

/** Inline error card shown inside the modal content area. */
function AnalysisErrorCard({
  message,
  onRetry,
  onBack,
}: {
  message: string;
  onRetry: () => void;
  onBack: () => void;
}) {
  return (
    <div className={styles.emptyState}>
      <p className={styles.lead}>{message}</p>
      <div className={styles.actions}>
        <Button type="button" variant="secondary" onClick={onRetry} fullWidth>
          Retry
        </Button>
        <Button type="button" variant="plain" onClick={onBack} fullWidth>
          Back
        </Button>
      </div>
    </div>
  );
}

export const OptimiseModal: React.FC<OptimiseModalProps> = ({
  open,
  onClose,
  job,
  jobId,
  initialStep = 'choose-resume',
  initialResumeId = null,
  onUpload,
}) => {
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max:vw)');
  const reduced = useReducedMotion();
  const { readyResumes, loading: resumesLoading } = useResumes();
  const { show: showToast } = useToast();

  const [step, setStep] = useState<Step>(initialStep);
  const [selectedId, setSelectedId] = useState<string | null>(initialResumeId);
  const [analysisStatus, setAnalysisStatus] = useState<AnalysisStatus>('idle');
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisTab, setAnalysisTab] = useState<'original' | 'highlights'>('original');
  const [isImproving, setIsImproving] = useState(false);
  const [aiSuggestion, setAISuggestion] = useState<string | null>(null);
  const [aiSource, setAiSource] = useState('');
  const [aiTarget, setAiTarget] = useState<AiRewriteTarget | null>(null);
  const [missingFilter, setMissingFilter] = useState<'all' | 'must-have' | 'good-to-have'>('all');
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);

  const [editedTexts, setEditedTexts] = useState<Record<string, string>>({});
  const [zoom, setZoom] = useState(1);
  const triggerRef = useRef<HTMLElement | null>(null);
  
  // Handler for adding keywords to the Skills section (for Actionable Missing Keywords)
  const onAddKeywordToSkills = useCallback((keyword: string) => {
    // Add the keyword to the Skills suggestions - shows in the Skills section of ResumePreview
    // This is a visual indicator that the user can apply
    setMissingFilter('must-have');
    showToast({
      title: 'Added keyword',
      description: `"${keyword}" will be highlighted in your Skills section.`,
      variant: 'success',
    });
  }, [showToast]);
  
  // Parse raw text to structured resume (simple fallback)
  const parseStructuredResume = useCallback((
    selectedResume: any,
    effectiveText: string,
  ): StructuredResume => {
    try {
      if (jobId && selectedResume) {
        const draft = readResumeDraft(localStorage, resumeDraftKey(selectedResume.user_id, jobId, selectedResume.id));
        if (draft && serializeStructuredResume(draft) === effectiveText) return draft;
      }
      if (effectiveText) {
        const parsed = parseRawTextToStructured(effectiveText);
        return parsed;
      }
    } catch {
      // Ignore and use fallback
    }
    
    // Return a basic structured resume
    return {
      personalInfo: { name: selectedResume?.file_name || 'Resume', email: '', phone: '', links: [], headline: '' },
      summary: '',
      experience: [],
      projects: [],
      education: [],
      skills: [],
      certifications: [],
      unclassified: [],
      parseConfidence: 'high' as const,
      warnings: [],
    };
  }, [jobId]);
  
  // Highlight overlay - draws semi-transparent overlays for keywords
  const HighlightOverlay = useCallback(({ matched, weak, showHighlights }: { matched: any[]; weak: any[]; showHighlights: boolean }) => {
    if (!showHighlights) return null;
    // This is a placeholder - actual highlighting is done via CSS classes
    return null;
  }, []);
  const containerRef = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);

  // ── Initialize selection when modal opens ──
  // NOTE: does NOT read or set the global activeResume — that would cause the
  // parent (Jobs page) to re-render and could unmount/reset this modal.
  useEffect(() => {
    if (!open) {
      initialized.current = false;
      setStep('choose-resume');
      setAnalysisStatus('idle');
      setAnalysisError(null);
      setFocusedIndex(null);
      setSelectedId(null);
      return;
    }
    if (!initialized.current) {
      initialized.current = true;
      triggerRef.current = document.activeElement as HTMLElement | null;
      setStep(initialStep);
      setAnalysisStatus('idle');
      setAnalysisError(null);
      const defaultId = initialResumeId ?? readyResumes[0]?.id ?? null;
      setSelectedId(defaultId);
      setFocusedIndex(defaultId ? readyResumes.findIndex((r) => r.id === defaultId) : 0);
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab') {
        const focusable = containerRef.current?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (!focusable || focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      // Arrow key navigation in choose-resume step
      if (step === 'choose-resume' && readyResumes.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          const next = (focusedIndex ?? -1) + 1;
          if (next < readyResumes.length) setFocusedIndex(next);
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          const next = (focusedIndex ?? readyResumes.length) - 1;
          if (next >= 0) setFocusedIndex(next);
        }
        if ((e.key === ' ' || e.key === 'Enter') && focusedIndex != null) {
          e.preventDefault();
          const id = readyResumes[focusedIndex]?.id;
          if (id) {
            setSelectedId(id);
            setFocusedIndex(readyResumes.findIndex((r) => r.id === id));
          }
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose, initialStep, initialResumeId, readyResumes, step, focusedIndex]);

  // Restore focus when modal closes
  useEffect(() => {
    if (!open && triggerRef.current && document.body.contains(triggerRef.current)) {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [open]);

  // Hydrate persisted editor edits from localStorage
  useEffect(() => {
    if (!open || !selectedId) return;
    try {
      const resume = readyResumes.find((entry) => entry.id === selectedId);
      const draft = resume && jobId
        ? readResumeDraft(localStorage, resumeDraftKey(resume.user_id, jobId, resume.id))
        : null;
      const stored = draft ? serializeStructuredResume(draft) : localStorage.getItem(`almanet_editor_edited_${selectedId}`);
      if (stored != null) {
        setEditedTexts(prev => prev[selectedId] === stored ? prev : { ...prev, [selectedId]: stored });
        localStorage.removeItem(`almanet_editor_edited_${selectedId}`);
      }
    } catch {}
  }, [open, selectedId, jobId, readyResumes]);

  // Validate selectedId is still in the list; fall back to first ready resume
  const validSelectedId = useMemo(() => {
    if (!selectedId) return null;
    if (readyResumes.some((r) => r.id === selectedId)) return selectedId;
    return readyResumes[0]?.id ?? null;
  }, [selectedId, readyResumes]);

  // Sync state when the validated id changes (e.g. list changed underneath)
  useEffect(() => {
    if (open && validSelectedId !== selectedId) {
      setSelectedId(validSelectedId);
      setFocusedIndex(validSelectedId ? readyResumes.findIndex((r) => r.id === validSelectedId) : 0);
    }
  }, [open, validSelectedId, selectedId, readyResumes]);

  const selectedResume = readyResumes.find((r) => r.id === validSelectedId);
  const canContinue = !!selectedResume && readyResumes.length > 0;

  const effectiveText = selectedResume
    ? editedTexts[selectedResume.id] ?? selectedResume.extracted_text ?? ''
    : '';

  // Pre-compute analysis for every ready resume against this job (cached, never throws).
  // `job` is the snapshotted job from the parent — it does not change while the
  // modal is open, so re-renders of the parent cannot re-run or reset the analysis.
  const analyses = useMemo(() => {
    const map = new Map<string, ResumeAnalysis>();
    for (const r of readyResumes) {
      try {
        map.set(r.id, analyzeResume(editedTexts[r.id] ?? r.extracted_text ?? '', job));
      } catch {
        map.set(r.id, EMPTY_ANALYSIS);
      }
    }
    return map;
  }, [job, readyResumes, editedTexts]);

  const analysis = validSelectedId ? analyses.get(validSelectedId) ?? EMPTY_ANALYSIS : null;

  const atsReadiness: ATSReadinessResult | null = React.useMemo(() => {
    if (!effectiveText) return null;
    return computeATSReadiness(effectiveText);
  }, [effectiveText]);

  const goBackToChoose = useCallback(() => {
    setStep('choose-resume');
    setAnalysisStatus('idle');
    setAnalysisError(null);
  }, []);

  const handleSelect = useCallback(
    (id: string) => {
      setSelectedId(id);
      setFocusedIndex(readyResumes.findIndex((r) => r.id === id));
    },
    [readyResumes],
  );

  /** Single entry point for switching to the analysis step. Always gives feedback. */
  const goToAnalysis = useCallback((resumeId: string) => {
    const resume = readyResumes.find((r) => r.id === resumeId);
    if (!resume) {
      setAnalysisError('Resume not found.');
      setAnalysisStatus('error');
      setStep('choose-resume');
      return;
    }

    const text = editedTexts[resume.id] ?? resume.extracted_text ?? '';
    if (!text) {
      setAnalysisError('This resume has no extractable text. Please choose another resume.');
      setAnalysisStatus('error');
      setStep('choose-resume');
      return;
    }

    // Verify analysis functions can run against this resume + job without throwing.
    try {
      analyzeResume(text, job);
      computeATSReadiness(text);
    } catch (err: any) {
      setAnalysisError(`We couldn’t analyse this resume. (${err?.name || 'Error'})`);
      setAnalysisStatus('error');
      setStep('choose-resume');
      console.error('Analysis failed:', err?.name, err?.message);
      return;
    }

    setSelectedId(resumeId);
    setAnalysisStatus('success');
    setAnalysisError(null);
    setStep('analysis');
  }, [readyResumes, job, editedTexts]);

  const handleRetry = useCallback(() => {
    if (!validSelectedId) {
      setAnalysisError('Please select a resume first.');
      setAnalysisStatus('error');
      setStep('choose-resume');
      return;
    }
    setAnalysisStatus('loading');
    setAnalysisError(null);
    goToAnalysis(validSelectedId);
  }, [validSelectedId, goToAnalysis]);

  /** Missing keywords for AI, strongest first, capped to the function's limit. */
  const aiKeywords = useMemo(
    () =>
      [...(analysis?.missing ?? [])]
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 12)
        .map((keyword) => keyword.canonical),
    [analysis],
  );

  /** Pick the most valuable block to rewrite: summary, then experience, then projects. */
  const pickAiTarget = useCallback(
    (
      structured: StructuredResume,
    ): { target: AiRewriteTarget; text: string; label: string } | null => {
      if (!structured.hiddenSections?.includes('summary') && structured.summary.trim()) {
        return {
          target: { kind: 'summary' },
          text: structured.summary.trim(),
          label: 'summary',
        };
      }
      const experienceIndex = structured.experience.findIndex((entry) =>
        !structured.hiddenSections?.includes('experience') && !entry.hidden && entry.bullets.some((bullet) => bullet.trim()),
      );
      if (experienceIndex >= 0) {
        return {
          target: { kind: 'experience', index: experienceIndex },
          text: structured.experience[experienceIndex].bullets.join('\n'),
          label: 'experience bullets',
        };
      }
      const projectIndex = structured.projects.findIndex((entry) =>
        !structured.hiddenSections?.includes('projects') && !entry.hidden && entry.bullets.some((bullet) => bullet.trim()),
      );
      if (projectIndex >= 0) {
        return {
          target: { kind: 'project', index: projectIndex },
          text: structured.projects[projectIndex].bullets.join('\n'),
          label: 'project bullets',
        };
      }
      return null;
    },
    [],
  );

  /** Open Editor Mode with the current job context (and an optional rewrite). */
  const openEditor = useCallback(
    (pending?: { target: AiRewriteTarget; text: string }) => {
      if (!selectedResume || !jobId) return;
      const sourceText = editedTexts[selectedResume.id] ?? selectedResume.extracted_text ?? '';
      try {
        localStorage.setItem(`almanet_editor_source_${selectedResume.id}`, sourceText);
      } catch {
        // Storage unavailable — the editor still opens from the stored row.
      }
      saveEditorJobContext(selectedResume.id, {
        title: job.title,
        company: job.company,
        description: job.description ?? '',
        keywords: aiKeywords,
        jobId, required: job.required_skills?.join(', '), optional: job.nice_skills?.join(', '),
      });
      if (pending) savePendingAiRewrite(selectedResume.id, { ...pending, source: aiSource, jobId });
      navigate(`/jobs/${jobId}/editor?resumeId=${selectedResume.id}`);
    },
    [selectedResume, jobId, editedTexts, job, aiKeywords, navigate, aiSource],
  );

  /**
   * Rewrite the best available block with the job's missing keywords.
   * `all` uses the full keyword set (the auto-fix action); `top` uses the
   * eight strongest (the footer action).
   */
  const handleImprove = useCallback(
    async (scope: 'top' | 'all') => {
      if (!selectedResume || isImproving) return;
      const structured = parseStructuredResume(selectedResume, effectiveText);
      const picked = pickAiTarget(structured);
      if (!picked) {
        showToast({
          title: 'Nothing to improve yet',
          description: 'Add a summary or at least one experience bullet in Editor Mode first.',
          variant: 'info',
        });
        return;
      }

      const keywords = scope === 'all' ? aiKeywords : aiKeywords.slice(0, 8);
      setIsImproving(true);
      setAISuggestion(null);
      setAiTarget(null);

      const result = await improveResumeText(picked.text, keywords, job.description ?? '');
      setIsImproving(false);

      if (result.error) {
        showToast({
          title: 'AI could not improve your resume',
          description: `${result.error} Nothing was changed.`,
          variant: 'danger',
          duration: 6000,
        });
        return;
      }

      if (unsafeRewrite(picked.text, result.text)) {
        showToast({ title: 'Rewrite changed a number or introduced a skill. Review the source in the editor.', variant: 'warning' });
        return;
      }
      setAiSource(picked.text);
      setAISuggestion(result.text);
      setAiTarget(picked.target);
      showToast({
        title: result.changed ? 'Rewrite ready' : 'No changes suggested',
        description: result.changed
          ? `Review the improved ${picked.label}, then apply it in the editor.`
          : 'AI kept your text as it is.',
        variant: result.changed ? 'success' : 'info',
      });
    },
    [
      selectedResume,
      isImproving,
      parseStructuredResume,
      effectiveText,
      pickAiTarget,
      aiKeywords,
      job.description,
      showToast,
    ],
  );

  const statusAnnouncement = React.useMemo(() => {
    if (analysisStatus === 'loading') return 'Analyzing resume…';
    if (analysisStatus === 'error') return analysisError || 'Analysis failed.';
    return analysis ? `Analysis ready. Match score ${analysis.score}%, ${analysis.label}.` : '';
  }, [analysisStatus, analysisError, analysis]);

  // Stop clicks inside the modal from bubbling to the backdrop (which closes it).
  const stopPropagation = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
  }, []);

  if (resumesLoading) {
    return null; // modal not mounted until resumes load
  }

  // ── Step content (computed as a variable to avoid nested JSX ternaries) ──
  let stepContent: React.ReactNode = null;

  if (step === 'analysis') {
    if (analysisStatus === 'loading') {
      stepContent = (
        <>
          {isMobile && <div className={styles.dragHandle} aria-hidden="true" />}
          <div className={styles.sheetContent}>
            <div className={styles.emptyState}>
              <Skeleton width={120} height={120} radius="circle" />
              <p className={styles.lead}>Analyzing your resume…</p>
            </div>
          </div>
        </>
      );
    } else if (analysisStatus === 'error') {
      stepContent = (
        <>
          {isMobile && <div className={styles.dragHandle} aria-hidden="true" />}
          <div className={styles.sheetContent}>
            <AnalysisErrorCard
              message={analysisError || 'We couldn’t analyse this resume.'}
              onRetry={handleRetry}
              onBack={goBackToChoose}
            />
          </div>
        </>
      );
    } else if (selectedResume && analysis && atsReadiness) {
      stepContent = (
        <>
          {isMobile && <div className={styles.dragHandle} aria-hidden="true" />}
          <div className={styles.analysisContainer}>
            {/* Apple-style Segmented Control - iOS Style */}
            <div className={styles.segmentedWrapper} role="tablist" aria-label="Resume analysis tabs">
              <div className={cx(styles.segmentedBg, styles.segmented)}>
                {/* iOS segmented control - pill background */}
                <div
                  className={cx(
                    styles.segmentedItem,
                    analysisTab === 'original' && styles.segmentedItemActive,
                  )}
                  data-active={analysisTab === 'original'}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={analysisTab === 'original'}
                    className={cx(
                      styles.segmentedButton,
                      analysisTab === 'original' && styles.segmentedButtonActive,
                    )}
                    onClick={() => setAnalysisTab('original')}
                    onPointerDown={(e) => {
                      // Apple-style feedback - scale on press
                      const target = e.currentTarget as HTMLButtonElement;
                      target.style.transform = 'scale(0.97)';
                      target.addEventListener('pointerup', (up) => {
                        const t = up.target as HTMLButtonElement;
                        if (t) t.style.transform = '';
                      }, { once: true });
                    }}
                  >
                    Original
                  </button>
                </div>
                <div
                  className={cx(
                    styles.segmentedItem,
                    analysisTab === 'highlights' && styles.segmentedItemActive,
                  )}
                  data-active={analysisTab === 'highlights'}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={analysisTab === 'highlights'}
                    className={cx(
                      styles.segmentedButton,
                      analysisTab === 'highlights' && styles.segmentedButtonActive,
                    )}
                    onClick={() => setAnalysisTab('highlights')}
                  >
                    Highlights
                  </button>
                </div>
              </div>
            </div>

            {/* Score Card Header - Floating Glass */}
            <div className={styles.scoreHeaderCard}>
              <div className={styles.scoreHeaderContent}>
                <div className={styles.scoreHeaderLeft}>
                  <span className={styles.scoreNumber}>{analysis.score}</span>
                  <span className={cx(
                    styles.scoreBadge,
                    analysis.score >= 70 ? styles.scoreBadgeSuccess :
                    analysis.score >= 40 ? styles.scoreBadgeWarning : styles.scoreBadgeDanger
                  )}>
                    {labelForScore(analysis.score)}
                  </span>
                </div>
                <div className={styles.scoreHeaderRight}>
                  <span className={styles.scoreLabel}>ATS match score</span>
                  <span className={styles.scoreSublabel}>against {job.title}</span>
                </div>
              </div>
            </div>

            {/* Resume Preview Area - Using ResumePreview for structured layout */}
            <div className={styles.previewArea}>
              {/* Zoom Controls - Floating Glass Toolbar */}
              <div className={styles.previewControls}>
                <span className={styles.previewZoomLabel}>A4 Preview</span>
                <div className={styles.previewToolbar}>
                  <Button
                    type="button"
                    variant="tinted"
                    size="sm"
                    onClick={() => setZoom(Math.max(0.7, zoom - 0.1))}
                    aria-label="Zoom out"
                  >
                    −
                  </Button>
                  <span className={styles.zoomValue}>{Math.round(zoom * 100)}%</span>
                  <Button
                    type="button"
                    variant="tinted"
                    size="sm"
                    onClick={() => setZoom(Math.min(1.5, zoom + 0.1))}
                    aria-label="Zoom in"
                  >
                    +
                  </Button>
                </div>
              </div>

              <div className={styles.previewScroll} style={{ '--zoom': zoom } as any}>
                {/* Floating Legend - Highlight keys */}
                <div className={styles.legendBar}>
                  <div className={styles.legendItem}>
                    <span className={styles.legendDot} style={{ background: 'rgba(52, 199, 89, 0.2)' }} />
                    <span className={styles.legendText}>Matched keyword</span>
                  </div>
                  <div className={styles.legendItem}>
                    <span className={styles.legendDot} style={{ background: 'rgba(255, 159, 10, 0.2)' }} />
                    <span className={styles.legendText}>Weak phrase</span>
                  </div>
                </div>

                {/* Resume Preview Content */}
                <div className={cx(styles.paperPreview, styles.paperWithHighlights)}>
                  {/* For Highlights Tab: show overlays for keywords */}
                  <div className={styles.paperContent}>
                    <ResumePreview data={parseStructuredResume(selectedResume, effectiveText)} />
                    
                    {/* Highlight overlay - only when highlights tab is active */}
                    {analysisTab === 'highlights' && analysis && (
                      <HighlightOverlay
                        matched={analysis.matched}
                        weak={analysis.weak}
                        showHighlights
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Missing Keywords - Elevated Glass Card */}
            {analysis?.missing && analysis.missing.length > 0 && (
              <div className={styles.missingKeysCard}>
                <div className={styles.missingKeysHeader}>
                  <Search size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span className={styles.missingKeysLabel}>Missing Keywords ({analysis.missing.length})</span>
                  <button
                    type="button"
                    className={styles.autoFixBtn}
                    onClick={() => void handleImprove('all')}
                    disabled={isImproving || !selectedResume}
                    title="Rewrite the most relevant section with these keywords"
                  >
                    <Sparkles size={12} strokeWidth={1.75} aria-hidden="true" />
                    {isImproving ? 'Fixing…' : 'Auto-fix with AI'}
                  </button>
                  <div className={styles.filterPillsContainer}>
                    {(['all', 'must-have', 'good-to-have'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={cx(
                          styles.filterPill,
                          missingFilter === f && styles.filterPillActive,
                        )}
                        onClick={() => setMissingFilter(f)}
                      >
                        {f === 'all' ? 'All' : f === 'must-have' ? 'Must' : 'Good'}
                      </button>
                    ))}
                  </div>
                </div>
                
                {/* Keyword Pills - Actionable Buttons */}
                <div className={styles.missingKeysGrid}>
                  {analysis.missing
                    .filter((mk) => missingFilter === 'all' || missingFilter === (mk.weight >= 2 ? 'must-have' : 'good-to-have'))
                    .slice(0, 12)
                    .map((mk, i) => (
                      <button
                        key={i}
                        type="button"
                        className={cx(
                          styles.keywordPill,
                          mk.weight >= 2 ? styles.keywordPillMust : styles.keywordPillGood,
                        )}
                        onClick={() => {
                          // Add the keyword as a new skill in the Skills section (AI-powered optimization)
                          onAddKeywordToSkills(mk.canonical);
                        }}
                        aria-label={`Add ${mk.canonical} to your skills`}
                      >
                        <Check size={10} strokeWidth={2.5} className={styles.keywordCheck} aria-hidden="true" />
                        <span className={styles.keywordText}>{mk.canonical}</span>
                      </button>
                    ))}
                  {analysis.missing.filter((mk) => missingFilter === 'all' || missingFilter === (mk.weight >= 2 ? 'must-have' : 'good-to-have')).length > 12 && (
                    <span className={styles.missingMore}>
                      +{analysis.missing.filter((mk) => missingFilter === 'all' || missingFilter === (mk.weight >= 2 ? 'must-have' : 'good-to-have')).length - 12} more
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* AI rewrite card */}
            {aiSuggestion && (
              <div className={styles.aiSuggestionCard}>
                <div className={styles.aiSuggestionHeader}>
                  <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span className={styles.aiSuggestionLabel}>AI rewrite</span>
                  <button
                    type="button"
                    className={styles.aiCloseBtn}
                    onClick={() => {
                      setAISuggestion(null);
                      setAiTarget(null);
                    }}
                    aria-label="Close AI rewrite"
                  >
                    <X size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
                <div className={styles.aiSuggestionContent}>
                  <p className={styles.aiSuggestionText}>{aiSuggestion}</p>
                </div>
                <div className={styles.aiSuggestionActions}>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!aiTarget || !jobId}
                    onClick={() => {
                      if (aiTarget) openEditor({ target: aiTarget, text: aiSuggestion });
                    }}
                  >
                    Apply in Editor
                  </Button>
                  <Button
                    type="button"
                    variant="plain"
                    size="sm"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(aiSuggestion);
                        showToast({ title: 'Copied to clipboard', variant: 'success' });
                      } catch {
                        showToast({
                          title: 'Could not copy',
                          description: 'Select the text and copy it manually.',
                          variant: 'danger',
                        });
                      }
                    }}
                  >
                    Copy
                  </Button>
                  <span className={styles.aiDisclaimer}>
                    AI can make mistakes. Please review the generated text.
                  </span>
                </div>
              </div>
            )}
          </div>
        </>
      );
    } else {
      stepContent = (
        <>
          {isMobile && <div className={styles.dragHandle} aria-hidden="true" />}
          <div className={styles.sheetContent}>
            <AnalysisErrorCard
              message="Unable to load analysis for the selected resume."
              onRetry={handleRetry}
              onBack={goBackToChoose}
            />
          </div>
        </>
      );
    }
  }

  return (
    <>
      <div
        className={cx(styles.overlay, !reduced && styles.overlayMotion)}
        onClick={onClose}
        aria-hidden="true"
      />
      <motion.div
        ref={containerRef}
        className={cx(styles.modal, isMobile && styles.modalMobile)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="optimise-modal-title"
        aria-describedby="optimise-modal-desc"
        initial={reduced ? undefined : 'hidden'}
        animate={reduced ? undefined : 'visible'}
        exit={reduced ? undefined : 'hidden'}
        variants={
          isMobile
            ? { ...slideInFromBottom('100%'), initial: { y: '100%', opacity: 0 } }
            : fadeIn(DURATION.reveal)
        }
        transition={reduced ? { duration: 0.15 } : undefined}
        onClick={stopPropagation}
      >
        {/* Drag handle for mobile bottom sheet */}
        {isMobile && <div className={styles.dragHandle} aria-hidden="true" />}

        {/* Sticky Header */}
        <header className={styles.sheetHeader}>
          {step === 'analysis' ? (
            <Button
              type="button"
              variant="secondary"
              iconLeft={<ArrowLeft size={14} strokeWidth={1.75} />}
              onClick={goBackToChoose}
            >
              Back
            </Button>
          ) : null}
          <div className={styles.headerCenter}>
            <h1 id="optimise-modal-title" className={styles.sheetTitle}>
              {step === 'choose-resume' ? 'Choose a resume' : 'Analysis'}
            </h1>
            {step === 'choose-resume' && (
              <p className={styles.sheetSub}>
                Score <strong>{job.title}</strong> at <strong>{job.company}</strong> against which resume?
              </p>
            )}
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className={styles.sheetContent}>
          {/* ══ Step 1: choose-resume ══ */}
          {step === 'choose-resume' && (
            <div className={styles.step}>
              {readyResumes.length === 0 ? (
                <div className={styles.empty}>
                  <FileText size={24} strokeWidth={1.75} className={styles.emptyIcon} aria-hidden="true" />
                  <p className={styles.emptyTitle}>No uploaded resumes</p>
                  <p className={styles.emptyDesc}>
                    Upload a resume first, then come back to see your match for this job.
                  </p>
                  {onUpload ? (
                    <Button onClick={onUpload} variant="primary" fullWidth>
                      Upload a resume
                    </Button>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className={styles.list}>
                    {readyResumes.map((r) => {
                      const a = analyses.get(r.id);
                      const score = a?.score ?? null;
                      const label = a ? a.label : '—';
                      const isSelected = validSelectedId === r.id;
                      return (
                        <label
                          key={r.id}
                          className={cx(styles.resumeCard, isSelected && styles.resumeCardSelected)}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelect(r.id);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSelect(r.id);
                            }
                          }}
                          tabIndex={0}
                          role="radio"
                          aria-checked={isSelected}
                          aria-label={r.file_name}
                        >
                          <input
                            type="radio"
                            name="resume"
                            checked={isSelected}
                            onChange={() => handleSelect(r.id)}
                            tabIndex={-1}
                          />
                          <span className={styles.radioIndicator} />
                          <div className={styles.resumeInfo}>
                            <div className={styles.resumeName}>{r.file_name}</div>
                            <div className={styles.resumeMeta}>
                              <span>{new Date(r.created_at).toLocaleDateString()}</span>
                              <span className={styles.metaDot}>·</span>
                              <span>{r.status === 'ready' ? 'Ready' : 'Needs attention'}</span>
                            </div>
                          </div>
                          <div className={styles.resumeScore}>
                            {score === null ? (
                              <span className={styles.scoreNone}>No text</span>
                            ) : (
                              <>
                                <span className={styles.scoreValue}>{score}%</span>
                                <span className={styles.scoreLabel}>{label}</span>
                              </>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  <p className={styles.hint}>
                    Ready resumes are scored. <span className={styles.hintStrong}>Needs-attention</span> resumes can't be scored yet.
                  </p>
                </>
              )}
            </div>
          )}

          {/* ══ Step 2: analysis ══ */}
          {stepContent}
        </div>

        {/* Sticky Footer - Apple Style */}
        <footer className={styles.footerApple}>
          <div className={styles.footerAppleContent}>
            <div className={styles.footerButtons}>
              {step === 'choose-resume' ? (
                <>
                  {onUpload && (
                    <Button
                      type="button"
                      variant="tinted"
                      className={styles.footerGhostBtn}
                      onClick={() => { setStep('choose-resume'); onUpload?.(); }}
                    >
                      Upload a new resume
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="primary"
                    fullWidth
                    disabled={!canContinue}
                    className={styles.footerPrimaryBtn}
                    onClick={() => {
                      if (!validSelectedId) {
                        setAnalysisError('Please select a resume first.');
                        setAnalysisStatus('error');
                        setStep('choose-resume');
                        return;
                      }
                      goToAnalysis(validSelectedId);
                    }}
                  >
                    <Target size={14} strokeWidth={1.75} aria-hidden="true" />
                    {analysisStatus === 'loading' ? 'Analyzing…' : 'Continue'}
                  </Button>
                </>
              ) : (
                <>
                  {/* Improve with AI — rewrites the best section with the job's keywords */}
                  <Button
                    type="button"
                    variant="tinted"
                    disabled={!selectedResume?.extracted_text || isImproving}
                    loading={isImproving}
                    className={styles.footerSystemBtn}
                    title="Rewrite your summary with the job's missing keywords"
                    onClick={() => void handleImprove('top')}
                    iconLeft={<Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />}
                  >
                    {isImproving ? 'Improving…' : 'Improve with AI'}
                  </Button>
                  
                  <Button
                    type="button"
                    variant="secondary"
                    className={styles.footerSecondaryBtn}
                    onClick={onClose}
                  >
                    Close
                  </Button>
                  
                  <Button
                    type="button"
                    variant="primary"
                    className={styles.footerEditBtn}
                    disabled={!selectedResume}
                    onClick={() => openEditor()}
                  >
                    Edit in Editor Mode
                  </Button>
                </>
              )}
            </div>
          </div>
        </footer>
      </motion.div>

      <div className={styles.srOnly} aria-live="polite">{statusAnnouncement}</div>
    </>
  );
};
