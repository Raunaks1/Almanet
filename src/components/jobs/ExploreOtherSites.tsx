import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../lib/useAuth';
import { buildJobSearchLinks } from '../../lib/jobSearchLinks';
import styles from './ExploreOtherSites.module.css';

export interface ExploreOtherSitesProps {}

export const ExploreOtherSites: React.FC<ExploreOtherSitesProps> = () => {
  const { profile } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const [role, setRole] = useState('');
  const [city, setCity] = useState('');
  const [fresher, setFresher] = useState(true);

  // Default the city to the profile's location when it exists.
  useEffect(() => {
    const loc = (profile as { location?: string | null } | null)?.location ?? null;
    if (loc && !city) setCity(loc);
  }, [profile, city]);

  const links = buildJobSearchLinks({ role, city, fresher });

  const CATEGORY_ORDER: Array<string> = [
    'india',
    'tech',
    'remote',
    'design',
    'other',
  ];
  const CATEGORY_LABELS: Record<string, string> = {
    india: 'Internships & freshers',
    tech: 'Tech & product jobs',
    remote: 'Remote & global jobs',
    design: 'Design & creative jobs',
    other: 'Other job portals',
  };

  // Group links by category while preserving a stable section order.
  const grouped = links.reduce<Record<string, typeof links>>(
    (acc, link) => {
      const cat = link.category ?? 'other';
      (acc[cat] ??= []).push(link);
      return acc;
    },
    {},
  );

  const handleOpen = useCallback(
    (url: string) => {
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    [],
  );

  return (
    <section className={styles.card} aria-labelledby="explore-title">
      <div className={styles.header}>
        <div>
          <h2 id="explore-title" className={styles.title}>
            Search on other sites
          </h2>
          <p className={styles.subtitle}>
            Opens each site in a new tab with your search filled in.
          </p>
        </div>
          <button
            type="button"
            className={styles.expandBtn}
            aria-expanded={expanded}
            aria-controls="explore-search-fields"
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? 'Hide sites' : 'Show sites'}
            <span className={styles.chevron} aria-hidden="true" />
          </button>
      </div>

        <div id="explore-search-fields" className={styles.body} data-expanded={expanded}>
          <div className={styles.field}>
            <label htmlFor="explore-role" className={styles.label}>
              Role or keywords
            </label>
            <input
              id="explore-role"
              className={styles.input}
              placeholder="e.g. Software Engineer"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="explore-city" className={styles.label}>
              City
            </label>
            <input
              id="explore-city"
              className={styles.input}
              placeholder="e.g. Mumbai"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
          <div className={styles.checkboxRow}>
            <input
              id="explore-fresher"
              type="checkbox"
              className={styles.checkbox}
              checked={fresher}
              onChange={(e) => setFresher(e.target.checked)}
            />
            <label htmlFor="explore-fresher" className={styles.checkboxLabel}>
              Fresher or internship
            </label>
          </div>
          <div className={styles.actions}>
            {CATEGORY_ORDER.map((cat) => {
              const catLinks = grouped[cat];
              if (!catLinks || catLinks.length === 0) return null;
              return (
                <React.Fragment key={cat}>
                  <span className={styles.sectionLabel}>
                    {CATEGORY_LABELS[cat]}
                  </span>
                  {catLinks.map((link) => (
                    <a
                      key={link.id}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.siteLink}
                      onClick={(e) => {
                        e.preventDefault();
                        handleOpen(link.url);
                      }}
                    >
                      {link.name}
                    </a>
                  ))}
                </React.Fragment>
              );
            })}
          </div>
          <p className={styles.note}>
            These links open other websites. Almanet is not affiliated with them.
          </p>
        </div>
    </section>
  );
};
