import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import s from './ResumeWorkspace.module.css';

export function TagField({ title, values, change }: { title: string; values: string[]; change: (values: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  // Keep the unfinished tag in the resume value too, so Preview and Save always see it.
  const [typing, setTyping] = useState(false);
  const chips = typing ? values.slice(0, -1) : values;
  const text = typing ? values.at(-1) ?? '' : '';
  const finish = () => {
    if (!typing) return;
    setTyping(false);
    change([...chips, text.trim()].filter(Boolean));
  };
  return <div className={s.tagField}>
    <span>{title}</span>
    <div className={s.tags}>
      {chips.map((tag, index) => <button key={index} aria-label={'Remove ' + tag} onMouseDown={e => e.preventDefault()}
        onClick={() => { change(values.filter((_, i) => i !== index)); input.current?.focus(); }}>
        {tag}<X size={13} />
      </button>)}
      <input ref={input} aria-label={title} value={text} placeholder="Type and press Enter" onBlur={finish}
        onChange={e => {
          const parts = e.target.value.split(/[,;\n]/);
          const last = parts.pop()!.trimStart();
          setTyping(!!last);
          change([...chips, ...parts.map(t => t.trim()), last].filter(Boolean));
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); finish(); }
          if (e.key === 'Backspace' && !text && values.length) change(values.slice(0, -1));
        }} />
    </div>
  </div>;
}
