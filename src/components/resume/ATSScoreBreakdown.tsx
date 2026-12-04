/**
 * ATSScoreBreakdown — Detailed ATS score breakdown popover for job cards.
 *
 * Shows the 6 weighted score components (as used by analyzeResume) with
 * expandable details. Clicking the score reveals a "Why?" tooltip.
 */

import React, { useCallback, useRef, useState, cloneElement, isValidElement } from 'react';
import { ChevronDown, Download, TrendingDown, TrendingUp } from 'lucide-react';
import { AlertTriangle, CheckCircle2, CircleDot, Info, Star, X } from 'lucide-react';
import type { ResumeAnalysis } from '../../lib/resume/analyzeResume';
import { Button } from '../ui';
import { cx } from '../ui/internal';
import styles from './ATSScoreBreakdown.module.css';

interface ATSScoreTrend {
  score: number;
  time: number;
}

interface ATSScoreBreakdownProps {
  analysis: ResumeAnalysis;
  className?: string;
  /** Optional trigger element to click */
  trigger?: React.ReactNode;
  /** Score trend history - shows how score has changed over time */
  scoreHistory?: ATSScoreTrend[];
}

/** Per-part icons with data-driven colors */
const PART_ICONS: Record<string, React.ElementType> = {
  'Core keyword coverage': CircleDot,
  'Evidence in bullets': CheckCircle2,
  'Role / title fit': Star,
  'Level fit': Info,
  'ATS-friendliness': AlertTriangle,
};

