/**
 * ResumeEditorLayout — split-screen Editor Mode for the Optimise modal.
 *
 * Left pane: ATS Issues box + section accordions (forms). Right pane: live
 * typeset A4 preview. On mobile the two panes collapse behind an Editor /
 * Preview segmented toggle.
 *
 * Uses StructuredResume throughout. No AI calls — manual editing only.
 */

import React, { useState } from 'react';
import { ArrowLeft, Download, X } from 'lucide-react';
import type { StructuredResume } from '../../types/resume';
import type { ATSIssue } from '../../lib/resume/atsLogic';
import { Button, SegmentedControl } from '../ui';
import { cx } from '../ui/internal';
import { ResumeEditorSidebar } from './ResumeEditorSidebar';
import { ResumePreview } from './ResumePreview';
import { ResumeOriginalPreview } from './ResumeOriginalPreview';
import styles from './ResumeEditorLayout.module.css';

type PreviewMode = 'original' | 'optimised';

interface ResumeEditorLayoutProps {
  data: StructuredResume;
  onChange: (next: StructuredResume) => void;
  issues: ATSIssue[];
  activeIssueId: string | null;
  missingKeywords: string[];
  /** Job description from the Optimise analysis — AI rewrite context. */
  jobDescription?: string;
  onIssueClick: (issueId: string) => void;
  isMobile: boolean;
  resumeName: string;
  filePath: string;
  mimeType: string | null;
  hasChanges: boolean;
  onBack: () => void;
  onClose: () => void;
  onSave: () => void;
  onExportPdf: () => void;
  /** Parse confidence from the structured parser. */
  parseConfidence?: 'high' | 'medium' | 'low';
  /** Parser warnings to display in the ATS issues box. */
  parseWarnings?: string[];
  /** Unclassified lines the parser couldn't place. */
  unclassified?: string[];
  /** Re-run extraction and parsing from the stored file. */
  onReRead?: () => void;
  /** Current preview mode: 'original' shows the uploaded file; 'optimised' shows structured text. */
  previewMode?: PreviewMode;
  /** Change the preview mode. */
  setPreviewMode?: (mode: PreviewMode) => void;
  /** ATS readiness score (0-100) or null. */
  atsScore?: number | null;
  /** Job-match score (0-100) or null. */
  jobMatchScore?: number | null;
  /** Job-match label, e.g. 'Good Match'. */
  jobMatchLabel?: string | null;
  /** Number of missing job keywords. */
  jobMissingCount?: number;
  /** Resume processing status: 'ready' | 'needs-attention' | 'unknown'. */
  resumeStatus?: string;
}

type MobileView = 'editor' | 'preview';

