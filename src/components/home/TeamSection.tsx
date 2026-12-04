import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Globe } from 'lucide-react';
import { listStagger, riseIn, withReducedMotion, DURATION, EASE_REVEAL } from '../../lib/motion';
import { cx } from '../ui/internal';
import styles from './TeamSection.module.css';

type ShapeKind = 'double-pill' | 'arch' | 'oval' | 'triple-pill';

interface TeamMember {
  name: string;
  role: string;
  photo: string;
  shape: ShapeKind;
  tint: string;
  website: string;
  linkedin: string;
}

const TEAM: TeamMember[] = [
  {
    name: 'Prathmesh Shirude',
    role: 'Project Management',
    photo: `${import.meta.env.BASE_URL}team/member-1.jpg`,
    shape: 'double-pill',
    tint: 'var(--team-tint-1)',
    website: '#',
    linkedin: '#',
    // TODO: add real profile URLs
  },
  {
    name: 'Raunak Shaikh',
    role: 'Web Developer',
    photo: `${import.meta.env.BASE_URL}team/member-2.jpg`,
    shape: 'arch',
    tint: 'var(--team-tint-2)',
    website: '#',
    linkedin: '#',
    // TODO: add real profile URLs
  },
  {
    name: 'Reet Jain',
    role: 'QA Engineer',
    photo: `${import.meta.env.BASE_URL}team/member-3.jpg`,
    shape: 'oval',
    tint: 'var(--team-tint-3)',
    website: '#',
    linkedin: '#',
    // TODO: add real profile URLs
  },
  {
    name: 'Ishan Masekar',
    role: 'DevOps Engineer',
    photo: `${import.meta.env.BASE_URL}team/member-4.jpg`,
    shape: 'triple-pill',
    tint: 'var(--team-tint-4)',
    website: '#',
    linkedin: '#',
    // TODO: add real profile URLs
  },
];

const LinkedinIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <g clipPath="url(#clip-linkedin-team01)">
      <path
        d="M13.633 13.633h-2.37V9.92c0-.885-.017-2.025-1.234-2.025-1.235 0-1.424.965-1.424 1.96v3.778h-2.37V5.998H8.51v1.043h.031a2.5 2.5 0 0 1 2.246-1.233c2.403 0 2.846 1.58 2.846 3.637zM3.56 4.954a1.376 1.376 0 1 1 0-2.751 1.376 1.376 0 0 1 0 2.751m1.185 8.679H2.372V5.998h2.373zM14.815.001H1.18A1.17 1.17 0 0 0 0 1.154v13.691A1.17 1.17 0 0 0 1.18 16h13.635A1.17 1.17 0 0 0 16 14.845V1.153A1.17 1.17 0 0 0 14.815 0"
        fill="currentColor"
      />
    </g>
    <defs>
      <clipPath id="clip-linkedin-team01">
        <rect width="16" height="16" fill="white" />
      </clipPath>
    </defs>
  </svg>
);

const SHAPE_CLASS: Record<ShapeKind, string> = {
  'double-pill': styles.shapeDoublePill,
  arch: styles.shapeArch,
  oval: styles.shapeOval,
  'triple-pill': styles.shapeTriplePill,
};

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

