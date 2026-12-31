import { wrapDescription } from './richLayout';
import type { DescriptionLine } from './richDescription';
import { usesOriginalTemplate } from './originals';
import { templateDesign } from './templates';
import { paragraph } from './editorModel';
import { jsPDF } from 'jspdf';
import { DEFAULT_RESUME_PAGE } from '../../types/resume';
import type { ResumePageStyle, StructuredResume } from '../../types/resume';
import { resumeContactLines, resumeDisplayRows, resumeSectionBlocks } from './structuredResumeParser';

const linkPattern = /https?:\/\/[^\s<>]+/gi;

export interface PaperLine {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
  style: string;
  color: string;
  rule?: boolean;
  rectHeight?: number;
  href?: string;
  underline?: boolean;
  regionX?: number;
  regionWidth?: number;
}

// Optional view hook for the editor. Wrapped lines and right-aligned dates
// inherit their source row. The document header and section titles use -1.
export function layoutResume(data: StructuredResume, onText?: (line: PaperLine, section: number, row: number) => void) {
  const pages: PaperLine[][] = [[]];
  let sectionIndex = -1;
  let rowIndex = -1;
  const design = templateDesign(data.pageStyle);
  const leading = data.pageStyle?.leading ?? 1.34;
  const { width, height, margin, bodySize, family } = data.pageStyle ?? DEFAULT_RESUME_PAGE;
  const orientation = width > height ? 'landscape' : 'portrait';
  const doc = new jsPDF({ unit: 'pt', format: [width, height], orientation });
  const font = family === 'serif' ? 'times' : 'helvetica';
  const lineHeight = bodySize * leading;
  let y = margin + bodySize * Math.max(1.8, design.nameScale);
  const ink = '#1d1d1f';
  const accent = /^#[0-9a-f]{6}$/i.test(data.pageStyle?.accent ?? '') ? data.pageStyle!.accent! : design.accent;
  let left = margin;
  let span = width - margin * 2;
  let column = -1;
  let columnTop = y;
  const gutter = 22;
  const firstSpan = (width - margin * 2 - gutter) / 2;
  function columnStart(next: number, top: number) {
    column = next;
    left = next === 0 ? margin : margin + firstSpan + gutter;
    span = next === 0 ? firstSpan : width - margin - left;
    y = top;
  }
  function decoration(x: number, top: number, length: number, color: string, rectHeight?: number) {
    if (rectHeight !== undefined) {
      doc.setFillColor(color);
      doc.rect(x, top, length, rectHeight, 'F');
    } else {
      doc.setDrawColor(color);
      doc.setLineWidth(.5);
      doc.line(x, top, x + length, top);
    }
    pages.at(-1)!.push({ text: '', x, y: top, width: length, size: 0, style: '', color, rule: rectHeight === undefined, rectHeight });
  }
  function draw(text: string, x: number, size: number, style: string, color: string) {
    doc.setTextColor(color);
    doc.text(text, x, y);
    const line = { text, x, y, size, style, color, width: doc.getTextWidth(text), regionX: left, regionWidth: span };
    pages.at(-1)!.push(line);
    onText?.(line, sectionIndex, rowIndex);
  }

  function ensureSpace(space: number) {
    if (y + space > height - margin) {
      if (column === 0) { columnStart(1, columnTop); return; }
      doc.addPage();
      pages.push([]);
      y = margin + bodySize;
      columnTop = y;
      if (column === 1) columnStart(0, y);
    }
  }

  function write(
    text: string,
    { size = bodySize, style = 'normal', center = false, rightAlign = false, indent = 0, hanging = 0, right = '', color = ink, table = false }:
    { size?: number; style?: string; center?: boolean; rightAlign?: boolean; indent?: number; hanging?: number; right?: string; color?: string; table?: boolean } = {},
  ) {
    if (!text.trim()) return;
    doc.setFont(font, style);
    doc.setFontSize(size);
    const step = size * leading;
    const dateWidth = right ? doc.getTextWidth(right) + size : 0;
    const cellPadding = table ? 5 : 0;
    const available = span - indent - hanging - cellPadding * 2;
    const alignRight = right && dateWidth < available * 0.45;
    const reserved = table ? Math.max(span * .27, alignRight ? dateWidth : 0) : alignRight ? dateWidth : 0;
    const maxWidth = Math.max(size * 2, available - reserved);
    const links = Array.from(text.matchAll(linkPattern), (match) => ({
      url: match[0], start: match.index, end: match.index + match[0].length,
    }));
    const lines: string[] = doc.splitTextToSize(text, maxWidth);
    let offset = 0;
    for (const [index, line] of lines.entries()) {
      ensureSpace(step);
      if (table) {
        const top = y - size;
        decoration(left, top, .5, '#c7c9cc', step);
        decoration(left + span - reserved, top, .5, '#c7c9cc', step);
        decoration(left + span - .5, top, .5, '#c7c9cc', step);
      }
      const x = center ? left + (span - doc.getTextWidth(line)) / 2 : rightAlign ? left + span - doc.getTextWidth(line) : left + cellPadding + indent + (index ? hanging : 0);
      draw(line, x, size, style, color);
      if (!index && alignRight) {
        doc.setFont(font, 'normal');
        draw(right, left + span - cellPadding - doc.getTextWidth(right), size, 'normal', ink);
        doc.setFont(font, style);
      }
      const lineStart = text.indexOf(line, offset);
      if (lineStart >= 0) {
        offset = lineStart + line.length;
        for (const link of links) {
          const start = Math.max(lineStart, link.start) - lineStart;
          const end = Math.min(offset, link.end) - lineStart;
          if (end > start) {
            doc.link(x + doc.getTextWidth(line.slice(0, start)), y - size,
              doc.getTextWidth(line.slice(start, end)), step, { url: link.url });
          }
        }
      }
      y += step;
    }
    if (right && !alignRight) write(right, { size, table });
  }

  function writeRich(line: DescriptionLine) {
    const indent = Math.min(line.depth * 9, span / 4);
    const available = span - indent;
    const rows = wrapDescription(line, available, bodySize, (value, style, size) => {
      doc.setFont(font, style); doc.setFontSize(size);
      return doc.getTextWidth(value);
    });
    rows.forEach((row, i) => {
      const maxSize = Math.max(bodySize, ...row.map(run => run.size * (run.script ? 1.35 : 1)));
      const step = maxSize * leading;
      ensureSpace(step);
      y += maxSize - bodySize;
      const slack = available - row.reduce((sum, run) => sum + run.width, 0);
      let x = left + indent + (line.align === 'right' ? slack : line.align === 'center' ? slack / 2 : 0);
      const spaces = row.filter(run => !run.text.trim()).length;
      const gap = line.align === 'justify' && i < rows.length - 1 && spaces ? slack / spaces : 0;
      for (const run of row) {
        doc.setFont(font, run.style); doc.setFontSize(run.size);
        const baseline = y + (run.script === 'super' ? -run.size * .45 : run.script === 'sub' ? run.size * .25 : 0);
        doc.setTextColor(ink); doc.text(run.text, x, baseline);
        const paper = { text: run.text, x, y: baseline, size: run.size, style: run.style, width: run.width,
          color: ink, href: run.href, underline: run.underline || !!run.href, regionX: left, regionWidth: span };
        pages.at(-1)!.push(paper); onText?.(paper, sectionIndex, rowIndex);
        if (paper.underline) { doc.setDrawColor(ink); doc.setLineWidth(.45); doc.line(x, baseline + 1, x + run.width, baseline + 1); }
        if (run.href) doc.link(x, baseline - run.size, run.width, run.size * 1.2, { url: run.href });
        x += run.width + (run.text.trim() ? 0 : gap);
      }
      y += step - (maxSize - bodySize);
    });
  }

  const headerAlign = { center: design.header === 'center', rightAlign: design.header === 'right' };
  write(data.personalInfo.name, { size: bodySize * design.nameScale, style: 'bold', ...headerAlign, color: accent });
  write(data.personalInfo.headline, { style: 'italic', ...headerAlign });
  write(resumeContactLines(data).join(' | '), { size: bodySize * 0.95, ...headerAlign });
  const sections = resumeSectionBlocks(data);
  if (design.columns === 2 && sections.length) {
    columnTop = y + lineHeight * .5;
    if (columnTop + lineHeight * 3 > height - margin) {
      doc.addPage(); pages.push([]); columnTop = margin + bodySize;
    }
    columnStart(0, columnTop);
  }
  // Keep the source section order, using an early column break for short documents.
  const rowTotal = sections.reduce((sum, section) => sum + resumeDisplayRows(section).length + 2, 0);
  let rowsWritten = 0;
  for (const section of sections) {
    if (column === 0 && pages.length === 1 && rowsWritten >= rowTotal * .55) columnStart(1, columnTop);
    sectionIndex++;
    rowIndex = -1;
    ensureSpace(lineHeight * 3);
    y += lineHeight * (data.pageStyle?.sectionSpacing ?? .45);
    const headingSize = bodySize * design.headingScale;
    if (design.heading === 'band') decoration(left, y - headingSize, span, '#e6e8eb', headingSize * 1.4);
    write(design.uppercase ? section.title.toUpperCase() : section.title, { size: headingSize, style: 'bold', color: accent,
      center: design.heading === 'band' });
    const ruleY = y - lineHeight * 0.7;
    y += lineHeight * 0.2;
    if (design.heading === 'rule' || design.heading === 'accent-rule') {
      decoration(left, ruleY, span, design.heading === 'accent-rule' ? accent : ink);
    }
    const table = design.educationTable && section.kind === 'education';
    if (table) {
      write('Institution / qualification', { size: bodySize * .9, style: 'bold', right: 'Dates', table: true });
      decoration(left, y - lineHeight * .55, span, '#a8adb3');
    }
    const rows = resumeDisplayRows(section);
    for (const { text: line, bold, right, rich: formatted } of rows) {
      rowIndex++;
      if (formatted) { writeRich(formatted); continue; }
      if (!line.trim()) {
        if (table) decoration(left, y - lineHeight * .55, span, '#c7c9cc');
        y += lineHeight * 0.35;
        continue;
      }
      const nested = line.startsWith('  ');
      const bullet = /^(?:[•●◦▪▫‣⁃*-]|\d+[.)])\s/.test(line.trim());
      const rich = paragraph(line.trim());
      write(rich.text, { indent: nested ? 18 : bullet ? 8 : 0, hanging: bullet ? 9 : 0, style: bold ? 'bold' : rich.style, right, table });
    }
    if (table) decoration(left, y - lineHeight * .55, span, '#a8adb3');
    rowsWritten += rows.length + 2;
  }
  return { doc, pages, width, height, family };
}