export const ResumeEditorLayout: React.FC<ResumeEditorLayoutProps> = ({
  data,
  onChange,
  issues,
  activeIssueId,
  missingKeywords,
  jobDescription,
  onIssueClick,
  isMobile,
  resumeName,
  filePath,
  mimeType,
  hasChanges,
  onBack,
  onClose,
  onSave,
  onExportPdf,
  parseConfidence,
  parseWarnings,
  unclassified,
  onReRead,
  previewMode = 'original',
  setPreviewMode,
  atsScore = null,
  jobMatchScore = null,
  jobMatchLabel = null,
  jobMissingCount = 0,
  resumeStatus = 'unknown',
}) => {
  const [mobileView, setMobileView] = useState<MobileView>('editor');

  return (
    <div className={styles.root}>
      {/* ── Header ── */}
      <header className={styles.header}>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          iconLeft={<ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />}
          onClick={onBack}
        >
          Back
        </Button>
        <div className={styles.headerCenter}>
          <h1 id="optimise-modal-title" className={styles.title}>
            Editor Mode
          </h1>
          <p className={styles.subtitle}>{resumeName}</p>
        </div>
        <div className={styles.headerActions}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            iconLeft={<Download size={14} strokeWidth={1.75} aria-hidden="true" />}
            onClick={onExportPdf}
          >
            Export optimised PDF
          </Button>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* ── Score header strip ── */}
      <section className={styles.scoreStrip} aria-label="Resume scores">
        <div className={styles.scoreCard}>
          <span className={styles.scoreLabel}>ATS Readiness</span>
          <span className={styles.scoreValue}>
            {atsScore === null ? '—' : `${atsScore}`}
          </span>
          <span className={styles.scoreNote}>
            {atsScore === null
              ? 'No text yet'
              : atsScore >= 70
                ? 'Strong structure'
                : atsScore >= 40
                  ? 'Fair structure'
                  : 'Needs structural work'}
          </span>
          <span className={styles.scoreIssueCount}>
            {issues.length} issue{issues.length !== 1 ? 's' : ''}
          </span>
        </div>

        {jobMatchScore !== null && jobMatchLabel ? (
          <div className={styles.scoreDivider} aria-hidden="true" />
        ) : null}

        {jobMatchScore !== null && jobMatchLabel ? (
          <div className={styles.scoreCard}>
            <span className={styles.scoreLabel}>Job Match</span>
            <span className={styles.scoreValue}>{jobMatchScore}%</span>
            <span className={styles.scoreNote}>{jobMatchLabel}</span>
            <span className={styles.scoreIssueCount}>
              {jobMissingCount} missing keyword{jobMissingCount !== 1 ? 's' : ''}
            </span>
          </div>
        ) : null}

        {resumeStatus === 'needs-attention' ? (
          <div className={styles.statusBanner}>
            <span className={styles.statusText}>
              This resume needs attention — extractable text wasn’t found. Use “Re-read my
              resume” to re-extract from the uploaded file.
            </span>
          </div>
        ) : null}
      </section>

      {/* ── Mobile Editor / Preview toggle ── */}
      {isMobile && (
        <div className={styles.mobileBar}>
          <SegmentedControl
            options={[
              { value: 'editor', label: 'Editor' },
              { value: 'preview', label: 'Preview' },
            ]}
            value={mobileView}
            onChange={(value) => setMobileView(value as MobileView)}
            aria-label="Editor or preview view"
          />
        </div>
      )}

      {/* ── Split body ── */}
      <div className={cx(styles.body, isMobile && styles.bodyMobile)}>
        <div
          className={cx(
            styles.editorPane,
            isMobile && mobileView !== 'editor' && styles.paneHidden,
          )}
        >
          <ResumeEditorSidebar
            data={data}
            onChange={onChange}
            issues={issues}
            activeIssueId={activeIssueId}
            missingKeywords={missingKeywords}
            jobDescription={jobDescription}
            onIssueClick={onIssueClick}
            parseConfidence={parseConfidence}
            parseWarnings={parseWarnings}
            unclassified={unclassified}
            onReRead={onReRead}
          />
        </div>
        <div
          className={cx(
            styles.previewPane,
            isMobile && mobileView !== 'preview' && styles.paneHidden,
          )}
        >
          {/* ── Original / Optimised preview toggle ── */}
          <div className={styles.previewModeBar}>
            <SegmentedControl
              options={[
                { value: 'original', label: 'Original' },
                { value: 'optimised', label: 'Optimised' },
              ]}
              value={previewMode}
              onChange={(v) => {
                setPreviewMode?.(v as PreviewMode);
              }}
              aria-label="Resume preview mode"
            />
          </div>
          <p className={styles.previewHint}>
            Original is your upload exactly as it is. Optimised updates as you edit; this is the
            version you export.
          </p>
          <div className={styles.previewContent}>
            {previewMode === 'original' ? (
              <ResumeOriginalPreview
                filePath={filePath}
                fileName={resumeName}
                mimeType={mimeType}
              />
            ) : (
              <ResumePreview data={data} />
            )}
          </div>
        </div>
      </div>

      {/* ── Sticky footer ── */}
      <footer className={styles.footer}>
        <span className={cx(styles.footerHint, hasChanges && styles.footerHintDirty)}>
          {hasChanges ? 'Unsaved changes' : 'Editing — changes appear in the preview instantly'}
        </span>
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={!hasChanges}
          onClick={onSave}
        >
          Save changes
        </Button>
      </footer>
    </div>
  );
};
