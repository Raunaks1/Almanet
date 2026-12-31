import type { DescriptionLine, DescriptionRun } from './richDescription';

interface Fragment extends DescriptionRun { size: number; style: string; width: number }

export function wrapDescription(line: DescriptionLine, available: number, bodySize: number,
  measure: (text: string, style: string, size: number) => number) {
  const rows: Fragment[][] = [[]];
  let used = 0;
  const runs = line.prefix ? [{ text: line.prefix + ' ' }, ...line.runs] : line.runs;
  for (const run of runs) {
    const size = (run.size ? run.size * .75 : bodySize) * (run.script ? .74 : 1);
    const style = (run.bold ? 'bold' : '') + (run.italic ? 'italic' : '') || 'normal';
    function place(text: string, width: number) {
      if (used + width > available && used > 0) { rows.push([]); used = 0; }
      if (!used && !text.trim()) return;
      rows.at(-1)!.push({ ...run, text, width, size, style });
      used += width;
    }
    for (const word of run.text.match(/\s+|\S+/g) ?? []) {
      const width = measure(word, style, size);
      if (width <= available) place(word, width);
      else for (const letter of word) place(letter, measure(letter, style, size));
    }
  }
  for (const row of rows) while (row.length && !row.at(-1)!.text.trim()) row.pop();
  return rows;
}
