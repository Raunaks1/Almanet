import { paragraph } from './editorModel';
import { jsPDF } from 'jspdf';
import { DEFAULT_RESUME_PAGE } from '../../types/resume';
import type { StructuredResume } from '../../types/resume';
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
}

// Optional view hook for the editor. Wrapped lines and right-aligned dates
// inherit their source row. The document header and section titles use -1.
export function layoutResume(data: StructuredResume, onText?: (line: PaperLine, section: number, row: number) => void) {
  const pages: PaperLine[][] = [[]];
  let sectionIndex = -1;
  let rowIndex = -1;
  const studio = data.pageStyle?.template === 'studio';
  const leading = data.pageStyle?.leading ?? 1.34;
  const { width, height, margin, bodySize, family } = data.pageStyle ?? DEFAULT_RESUME_PAGE;
  const orientation = width > height ? 'landscape' : 'portrait';
  const doc = new jsPDF({ unit: 'pt', format: [width, height], orientation });
  const font = family === 'serif' ? 'times' : 'helvetica';
  const lineHeight = bodySize * leading;
  let y = margin + bodySize * 1.8;
  const ink = '#1d1d1f';
  const accent = studio ? '#155b87' : ink;
  function draw(text: string, x: number, size: number, style: string, color: string) {
    doc.setTextColor(color);
    doc.text(text, x, y);
    const line = { text, x, y, size, style, color, width: doc.getTextWidth(text) };
    pages.at(-1)!.push(line);
    onText?.(line, sectionIndex, rowIndex);
  }

  function ensureSpace(space: number) {
    if (y + space > height - margin) {
      doc.addPage();
      pages.push([]);
      y = margin + bodySize;
    }
  }

  function write(
    text: string,
    { size = bodySize, style = 'normal', center = false, indent = 0, hanging = 0, right = '', color = ink }:
    { size?: number; style?: string; center?: boolean; indent?: number; hanging?: number; right?: string; color?: string } = {},
  ) {
    if (!text.trim()) return;
    doc.setFont(font, style);
    doc.setFontSize(size);
    const step = size * leading;
    const dateWidth = right ? doc.getTextWidth(right) + size : 0;
    const available = width - margin * 2 - indent - hanging;
    const alignRight = right && dateWidth < available * 0.45;
    const maxWidth = available - (alignRight ? dateWidth : 0);
    const links = Array.from(text.matchAll(linkPattern), (match) => ({
      url: match[0], start: match.index, end: match.index + match[0].length,
    }));
    const lines: string[] = doc.splitTextToSize(text, maxWidth);
    let offset = 0;
    for (const [index, line] of lines.entries()) {
      ensureSpace(step);
      const x = center ? (width - doc.getTextWidth(line)) / 2 : margin + indent + (index ? hanging : 0);
      draw(line, x, size, style, color);
      if (!index && alignRight) {
        doc.setFont(font, 'normal');
        draw(right, width - margin - doc.getTextWidth(right), size, 'normal', ink);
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
    if (right && !alignRight) write(right, { size });
  }

  write(data.personalInfo.name, { size: bodySize * 1.8, style: 'bold', center: !studio, color: accent });
  write(data.personalInfo.headline, { style: 'italic', center: !studio });
  write(resumeContactLines(data).join(' | '), { size: bodySize * 0.95, center: !studio });

  for (const section of resumeSectionBlocks(data)) {
    sectionIndex++;
    rowIndex = -1;
    ensureSpace(lineHeight * 3);
    y += lineHeight * 0.45;
    write(section.title, { size: bodySize * 1.12, style: 'bold', color: accent });
    doc.setLineWidth(0.5);
    const ruleY = y - lineHeight * 0.7;
    y += lineHeight * 0.2;
    if (!studio) {
      doc.line(margin, ruleY, width - margin, ruleY);
      pages.at(-1)!.push({ rule: true, text: '', x: margin, y: ruleY, width: width - 2 * margin, size: 0, style: '', color: ink });
    }
    for (const { text: line, bold, right } of resumeDisplayRows(section)) {
      rowIndex++;
      if (!line.trim()) {
        y += lineHeight * 0.35;
        continue;
      }
      const nested = line.startsWith('  ');
      const bullet = /^(?:[•●◦▪▫‣⁃*-]|\d+[.)])\s/.test(line.trim());
      const rich = paragraph(line.trim());
      write(rich.text, { indent: nested ? 18 : bullet ? 8 : 0, hanging: bullet ? 9 : 0, style: bold ? 'bold' : rich.style, right });
    }
  }
  return { doc, pages, width, height, family };
}

export function createResumePdf(data: StructuredResume): jsPDF {
  return layoutResume(data).doc;
}

export function fitResume(data: StructuredResume) {
  const current = data.pageStyle ?? DEFAULT_RESUME_PAGE;
  for (const scale of [1, 0.97, 0.94, 0.91, 0.88]) {
    const pageStyle = { ...current, leading: 1.2, margin: Math.min(current.margin, 32),
      bodySize: Math.max(10, Math.round(current.bodySize * scale * 10) / 10) };
    const next = { ...data, pageStyle };
    if (createResumePdf(next).getNumberOfPages() === 1) return next;
  }
  return null;
}

export function exportResumePdf(data: StructuredResume): void {
  const name = (data.documentTitle || data.personalInfo.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  createResumePdf(data).save((name || 'resume') + '-edited.pdf');
}
