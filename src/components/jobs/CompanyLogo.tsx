import React, { useEffect, useMemo, useState } from 'react';
import { getCompanyLogoCandidates } from '../../lib/companyLogos';
import { cx } from '../ui/internal';
import styles from './CompanyLogo.module.css';

export interface CompanyLogoProps {
  /** Raw company name from the job post ("Google", "Tata Consultancy Services, Ltd."). */
  company: string;
  /** Tile edge length in px. */
  size?: number;
  className?: string;
}

/**
 * Company logo tile.
 *
 * Tries the URL chain from `getCompanyLogoCandidates` in order — Logo.dev
 * (high-resolution retina) when a publishable key is configured, then Google's
 * keyless favicon fallback — and finally falls back to the original
 * initial-letter monogram if every source fails.
 *
 * Decorative: the company name is always rendered as adjacent text, so the
 * image is aria-hidden.
 */
export const CompanyLogo: React.FC<CompanyLogoProps> = ({ company, size = 48, className }) => {
  const candidates = useMemo(() => getCompanyLogoCandidates(company), [company]);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [exhausted, setExhausted] = useState(false);

  // Reset the retry chain if the company changes.
  useEffect(() => {
    setCandidateIndex(0);
    setExhausted(false);
  }, [company]);

  const src = !exhausted && candidateIndex < candidates.length ? candidates[candidateIndex] : null;

  const handleError = () => {
    if (candidateIndex + 1 < candidates.length) {
      setCandidateIndex((index) => index + 1);
    } else {
      setExhausted(true);
    }
  };

  return (
    <div
      className={cx(styles.tile, src ? styles.logoTile : styles.monogram, className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.375) }}
      aria-hidden="true"
    >
      {src ? (
        <img
          className={styles.img}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          // Logo.dev domain restrictions compare the Referer header; "no-referrer"
          // would make every restricted-key request fail with a 401.
          referrerPolicy="origin"
          onError={handleError}
        />
      ) : (
        (company || '?').charAt(0).toUpperCase()
      )}
    </div>
  );
};