export const TeamSection: React.FC = () => {
  const reduced = useReducedMotion() ?? false;
  const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});
  const stagger = listStagger();

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!href || href === '#') {
      e.preventDefault();
    }
  };

  return (
    <section id="team" className={styles.section} aria-labelledby="team-title">
      {/* Shared normalized geometric clip-paths for the 4 portrait shapes */}
      <svg className={styles.svgDefs} aria-hidden="true" focusable="false">
        <defs>
          <clipPath id="team-shape-double-pill" clipPathUnits="objectBoundingBox">
            <rect x="0" y="0" width="1" height="0.52" rx="0.22" ry="0.22" />
            <rect x="0" y="0.48" width="1" height="0.52" rx="0.22" ry="0.22" />
          </clipPath>
          <clipPath id="team-shape-arch" clipPathUnits="objectBoundingBox">
            <path d="M 0,0.48 A 0.5,0.48 0 0 1 1,0.48 L 1,0.88 A 0.12,0.12 0 0 1 0.88,1 L 0.12,1 A 0.12,0.12 0 0 1 0,0.88 Z" />
          </clipPath>
          <clipPath id="team-shape-oval" clipPathUnits="objectBoundingBox">
            <ellipse cx="0.5" cy="0.5" rx="0.49" ry="0.5" />
          </clipPath>
          <clipPath id="team-shape-triple-pill" clipPathUnits="objectBoundingBox">
            <rect x="0" y="0" width="1" height="0.36" rx="0.18" ry="0.18" />
            <rect x="0" y="0.32" width="1" height="0.36" rx="0.18" ry="0.18" />
            <rect x="0" y="0.64" width="1" height="0.36" rx="0.18" ry="0.18" />
          </clipPath>
        </defs>
      </svg>

      <div className={styles.container}>
        <motion.header
          className={styles.header}
          variants={reduced ? undefined : riseIn(8, DURATION.reveal)}
          initial={reduced ? undefined : 'hidden'}
          whileInView={reduced ? undefined : 'visible'}
          viewport={{ once: true }}
          transition={withReducedMotion(reduced, { duration: DURATION.reveal, ease: EASE_REVEAL })}
        >
          <span className={styles.pill}>Team</span>
          <h1 id="team-title" className={styles.title}>
            A passionate group of engineers, designers, and problem solvers
          </h1>
        </motion.header>

        <motion.ul
          className={styles.grid}
          variants={reduced ? undefined : stagger.parent}
          initial={reduced ? undefined : 'hidden'}
          whileInView={reduced ? undefined : 'visible'}
          viewport={{ once: true }}
        >
          {TEAM.map((member) => {
            const isFailed = Boolean(failedPhotos[member.photo]);
            const hasWebsite = Boolean(member.website && member.website !== '#');
            const hasLinkedin = Boolean(member.linkedin && member.linkedin !== '#');

            return (
              <motion.li
                key={member.photo}
                className={styles.card}
                variants={reduced ? undefined : stagger.child}
              >
                <figure className={styles.figure}>
                  <div
                    className={cx(styles.portraitFrame, SHAPE_CLASS[member.shape])}
                    style={{ backgroundColor: member.tint }}
                  >
                    {isFailed ? (
                      <span className={styles.fallbackInitials} aria-hidden="true">
                        {initialsFromName(member.name)}
                      </span>
                    ) : (
                      <img
                        className={styles.img}
                        src={member.photo}
                        alt={`${member.name}, ${member.role}`}
                        width={280}
                        height={292}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setFailedPhotos((prev) => ({ ...prev, [member.photo]: true }))
                        }
                      />
                    )}
                  </div>

                  <figcaption className={styles.meta}>
                    <div className={styles.textGroup}>
                      <h2 className={styles.name}>{member.name}</h2>
                      <p className={styles.role}>{member.role}</p>
                    </div>

                    <div className={styles.socials}>
                      <a
                        href={member.website}
                        target={hasWebsite ? '_blank' : undefined}
                        rel={hasWebsite ? 'noopener noreferrer' : undefined}
                        onClick={(e) => handleLinkClick(e, member.website)}
                        aria-label={`${member.name}'s website`}
                        className={styles.socialLink}
                      >
                        <Globe size={16} strokeWidth={1.75} aria-hidden="true" />
                      </a>
                      <a
                        href={member.linkedin}
                        target={hasLinkedin ? '_blank' : undefined}
                        rel={hasLinkedin ? 'noopener noreferrer' : undefined}
                        onClick={(e) => handleLinkClick(e, member.linkedin)}
                        aria-label={`${member.name}'s LinkedIn`}
                        className={styles.socialLink}
                      >
                        <LinkedinIcon size={16} />
                      </a>
                    </div>
                  </figcaption>
                </figure>
              </motion.li>
            );
          })}
        </motion.ul>
      </div>
    </section>
  );
};
