import { useLayoutEffect, useRef, useState } from 'react';
import { Camera, Plus } from 'lucide-react';
import type { PersonalInfo } from '../../types/resume';
import { LinkFields } from './EditorFields';
import s from './PersonalInformation.module.css';

interface Props {
  info: PersonalInfo;
  change: (info: PersonalInfo) => void;
  pending: (value: boolean) => void;
}

const platforms = ['LinkedIn', 'GitHub', 'Website', 'X (Twitter)', 'Discord', 'Dribbble', 'Figma', 'Behance', 'Sketch'];

export function PersonalInformation({ info, change, pending }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const latest = useRef({ info, change });
  const request = useRef(0);
  useLayoutEffect(() => { latest.current = { info, change }; }, [info, change]);
  useLayoutEffect(() => () => { request.current++; pending(false); }, [pending]);

  async function choosePhoto(file?: File) {
    if (!file) return;
    const id = ++request.current;
    setError('');
    pending(false);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Choose a JPG, PNG or WebP image up to 5 MB.');
      return;
    }
    pending(true);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (id !== request.current) return;
      const size = Math.min(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = Math.min(320, size);
      const context = canvas.getContext('2d');
      if (!context || !size) throw new Error();
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, (image.naturalWidth - size) / 2, (image.naturalHeight - size) / 2,
        size, size, 0, 0, canvas.width, canvas.height);
      latest.current.change({ ...latest.current.info, photo: canvas.toDataURL('image/jpeg', 0.85) });
    } catch {
      if (id === request.current) setError('This image could not be opened. Choose another photo.');
    } finally {
      URL.revokeObjectURL(url);
      if (id === request.current) pending(false);
    }
  }

  const [given = '', ...family] = info.name.trim().split(/\s+/);
  const firstName = info.firstName ?? given;
  const lastName = info.lastName ?? family.join(' ');
  function updateName(first: string, last: string) {
    change({ ...info, firstName: first, lastName: last, name: [first.trim(), last.trim()].filter(Boolean).join(' ') });
  }

  function field(key: 'headline' | 'email' | 'phone' | 'city' | 'state' | 'country', label: string, autoComplete?: string) {
    return <label>{label}<input type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'}
      autoComplete={autoComplete} value={info[key] ?? ''} onChange={e => change({ ...info, [key]: e.target.value })} /></label>;
  }

  return <div className={s.panel}>
    <fieldset className={s.group}><legend>Identity</legend>
      <div className={s.identity}>
        <div className={s.photo} onDragOver={e => e.preventDefault()} onDrop={e => {
          e.preventDefault();
          void choosePhoto(e.dataTransfer.files[0]);
        }}>
          <button type="button" className={s.portrait} aria-label={info.photo ? 'Replace photo' : 'Add photo'}
            onClick={() => fileInput.current?.click()}>
            {info.photo ? <img src={info.photo} alt="" /> : <Camera aria-hidden="true" size={24} />}
          </button>
          <div><strong>{info.photo ? 'Profile photo' : 'Add a photo'}</strong><small>Choose or drop an image · 5 MB max</small>
            {info.photo && <button type="button" onClick={() => {
              request.current++; pending(false); setError(''); change({ ...info, photo: undefined });
            }}>Remove photo</button>}
          </div>
          <input ref={fileInput} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={e => {
            void choosePhoto(e.target.files?.[0]); e.target.value = '';
          }} />
        </div>
        {error && <small role="alert">{error}</small>}
        <div className={s.grid}>
          <label>First name<input autoComplete="given-name" value={firstName} onChange={e => updateName(e.target.value, lastName)} /></label>
          <label>Last name<input autoComplete="family-name" value={lastName} onChange={e => updateName(firstName, e.target.value)} /></label>
        </div>
        {field('headline', 'Headline', 'organization-title')}
      </div>
    </fieldset>
    <fieldset className={s.group}><legend>Contact information</legend>
      <div className={s.grid}>
        {field('email', 'Email', 'email')}{field('phone', 'Phone number', 'tel')}
        {field('city', 'City', 'address-level2')}{field('state', 'State', 'address-level1')}
        {field('country', 'Country', 'country-name')}
      </div>
      <details className={s.extra} open={info.extra?.some(Boolean) || undefined}>
        <summary>Additional contact details</summary>
        <label>Other details<textarea rows={2} value={info.extra?.join('\n') ?? ''}
          onChange={e => change({ ...info, extra: e.target.value.split('\n') })} /></label>
      </details>
    </fieldset>
    <fieldset className={s.group}><legend>Social links</legend>
      <div className={s.links}><LinkFields info={info} change={change} addLabel="Add custom link" /></div>
      <div className={s.presets}>{platforms.filter(label => !info.linkDetails?.some(detail => detail?.label === label)).map(label =>
        <button type="button" key={label} onClick={() => change({ ...info, links: [...info.links, ''],
          linkDetails: [...info.links.map((_, i) => info.linkDetails?.[i] ?? { type: 'Website' as const, label: '' }),
            { type: label === 'LinkedIn' || label === 'GitHub' ? label : 'Website', label }] })}>
          <Plus size={14} aria-hidden="true" />{label}
        </button>)}</div>
    </fieldset>
  </div>;
}
