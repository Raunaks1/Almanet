import type { PaperField } from './paperBindings';
import type { ResumePageStyle } from '../../types/resume';
import { templateDesign } from '../../lib/resume/templates';

export interface FieldPoint { page: number; x: number; y: number }
export interface FieldRegion extends PaperField {
  id: string;
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

// PDF points have their origin at bottom left. Store positions in fractions of
// page width so zooming does not invalidate buttons or move an active caret.
export function paperRegions(points: Map<string, FieldPoint>, width: number, height: number, style: ResumePageStyle) {
  const { bodySize: size, margin } = style;
  const design = templateDesign(style);
  const regions: FieldRegion[] = [];
  for (const [name, start] of points) {
    const match = /^field-([\w-]+):(-?\d+):(\w+):start$/.exec(name);
    if (!match) continue;
    const end = points.get(name.replace(/:start$/, ':end'));
    if (!end) continue;
    const [, key, index, field] = match;
    const block = field === 'description';
    const em = size * (key === 'contact' && /name/i.test(field) ? design.nameScale : 1);
    for (let page = start.page; page <= end.page; page++) {
      const wrapped = start.page !== end.page || Math.abs(start.y - end.y) > 1;
      let left = start.x - 1;
      let right = end.x + 1;
      if (block || wrapped) {
        left = margin;
        right = width - margin;
        if (key === 'education' && !block && design.educationTable) {
          const column = ['dates', 'degree', 'institution', 'grade'].indexOf(field);
          if (column >= 0) {
            const edges = [0, .2, .5, .8, 1];
            left = margin + edges[column] * (width - 2 * margin);
            right = margin + edges[column + 1] * (width - 2 * margin);
          }
        } else if (key === 'education' && !block) {
          if (field === 'dates' || field === 'grade') left = width * .6;
          else right = width * .6;
        } else if (key === 'skills') {
          left = start.x;
        } else if (!block && (key === 'projects' || key === 'experience')) {
          if (['dates', 'location', 'workplace'].includes(field)) left = width * .6;
          else if (['title', 'company', 'employment'].includes(field)) right = width * .6;
        }
      }
      const y = page === start.page ? height - start.y - (block ? 0 : em * .88) : margin;
      const bottom = page === end.page ? height - end.y + (block ? 0 : em * .26) : height - margin;
      regions.push({ key, index: Number(index), field, id: name + page, page,
        left: left / width, top: ((page - 1) * height + y) / width,
        width: Math.max(em, right - left) / width, height: Math.max(em, bottom - y) / width });
    }
  }
  return regions.sort((a, b) => Math.abs(a.top - b.top) < .004 ? a.left - b.left : a.top - b.top);
}