export function createResumePdf(data: StructuredResume): jsPDF {
  return layoutResume(data).doc;
}

export function fitResume(data: StructuredResume) {
  const current: ResumePageStyle = data.pageStyle ?? DEFAULT_RESUME_PAGE;
  for (const scale of [1, 0.97, 0.94, 0.91, 0.88]) {
    const pageStyle = { ...current, leading: 1.2, sectionSpacing: Math.min(current.sectionSpacing ?? .45, .45), margin: Math.min(current.margin, 32),
      bodySize: Math.max(10, Math.round(current.bodySize * scale * 10) / 10) };
    const next = { ...data, pageStyle };
    if (createResumePdf(next).getNumberOfPages() === 1) return next;
  }
  return null;
}

export function exportResumePdf(data: StructuredResume): void {
  const name = (data.documentTitle || data.personalInfo.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (usesOriginalTemplate(data.pageStyle?.templateId)) {
    void import('./templateCompiler').then(async ({ compileTemplate }) => {
      const url = URL.createObjectURL(await compileTemplate(data));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = (name || 'resume') + '-edited.pdf';
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    }).catch(() => window.alert('PDF export failed. Please check the preview and retry.'));
    return;
  }
  createResumePdf(data).save((name || 'resume') + '-edited.pdf');
}
