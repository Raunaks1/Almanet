import { describe, expect, it } from 'vitest';
import { emptyStructuredResume } from '../../types/resume';
import { readResumeDraft, writeResumeDraft } from './editorDraft';
import { layoutResume } from './pdfExport';
import { currentLines, legacyDescription, plainDescription, safeHref } from './richDescription';
import { serializeStructuredResume } from './structuredResumeParser';

describe('rich resume descriptions', () => {
  it('preserves mixed emphasis, size, lists, alignment and links through draft storage and PDF layout', () => {
    const data = emptyStructuredResume();
    const doc = { type: 'doc', content: [{ type: 'orderedList', content: [{ type: 'listItem', content: [
      { type: 'paragraph', attrs: { textAlign: 'right' }, content: [
        { type: 'text', text: 'Read ' }, { type: 'text', text: 'report', marks: [{ type: 'bold' }, { type: 'italic' },
          { type: 'underline' }, { type: 'textStyle', attrs: { fontSize: '20px' } },
          { type: 'link', attrs: { href: 'https://example.org/report' } }] },
      ] },
    ] }] }] };
    data.summary = plainDescription(doc);
    data.richSummary = { doc, plain: data.summary };
    let saved = '';
    writeResumeDraft({ setItem: (_, value) => { saved = value; } }, 'resume', data);
    const restored = readResumeDraft({ getItem: () => saved }, 'resume')!;
    expect(serializeStructuredResume(restored)).toContain('1. Read report');
    const layout = layoutResume(restored);
    const line = layout.pages.flat().find(run => run.text === 'report')!;
    expect(line).toMatchObject({ size: 15, style: 'bolditalic', underline: true, href: 'https://example.org/report' });
    expect(line.x + line.width).toBeCloseTo(layout.width - 48);
    expect(layout.doc.output()).toContain('/URI (https://example.org/report)');
    expect(currentLines(restored.richSummary, 'Revised elsewhere')).toBeUndefined();
  });

  it('restores line marks on older drafts and restricts link protocols', () => {
    const doc = legacyDescription('**First**\n__Second__', true);
    expect(plainDescription(doc)).toBe('First\nSecond');
    expect(currentLines({ doc, plain: 'old' }, 'old')).toMatchObject([
      { prefix: '•', runs: [{ bold: true }] }, { prefix: '•', runs: [{ italic: true }] },
    ]);
    expect(safeHref('javascript:void(0)')).toBeUndefined();
  });
});
