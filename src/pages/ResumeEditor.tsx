/**
 * ResumeEditor — full-page Editor Mode for the Resume Optimization Studio.
 *
 * Hosts the split-screen resume editor (structured forms on the left, live
 * A4-style preview on the right) as a dedicated route below the App Shell.
 *
 * Edits live in React state and are serialised to localStorage on save so they
 * survive navigation back to the Optimise analysis page. The Supabase schema is
 * untouched.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useResumes } from '../lib/resume/useResumes';
import { computeATSReadiness } from '../lib/resume/atsLogic';
import { parseRawTextToStructured, serializeStructuredResume } from '../lib/resume/parseResume';
import { exportResumePdf } from '../lib/resume/pdfExport';
import { fetchResumeFile } from '../lib/resume/fetchResumeFile';
import { updateResumeContent } from '../lib/resumes';
import { extractResumeText } from '../lib/extractResumeText';
import {
  clearPendingAiRewrite,
  readEditorJobContext,
  readPendingAiRewrite,
  splitTextToBullets,
} from '../lib/ai';
import type { EditorJobContext, PendingAiRewrite } from '../lib/ai';
import type { ResumeData } from '../lib/resume/resumeModel';
import type { StructuredResume, ResumeExperience, ResumeProject, ResumeEducation } from '../types/resume';
import { ResumeEditorLayout } from '../components/resume/ResumeEditorLayout';
import { useMediaQuery } from '../components/ui/useMediaQuery';
import { useToast } from '../components/ui';
import styles from './ResumeEditor.module.css';

type PreviewMode = 'original' | 'optimised';

export const ResumeEditor: React.FC = () => {
  const navigate = useNavigate();
  const { jobId } = useParams();
  const [searchParams] = useSearchParams();
  const resumeId = searchParams.get('resumeId');
  const isMobile = useMediaQuery('(max-width: 640px)');
  const { show: showToast } = useToast();

  const { readyResumes } = useResumes();
  const selectedResume = readyResumes.find((r) => r.id === resumeId);

  // Read the source text persisted by OptimiseModal when the user clicked
  // "Fix →" or "Edit in Editor Mode".
  const [sourceText, setSourceText] = useState<string>('');
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);

  // Editor state — the structured resume being edited.
  const [editorData, setEditorData] = useState<StructuredResume | null>(null);

  // Job context handed over by the Optimise modal — powers the AI rewrite
  // actions and the skills suggestions. Null when the editor is opened alone.
  const [jobContext, setJobContext] = useState<EditorJobContext | null>(null);

  // A rewrite staged from the Optimise modal, applied after parsing. The ref
  // survives the automatic re-read path, which parses the text a second time.
  const pendingRewriteRef = useRef<PendingAiRewrite | null>(null);

  // Preview mode: 'original' shows the uploaded file exactly; 'optimised' shows
  // the structured editor output as typeset text.
  const [previewMode, setPreviewMode] = useState<PreviewMode>('original');

  // Score trend tracking - record ATS score changes as user edits
  const [scoreHistory, setScoreHistory] = useState<Array<{ score: number; time: number }>>([]);
  const scoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScoreRef = useRef<number>(0);

  /**
   * Apply a rewrite staged by the Optimise modal to a freshly parsed resume.
   * Targets are index-based because parser ids are regenerated per parse.
   */
  const applyPendingRewrite = useCallback((parsed: StructuredResume) => {
    const pending = pendingRewriteRef.current;
    if (!pending) return;
    if (pending.target.kind === 'summary') {
      parsed.summary = pending.text.replace(/\s+/g, ' ').trim();
      return;
    }
    const list = pending.target.kind === 'experience' ? parsed.experience : parsed.projects;
    const entry = list[pending.target.index];
    if (entry) entry.bullets = splitTextToBullets(pending.text);
  }, []);

  /**
   * Re-run extraction + structured parsing from the stored file — e.g. for
   * resumes stored with flattened text before the geometry-aware fix. Updates
   * only the extracted text + parsed data of that resume row.
   */
  const handleReRead = useCallback(async () => {
    if (!selectedResume) return;
    try {
      const buffer = await fetchResumeFile(selectedResume.file_path);
      const file = new File([buffer], selectedResume.file_name, {
        type: selectedResume.mime_type ?? 'application/pdf',
      });
      const text = await extractResumeText(file);
      const parsed = parseRawTextToStructured(text);
      const hadPendingRewrite = pendingRewriteRef.current !== null;
      applyPendingRewrite(parsed);
      setSourceText(text);
      setEditorData(parsed);
      const updated = await updateResumeContent(selectedResume.user_id, selectedResume.id, text, parsed);
      if (updated !== 1) {
        // Row count check — local state is already refreshed from the fresh parse.
      }
      if (hadPendingRewrite) {
        pendingRewriteRef.current = null;
        clearPendingAiRewrite(selectedResume.id);
      }
      const sectionCount =
        parsed.experience.length +
        parsed.projects.length +
        parsed.education.length +
        (parsed.skills.length > 0 ? 1 : 0) +
        (parsed.certifications.length > 0 ? 1 : 0) +
        (parsed.summary.length > 0 ? 1 : 0);
      showToast({
        title: 'Resume re-read',
        description: `${sectionCount} section(s) found`,
        variant: 'success',
      });
    } catch {
      showToast({
        title: 'Re-read failed',
        description: 'Unable to re-extract this resume.',
        variant: 'danger',
      });
    }
  }, [selectedResume, showToast, applyPendingRewrite]);

  useEffect(() => {
    if (!selectedResume || editorData) return;
    let stagedSource: string | null = null;
    try {
      stagedSource = localStorage.getItem(`almanet_editor_source_${selectedResume.id}`);
      if (stagedSource) {
        setSourceText(stagedSource);
        localStorage.removeItem(`almanet_editor_source_${selectedResume.id}`);
      }
      const issueId = localStorage.getItem(`almanet_editor_issue_${selectedResume.id}`);
      if (issueId) {
        setActiveIssueId(issueId);
        localStorage.removeItem(`almanet_editor_issue_${selectedResume.id}`);
      }
    } catch {
      // localStorage unavailable — ignore.
    }
    setJobContext(readEditorJobContext(selectedResume.id));
    pendingRewriteRef.current = readPendingAiRewrite(selectedResume.id);

    // Prefer the text the Optimise modal just analysed; fall back to the row.
    const parsed = parseRawTextToStructured(
      stagedSource ?? selectedResume.extracted_text ?? '',
    );
    const parsedRow = selectedResume as unknown as { parsed?: { extractor?: number } };
    const needsReRead = !parsedRow.parsed?.extractor;

    applyPendingRewrite(parsed);
    if (!needsReRead) {
      pendingRewriteRef.current = null;
      clearPendingAiRewrite(selectedResume.id);
    }
    setEditorData(parsed);

    // Auto re-extract when the stored text was produced by the old extractor
    // (no extractor version marker in parsed). The pending rewrite survives in
    // the ref and is applied again to the fresh parse.
    if (needsReRead) {
      void handleReRead();
    }
  }, [selectedResume, editorData, handleReRead, applyPendingRewrite]);

  // ATS issues for the current (unedited) source text — used to surface
  // warnings in the left panel's ATS Issues box.
  const atsReadiness = useMemo(() => {
    if (!sourceText) return null;
    return computeATSReadiness(sourceText);
  }, [sourceText]);

  // ── Score Trend Tracking ──
  // Debounced effect that records when ATS score changes (user typed something)
  useEffect(() => {
    if (!atsReadiness) return;
    
    const newScore = atsReadiness.score;
    if (lastScoreRef.current !== newScore) {
      // Score changed - record it
      setScoreHistory((prev) => {
        const now = Date.now();
        // Only add to history if significantly changed or first time
        const lastEntry = prev[prev.length - 1];
        if (
          lastEntry && 
          Math.abs(newScore - lastEntry.score) < 1 && 
          now - lastEntry.time < 2000  // same score within 2 seconds = same session
        ) {
          return prev; // Don't add duplicate close-in-time scores
        }
        // Add new entry, keeping only last 20
        const next = [...prev, { score: newScore, time: now }];
        if (next.length > 20) return next.slice(-20);
        return next;
      });
      lastScoreRef.current = newScore;
    }
  }, [atsReadiness]);

  // Clear old scores when resume changes
  useEffect(() => {
    if (selectedResume?.id) {
      lastScoreRef.current = 0;
    }
  }, [selectedResume?.id]);

  const handleEditorChange = useCallback((next: StructuredResume) => {
    setEditorData(next);
  }, []);

  const handleEditorSave = useCallback(() => {
    if (!editorData || !selectedResume || !jobId) return;
    const serialized = serializeStructuredResume(editorData);
    try {
      localStorage.setItem(`almanet_editor_edited_${selectedResume.id}`, serialized);
    } catch {
      // localStorage unavailable — ignore.
    }
    navigate(`/jobs/${jobId}/optimise`);
  }, [editorData, selectedResume, jobId, navigate]);

  const handleEditorExport = useCallback(() => {
    if (!editorData) return;
    const resumeData: ResumeData = {
      name: editorData.personalInfo.name,
      headline: '',
      contact: editorData.personalInfo.links,
      summary: editorData.summary,
      experience: editorData.experience.map((e: ResumeExperience) => ({
        id: e.id,
        title: e.title,
        company: e.company,
        location: '',
        employmentType: '',
        startDate: '',
        endDate: e.dates,
        techStack: [],
        bullets: e.bullets,
      })),
      projects: editorData.projects.map((p: ResumeProject) => ({
        id: p.id,
        title: p.title,
        techStack: p.tech ? [p.tech] : [],
        bullets: p.bullets,
      })),
      education: editorData.education.map((e: ResumeEducation) => ({
        id: e.id,
        school: e.institution,
        degree: e.degree,
        dates: e.dates,
        details: e.details ? [e.details] : [],
      })),
      skills: editorData.skills,
      certifications: editorData.certifications,
    };
    exportResumePdf(resumeData);
  }, [editorData]);

  const editorHasChanges = useMemo(() => {
    if (!editorData || !selectedResume) return false;
    const original = sourceText ? sourceText : selectedResume.extracted_text ?? '';
    return serializeStructuredResume(editorData).trim() !== original.trim();
  }, [editorData, selectedResume, sourceText]);

  const handleBack = useCallback(() => {
    if (!jobId) return;
    navigate(`/jobs/${jobId}/optimise`);
  }, [jobId, navigate]);

  if (!selectedResume || !editorData || !jobId) {
    return (
      <div className={styles.page}>
        <div className={styles.loading}>
          <p>Loading editor…</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <ResumeEditorLayout
        data={editorData}
        onChange={handleEditorChange}
        issues={atsReadiness?.issues ?? []}
        activeIssueId={activeIssueId}
        missingKeywords={jobContext?.keywords ?? []}
        jobDescription={jobContext?.description ?? ''}
        onIssueClick={setActiveIssueId}
        isMobile={isMobile}
        resumeName={selectedResume.file_name ?? 'Resume'}
        filePath={selectedResume.file_path}
        mimeType={selectedResume.mime_type}
        hasChanges={editorHasChanges}
        onBack={handleBack}
        onClose={handleBack}
        onSave={handleEditorSave}
        onExportPdf={handleEditorExport}
        parseConfidence={editorData.parseConfidence}
        parseWarnings={editorData.warnings}
        unclassified={editorData.unclassified}
        onReRead={handleReRead}
        previewMode={previewMode}
        setPreviewMode={setPreviewMode}
      />
    </div>
  );
};

export default ResumeEditor;
