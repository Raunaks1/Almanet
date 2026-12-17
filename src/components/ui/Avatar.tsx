import React, { useState } from 'react';
import styles from './Avatar.module.css';
import { cx } from './internal';

export interface AvatarProps {
  /** Full name — drives initials and the deterministic palette slot. */
  name: string;
  src?: string | null;
  online?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  /**
   * Alt text for the image. Defaults to the name; pass "" when the name is
   * already shown next to the avatar (the fallback initials become decorative).
   */
  alt?: string;
}

const SIZE_PX: Record<NonNullable<AvatarProps['size']>, number> = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 56,
  xl: 80,
};

/* Pastel + ink pairs; bg uses brand pastels, ink is dark for ≥4.5:1. */
const PAIRS: Array<[fill: string, ink: string]> = [
  ['#d9cff5', '#322749'],
  ['#ccdac6', '#28331f'],
  ['#c7e4f2', '#1d3542'],
  ['#f2d6c4', '#4a2d17'],
  ['#e4ddfa', '#352a5e'],
  ['#f5dfc6', '#46351c'],
];

const hash = (value: string) => {
  let h = 0;
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(h);
};

const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
};

/**
 * Avatar with an image, an initials fallback (also used if the image
 * fails), and an optional presence dot in the palette's success color.
 * The broken-image flag is tied to the URL, so a new avatar URL retries
 * the image instead of staying stuck on initials.
 */
export const Avatar: React.FC<AvatarProps> = ({ name, src, online, size = 'md', className, alt }) => {
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && brokenSrc !== src;
  const [fill, ink] = PAIRS[hash(name) % PAIRS.length];
  const px = SIZE_PX[size];
  const decorative = alt === '';

  return (
    <span className={cx(styles.avatar, styles[size], className)}>
      {showImage ? (
        <img
          key={src ?? undefined}
          src={src ?? undefined}
          alt={alt ?? name}
          width={px}
          height={px}
          loading="lazy"
          decoding="async"
          onError={() => setBrokenSrc(src ?? null)}
          className={styles.image}
        />
      ) : (
        <span
          role={decorative ? undefined : 'img'}
          aria-label={decorative ? undefined : name}
          aria-hidden={decorative ? true : undefined}
          className={styles.fallback}
          style={{ background: fill, color: ink }}
        >
          {initialsOf(name)}
        </span>
      )}
      {online && <span className={styles.dot} aria-label={`${name} online`} />}
    </span>
  );
};