export const ATSScoreBreakdown: React.FC<ATSScoreBreakdownProps> = ({
  analysis,
  className,
  trigger,
  scoreHistory,
}) => {
  const [showExport, setShowExport] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  /** Expanded breakdown rows, keyed by score part name. */
  const [expandedParts, setExpandedParts] = useState<Set<string>>(new Set());
  const buttonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);

  // When no analysis available (showAll), show a generic breakdown template
  const effectiveParts = analysis?.parts ?? [
    { name: 'Core keyword coverage', points: 0, max: 45, note: 'No analysis' },
    { name: 'Evidence in bullets', points: 0, max: 10, note: 'No analysis' },
    { name: 'Role / title fit', points: 0, max: 10, note: 'No analysis' },
    { name: 'Level fit', points: 0, max: 10, note: 'No analysis' },
    { name: 'ATS-friendliness', points: 0, max: 25, note: 'No analysis' },
  ];

  const scoreColor =
    analysis?.score >= 70
      ? 'var(--success)'
      : analysis?.score >= 40
        ? 'var(--warning)'
        : 'var(--danger)';

  const handleTriggerClick = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  // Export breakdown to PDF
  const handleExportPdf = useCallback(() => {
    try {
      // Simple export using the Jobs page's existing export utilities
      // This opens the breakdown in a printable format for users to save
      const win = window.open('', '_blank');
      if (!win) {
        alert('Pop-up blocker detected. Please enable pop-ups to export PDF.');
        return;
      }
      
      // Get the breakdown data and create a text version
      const title = `ATS Score Breakdown - ${analysis?.label || 'No match'} (${analysis?.score || 0}%)`;
      
      let html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>${title}</title>
          <style>
            body { font-family: 'Inter Variable', system-ui, sans-serif; max-width: 800px; margin: 40px auto; padding: 20px; }
            h1 { font-size: 32px; }
            h2 { font-size: 20px; margin-top: 30px; }
            .score { font-size: 60px; font-weight: 700; }
            .item { margin: 10px 0; }
            .kw { display: inline-block; padding: 4px 10px; margin: 4px; background: #f0f0f0; border-radius: 20px; }
            .bar { height: 8px; background: #ddd; border-radius: 4px; }
            .bar div { height: 100%; background: #0071e3; transition: width 0.5s ease; }
            .trend { margin: 20px 0; padding: 12px; background: #e3f2fd; border-radius: 8px; }
            .fix { padding: 8px; margin: 6px 0; background: #fff3e0; border-radius: 8px; }
          </style>
        </head>
        <body>
          <h1>${title}</h1>
          <div class="score">${analysis?.score}%</div>
          <p><strong>${analysis?.label}</strong></p>
      `;
      
      // Add breakdown components
      analysis?.parts.forEach((part: any) => {
        const pct = (part.points / part.max) * 100;
        html += `
          <div class="item">
            <h2>${part.name} - ${part.points}/${part.max} points</h2>
            <div class="bar"><div style="width: ${Math.max(pct, 5)}%;"></div></div>
            <p style="margin: 6px 0; color: #666;">${part.note}</p>
          </div>
        `;
      });
      
      // Add matched keywords
      if (analysis?.matched?.length > 0) {
        html += `
          <h2>Matched Keywords</h2>
          <div style="display: flex; flex-wrap: wrap; gap: 6px;">
            ${analysis.matched.slice(0, 10).map((m: any) => `<span class="kw">${m.canonical}</span>`).join('')}
          </div>
        `;
      }
      
      // Add missing keywords
      if (analysis?.missing?.length > 0) {
        html += `
          <h2>Missing Keywords</h2>
          <div style="display: flex; flex-wrap: wrap; gap: 6px;">
            ${analysis.missing.slice(0, 10).map((m: any) => `<span class="kw" style="background: #fee2e2; color: #991b1b;">${m.canonical}</span>`).join('')}
          </div>
        `;
      }
      
      // Add top fixes
      if (analysis?.topFixes?.length > 0) {
        html += `
          <h2>Priority Fixes</h2>
          ${analysis.topFixes.map((fix: string) => `<div class="fix">${fix}</div>`).join('')}
        `;
      }
      
      // Add trend if available
      if (scoreHistory && scoreHistory.length > 0) {
        const latest = scoreHistory[scoreHistory.length - 1];
        const first = scoreHistory[0];
        const change = latest.score - first.score;
        const trendUp = change > 0;
        const duration = Math.round((latest.time - first.time) / 60000);
        
        html += `
          <h2>Score Trend</h2>
          <div class="trend">
            Score changed by ${trendUp ? '+' : ''}${Math.abs(change)}% 
            over the last ${duration} minutes since you started optimizing.
          </div>
        `;
      }
      
      html += `
        </body>
        </html>
      `;
      
      win.document.write(html);
      win.document.close();
      win.print();
      win.close();
    } catch (err: any) {
      console.error('Export failed:', err);
      alert('PDF export is not available in this environment. Try using Chrome or Firefox to print to PDF.');
    }
  }, [analysis, scoreHistory]);

  // Click outside to close (after 0ms timeout to let button click process)
  React.useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      const handleClickOutside = (e: MouseEvent) => {
        if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
          setIsOpen(false);
        }
      };
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // ── Score Trend Calculation ──
  const trendInfo = React.useMemo(() => {
    if (!scoreHistory || scoreHistory.length < 2) return null;
    
    const latest = scoreHistory[scoreHistory.length - 1];
    const firstInWindow = scoreHistory.slice(0, -1).slice(-5)[0] || null;
    
    if (!firstInWindow) return null;
    
    const diff = latest.score - firstInWindow.score;
    const timeDiff = latest.time - firstInWindow.time;
    const minutes = Math.max(1, Math.round(timeDiff / 60000));
    
    if (diff > 0) {
      return { direction: 'up' as const, diff, minutes };
    } else if (diff < 0) {
      return { direction: 'down' as const, diff: Math.abs(diff), minutes };
    }
    return null;
  }, [scoreHistory]);

  return (
    <div className={cx(styles.root, className)} ref={triggerRef}>
      {/* Trigger Button */}
      {trigger ? (
        isValidElement(trigger) ? (
          cloneElement(trigger as React.ReactElement<Record<string, unknown>>, {
            onClick: (e: React.MouseEvent) => {
              e.stopPropagation();
              handleTriggerClick();
              (trigger.props as { onClick?: () => void }).onClick?.();
            },
          })
        ) : trigger
      ) : (
        <Button
          ref={buttonRef}
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          aria-label={`ATS score breakdown: ${analysis?.score}% ${analysis?.label ?? ''}`}
        >
          <Info size={13} strokeWidth={1.75} aria-hidden="true" />
          ATS {analysis?.score}% <ArrowDropDown size={13} strokeWidth={1.75} />
        </Button>
      )}

      {/* Breakdown Panel (uses a portal-like absolute positioning) */}
      {isOpen && (
        <div className={styles.panel} role="dialog" aria-label="ATS Score Breakdown">
          <button
            type="button"
            className={styles.closeBtn}
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
            aria-label="Close breakdown"
          >
            <X size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <div className={styles.panelContent}>
            {/* Overall Summary with Export Button */}
            <div className={styles.overallHeader}>
              <Button
                type="button"
                variant="tinted"
                size="sm"
                iconLeft={<Download size={13} strokeWidth={1.75} />}
                onClick={() => setShowExport(!showExport)}
              >
                {showExport ? 'Hide Export' : 'Export'}
              </Button>
            </div>

            <div className={styles.overallWrap}>
              <div className={styles.overallScore} style={{ color: scoreColor }}>
                <span className={styles.scoreNumber}>{analysis?.score ?? 0}</span>
                <span className={styles.scoreMax}>of 100</span>
              </div>
              <div className={styles.overallLabel} style={{ color: scoreColor }}>
                {analysis?.label ?? 'No match yet'}
              </div>
              {/* Trend Indicator */}
              {trendInfo && (
                <div className={cx(
                  styles.trendIndicator,
                  trendInfo.direction === 'up' && styles.trendUp,
                  trendInfo.direction === 'down' && styles.trendDown,
                )}>
                  {trendInfo.direction === 'up' ? (
                    <TrendingUp size={14} strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <TrendingDown size={14} strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span className={styles.trendValue}>
                    {trendInfo.diff}% {trendInfo.direction === 'up' ? 'up' : 'down'} in {trendInfo.minutes}min
                  </span>
                </div>
              )}
            </div>

            {/* Score History Chart */}
            {scoreHistory && scoreHistory.length > 0 && (
              <div className={styles.scoreHistoryWrap}>
                <h4 className={styles.scoreHistoryTitle}>Score History</h4>
                <div className={styles.scoreHistoryChart}>
                  {scoreHistory.map((entry, i) => (
                    <div key={i} className={styles.historyEntry}>
                      <div className={styles.historyMarker}>
                        {entry.score >= 70 ? '●' : entry.score >= 40 ? '◐' : '○'}
                      </div>
                      <div className={styles.historyBarWrapper}>
                        <div 
                          className={styles.historyBar} 
                          style={{ width: `${Math.max(5, entry.score)}%` }}
                        />
                      </div>
                      <span className={styles.historyValue}>{entry.score}%</span>
                      <span className={styles.historyTime}>
                        {new Date(entry.time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

{/* Breakdown Items with Expandable Details */}
            <ul className={styles.breakdownList}>
              {effectiveParts.map((part) => {
                const Icon = PART_ICONS[part.name] || Info;
                const pct = (part.points / part.max) * 100;
                const isComplete = part.points === part.max;
                const barColor = isComplete
                  ? 'var(--success)'
                  : part.points > 0
                    ? 'var(--accent)'
                    : 'rgba(255 255 255 / 0.2)';
                const isExpanded = expandedParts.has(part.name);

                const toggleExpanded = () =>
                  setExpandedParts((prev) => {
                    const next = new Set(prev);
                    if (next.has(part.name)) next.delete(part.name);
                    else next.add(part.name);
                    return next;
                  });
                
                // Get keywords related to this component
                const getKeywordsForComponent = (partName: string): { keyword: string; found: boolean; detail: string }[] => {
                  const matched = analysis?.matched.filter((m) => 
                    partName.toLowerCase().includes('core') || partName.toLowerCase().includes('keyword') || partName.toLowerCase().includes('coverage')
                  ) ?? [];
                  const evidence = analysis?.matched.filter((m) => m.inBullet) ?? [];
                  
                  if (partName.includes('Core keyword')) {
                    return matched.slice(0, 8).map(m => ({ 
                      keyword: m.canonical, 
                      found: true, 
                      detail: `Found ${m.count}x` 
                    }));
                  }
                  if (partName.includes('Evidence in bullets')) {
                    return evidence.slice(0, 5).map(m => ({ 
                      keyword: m.canonical, 
                      found: m.inBullet, 
                      detail: `In bullets` 
                    }));
                  }
                  if (partName.includes('Role / title')) {
                    return analysis?.matched.filter(m => m.source === 'title').slice(0, 5).map(m => ({ 
                      keyword: m.canonical, 
                      found: true, 
                      detail: `Title match` 
                    })) ?? [];
                  }
                  
                  // Default: show top missing keywords
                  return analysis?.missing.slice(0, 5).map(m => ({
                    keyword: m.canonical,
                    found: false,
                    detail: 'Missing'
                  })) ?? [];
                };
                
                const detailItems = getKeywordsForComponent(part.name);
                
                return (
                  <li key={part.name} className={cx(styles.breakdownItem, isExpanded && styles.breakdownItemOpen)}>
                    <div className={styles.itemHeader}>
                      <div className={styles.itemLeft}>
                        <Icon size={14} strokeWidth={1.75} className={styles.icon} style={{ color: barColor }} aria-hidden="true" />
                        <span className={styles.itemName}>{part.name}</span>
                      </div>
                      <div className={styles.itemActions}>
                        <button
                          type="button"
                          className={styles.expandBtn}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpanded();
                          }}
                          aria-expanded={isExpanded}
                          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} details for ${part.name}`}
                          disabled={detailItems.length === 0}
                        >
                          <ChevronDown
                            size={14}
                            strokeWidth={1.75}
                            className={cx(styles.expandChevron, isExpanded && styles.expandChevronOpen)}
                            aria-hidden="true"
                          />
                        </button>
                        <span className={styles.itemScore} style={{ color: barColor }}>
                          {Math.round(part.points)} / {Math.round(part.max)}
                        </span>
                      </div>
                    </div>
                    <div className={styles.progressBar}>
                      <div
                        className={styles.progressFill}
                        style={{ width: `${pct}%`, background: barColor }}
                      />
                    </div>
                    <p className={styles.itemNote}>{part.note}</p>
                    
                    {/* Expandable Keywords Detail */}
                    {isExpanded && detailItems.length > 0 && (
                      <ul className={styles.detailList}>
                        {detailItems.map((item, i) => (
                          <li key={i} className={styles.detailItem}>
                            <span className={styles.detailKeyword}>{item.keyword}</span>
                            <span className={cx(
                              styles.detailBadge,
                              item.found ? styles.detailBadgeMatched : styles.detailBadgeMissing
                            )}>
                              {item.found ? '✓' : '+'} {item.detail}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Top Fixes */}
            {analysis?.topFixes && analysis.topFixes.length > 0 && (
              <div className={styles.topFixesWrap}>
                <span className={styles.topFixesLabel}>Priority Fixes:</span>
                <ul className={styles.fixesList}>
                  {analysis.topFixes.map((fix, i) => (
                    <li key={i} className={styles.fixItem}>{fix}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Export Button */}
            {showExport && (
              <div className={styles.exportWrap}>
                <p className={styles.exportNote}>
                  Export this score breakdown as a PDF to share with recruiters or track your progress over time.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  fullWidth
                  iconLeft={<Download size={14} strokeWidth={1.75} aria-hidden="true" />}
                  onClick={handleExportPdf}
                >
                  Export Breakdown to PDF
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

function ArrowDropDown({ size, strokeWidth, className }: { size?: number; strokeWidth?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx('lucide lucide-arrow-down', className)}
      width={size ?? 14}
      height={size ?? 14}
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
