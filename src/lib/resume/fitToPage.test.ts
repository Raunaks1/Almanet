/**
 * Unit tests for Fit to Single Page density step selector.
 * Synthetic fixtures only — no real resume text or personal data.
 */

import { describe, it, expect } from 'vitest';

// Mirrors the DENSITY_STEPS from ResumeEditor.tsx
const DENSITY_STEPS = [
  { fontScale: 1.00, lineHeight: 1.35, sectionGap: 20 },
  { fontScale: 0.95, lineHeight: 1.28, sectionGap: 16 },
  { fontScale: 0.91, lineHeight: 1.22, sectionGap: 12 },
  { fontScale: 0.87, lineHeight: 1.18, sectionGap: 10 },
] as const;

const A4_PRINTABLE_PX = 1122;

/**
 * Pure helper that selects the first density step where estimated height fits.
 * Returns { stepIndex, fits, atFloor }.
 */
function selectDensityStep(
  estimatedHeightPx: number,
  maxSteps: number = DENSITY_STEPS.length,
): { stepIndex: number; fits: boolean; atFloor: boolean } {
  for (let i = 0; i < maxSteps; i += 1) {
    const { fontScale } = DENSITY_STEPS[i];
    const scaledHeight = estimatedHeightPx * fontScale;
    if (scaledHeight <= A4_PRINTABLE_PX) {
      return { stepIndex: i, fits: true, atFloor: i === maxSteps - 1 };
    }
  }
  return { stepIndex: maxSteps - 1, fits: false, atFloor: true };
}

describe('density step selector', () => {
  it('fits immediately at step 0 when content is short', () => {
    const result = selectDensityStep(800); // well under A4 printable
    expect(result.stepIndex).toBe(0);
    expect(result.fits).toBe(true);
    expect(result.atFloor).toBe(false);
  });

  it('fits on step N when content needs tightening', () => {
    // Step 0: 1200 * 1.00 = 1200 > 1122 (overflow)
    // Step 1: 1200 * 0.95 = 1140 > 1122 (overflow)
    // Step 2: 1200 * 0.91 = 1092 <= 1122 (fits)
    const result = selectDensityStep(1200);
    expect(result.stepIndex).toBe(2);
    expect(result.fits).toBe(true);
  });

  it('clamps at floor with overflow warning when content too large even at min density', () => {
    // Step 3 (floor): 2000 * 0.87 = 1740 > 1122 (still overflow)
    const result = selectDensityStep(2000);
    expect(result.stepIndex).toBe(DENSITY_STEPS.length - 1);
    expect(result.fits).toBe(false);
    expect(result.atFloor).toBe(true);
  });

  it('fits at floor exactly when scaled height equals A4 printable', () => {
    // 1122 / 0.87 = ~1289.6 — content at exactly floor threshold
    const threshold = A4_PRINTABLE_PX / DENSITY_STEPS[DENSITY_STEPS.length - 1].fontScale;
    const result = selectDensityStep(threshold);
    expect(result.stepIndex).toBe(DENSITY_STEPS.length - 1);
    expect(result.fits).toBe(true);
    expect(result.atFloor).toBe(true);
  });

  it('each step reduces font scale monotonically', () => {
    for (let i = 1; i < DENSITY_STEPS.length; i += 1) {
      expect(DENSITY_STEPS[i].fontScale).toBeLessThan(DENSITY_STEPS[i - 1].fontScale);
      expect(DENSITY_STEPS[i].lineHeight).toBeLessThan(DENSITY_STEPS[i - 1].lineHeight);
    }
  });

  it('minimum font scale is above legible floor (8.5pt equivalent)', () => {
    const minFontScale = DENSITY_STEPS[DENSITY_STEPS.length - 1].fontScale;
    // Base font ~11pt * 0.87 = ~9.57pt > 8.5pt floor
    expect(minFontScale * 11).toBeGreaterThanOrEqual(8.5);
  });
});
