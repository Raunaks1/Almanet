import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { StructuredResume } from '../../types/resume';
import { layoutResume } from '../../lib/resume/pdfExport';
import styles from './ResumePreview.module.css';

type Layout = ReturnType<typeof layoutResume>;

export function ResumePreview({ data, className, layout, overlay }: {
  data: StructuredResume; className?: string; layout?: Layout;
  overlay?: (page: Layout['pages'][number], index: number) => ReactNode;
}) {
  const { pages, width, height, family } = useMemo(() => layout ?? layoutResume(data), [layout, data]);
  return <article className={className} aria-label="Edited resume preview" data-testid="resume-preview">
    {pages.map((page, index) => {
      const sheet = <svg key={index} className={styles.sheet} viewBox={'0 0 ' + width + ' ' + height}
        aria-label={'Page ' + (index + 1)} fontFamily={family === 'serif' ? 'Times New Roman, serif' : 'Arial, sans-serif'}>
        {page.map(({ rule, rectHeight, text, x, y, size, width: length, style, color, underline, href }, i) => rectHeight !== undefined
          ? <rect key={i} x={x} y={y} width={length} height={rectHeight} fill={color} />
          : rule
          ? <line key={i} x1={x} x2={x + length} y1={y} y2={y} stroke={color} strokeWidth=".5" />
          : <text key={i} x={x} y={y} fontSize={size} fill={color} textLength={length} lengthAdjust="spacingAndGlyphs"
              textDecoration={underline ? 'underline' : undefined} fontWeight={style.includes('bold') ? 700 : 400} fontStyle={style.includes('italic') ? 'italic' : 'normal'}>
              {href ? <a href={href} target="_blank" rel="noreferrer">{text}</a> : text.split(/(https?:\/\/[^\s<>]+)/gi).map((part, n) => /^https?:\/\//i.test(part)
                ? <a key={n} href={part} target="_blank" rel="noreferrer">{part}</a> : part)}
            </text>)}
      </svg>;
      return overlay ? <div className={styles.interactive} key={index}>
        {sheet}{overlay(page, index)}
      </div> : sheet;
    })}
  </article>;
}
