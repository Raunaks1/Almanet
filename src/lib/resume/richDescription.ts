import type { JSONContent } from '@tiptap/react';
import { paragraph } from './editorModel';

export interface DescriptionRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  href?: string;
  script?: 'sub' | 'super';
  size?: number;
}
export interface DescriptionLine {
  runs: DescriptionRun[];
  align: 'left' | 'center' | 'right' | 'justify';
  prefix: string;
  depth: number;
}
export interface RichDescription { doc: JSONContent; plain: string }

export function safeHref(value: unknown) {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    return ['https:', 'http:', 'mailto:'].includes(url.protocol) ? url.href : undefined;
  } catch { return undefined; }
}

export function descriptionLines(doc: JSONContent): DescriptionLine[] {
  const lines: DescriptionLine[] = [];
  function visit(node: JSONContent, prefix = '', depth = 0) {
    if (node.type === 'paragraph') {
      const align = node.attrs?.textAlign;
      let line: DescriptionLine = { prefix, depth, align: ['center','right','justify'].includes(align) ? align : 'left', runs: [] };
      lines.push(line);
      for (const child of node.content ?? []) {
        if (child.type === 'hardBreak') { line = { ...line, prefix: '', runs: [] }; lines.push(line); continue; }
        if (!child.text) continue;
        const run: DescriptionRun = { text: child.text };
        for (const mark of child.marks ?? []) {
          if (mark.type === 'bold' || mark.type === 'italic' || mark.type === 'underline') run[mark.type] = true;
          if (mark.type === 'link') run.href = safeHref(mark.attrs?.href);
          if (mark.type === 'superscript' || mark.type === 'subscript') run.script = mark.type === 'superscript' ? 'super' : 'sub';
          if (mark.type === 'textStyle') {
            const size = parseFloat(mark.attrs?.fontSize);
            if (Number.isFinite(size)) run.size = Math.max(8, Math.min(40, size));
          }
        }
        line.runs.push(run);
      }
    } else if (node.type === 'bulletList' || node.type === 'orderedList') {
      const first = Number(node.attrs?.start) || 1;
      node.content?.forEach((item, i) => item.content?.forEach((block, j) =>
        visit(block, j ? '' : node.type === 'orderedList' ? String(first + i) + '.' : '•', depth + 1)));
    } else node.content?.forEach(child => visit(child, '', depth));
  }
  visit(doc);
  return lines;
}

export function plainDescription(doc: JSONContent) {
  return descriptionLines(doc).map(line => line.runs.map(run => run.text).join('')).join('\n');
}

export function legacyDescription(value: string, bullets = false): JSONContent {
  const paragraphs = value.split('\n').map(line => {
    const { text, style } = paragraph(line);
    return { type: 'paragraph', content: text ? [{ type: 'text', text,
      marks: style === 'normal' ? [] : [{ type: style }] }] : [] };
  });
  return { type: 'doc', content: bullets ? [{ type: 'bulletList', content: paragraphs.map(p => ({ type: 'listItem', content: [p] })) }] : paragraphs };
}

export function currentLines(rich: RichDescription | undefined, value: string) {
  return rich?.plain === value && rich.doc?.type === 'doc' ? descriptionLines(rich.doc) : undefined;
}

export function educationParts(details: string) {
  const lines = details.split('\n');
  const gradeIndex = lines.findIndex(line => /^\s*(CGPA|GPA|Percentage|Grade)\s*[:：]/i.test(line));
  return { gradeIndex, grade: lines[gradeIndex], description: lines.filter((_, i) => i !== gradeIndex).join('\n') };
}
