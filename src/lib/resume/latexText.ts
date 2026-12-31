import { paragraph, validLink } from './editorModel';
import type { DescriptionLine } from './richDescription';

export const marker = (key: string, index?: number) => '\\hypertarget{edit-' + key + (index === undefined ? '' : ':' + index) + '}{}';

const substitutions: Record<string, string> = {
  '\\': '\\textbackslash{}', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}',
  '|': '\\ensuremath{\\vert}', '<': '\\textless{}', '>': '\\textgreater{}',
  // A leading bracket after a table row break would be parsed as a spacing argument.
  '[': '{[}', ']': '{]}',
  '–': '--', '—': '---',
  '§': '\\ensuremath{\\mathsection}', '•': '\\ensuremath{\\bullet}',
  '→': '\\ensuremath{\\rightarrow}', '←': '\\ensuremath{\\leftarrow}',
  '↔': '\\ensuremath{\\leftrightarrow}',
};
export function literal(value = '') {
  // PDF icon fonts can extract as control codes that pdfTeX rejects.
  const printable = value.normalize('NFC').replace(/\p{Cc}/gu, ' ').replace(/[\u00ad\u200b\ufeff]/g, '');
  return printable.replace(/[\\{}$%&#_^~|<>–—→←↔§•[\]]/g,
    character => substitutions[character] ?? '\\' + character);
}
export function entryTitle(value: string) {
  // Extracted icon glyphs sometimes survive as section signs in imported headings.
  return literal(value.replace(/§/g, '').replace(/\s+/g, ' ').trim());
}
export function text(value: string) {
  const line = paragraph(value.trim());
  const escaped = literal(line.text);
  if (line.style === 'bold') return '\\textbf{' + escaped + '}';
  if (line.style === 'italic') return '\\emph{' + escaped + '}';
  return escaped;
}
export function link(url: string, label: string) {
  return validLink(url) ? '\\href{' + literal(new URL(url).href) + '}{\\underline{' + literal(label) + '}}' : literal(label);
}
export function bullets(lines: string[]) {
  const items = lines.flatMap(value => value.split('\n')).filter(value => value.trim())
    .map(value => '\\resumeItem{' + text(value.replace(/^\s*[•*-]\s+/, '')) + '}');
  return items.length ? ['\\resumeItemListStart', ...items, '\\resumeItemListEnd'].join('\n') : '';
}
export function richParagraph(line: DescriptionLine) {
  return renderParagraph(line, false);
}

export function renderParagraph(line: DescriptionLine, listItem: boolean) {
  const align = { left: '\\raggedright', center: '\\centering', right: '\\raggedleft', justify: '\\leftskip=0pt\\rightskip=0pt' }[line.align];
  const spans = line.runs.map(run => {
    let content = literal(run.text);
    if (run.bold) content = '\\textbf{' + content + '}';
    if (run.italic) content = '\\textit{' + content + '}';
    if (run.underline || run.href) content = '\\underline{' + content + '}';
    if (run.href) content = '\\href{' + literal(run.href) + '}{' + content + '}';
    if (run.size || run.script) {
      const size = (run.size ?? 14) * .75 * (run.script ? .74 : 1);
      content = '{\\fontsize{' + size + '}{' + size * 1.2 + '}\\selectfont ' + content + '}';
      if (run.script) content = '\\raisebox{' + (run.script === 'super' ? '.45ex' : '-.4ex') + '}{' + content + '}';
    }
    return content;
  }).join('');
  const depth = listItem ? Math.max(0, line.depth - 1) : line.depth;
  const item = listItem ? (line.prefix === '•' ? '\\item ' : '\\item[' + literal(line.prefix) + '] ') : '';
  const prefix = !listItem && line.prefix ? literal(line.prefix) + '~' : '';
  return item + '{' + (listItem ? '\\small' : '') + '\\usefont{OT1}{almarich}{m}{n}' + align + '\\leftskip=' + Math.min(6, depth) + 'em plus ' + (line.align === 'right' || line.align === 'center' ? '1fil' : '0pt') +
    '\\relax\\noindent ' + prefix + (spans || '\\strut') + '\\par}';
}
