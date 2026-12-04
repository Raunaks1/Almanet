import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Headphones, Mail, Phone } from 'lucide-react';
import { DURATION, EASE_REVEAL, riseIn, withReducedMotion } from '../../lib/motion';
import { Button } from './Button';
import { cx } from './internal';
import { useToast } from './toastContext';
import styles from './contact-with-globe.module.css';

interface ContactChannel {
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>;
  label: string;
  href?: string;
}

const CONTACT_EMAIL = 'raunakshaikh1203@gmail.com';

const CONTACT_LINKS: ContactChannel[] = [
  {
    icon: Mail,
    label: CONTACT_EMAIL,
    href: `mailto:${CONTACT_EMAIL}`,
  },
  {
    icon: Headphones,
    label: 'Community & issue desk',
    href: `mailto:${CONTACT_EMAIL}?subject=Almanet%20Issue%20Report`,
  },
  {
    icon: Phone,
    label: 'Mon – Fri · 10:00 – 18:00 IST',
  },
];

/* ─── Minimal TopoJSON World-Atlas Decoder & Orthographic Canvas Globe ─── */

interface TopoArc extends Array<[number, number]> {}

interface TopoGeometry {
  type: 'Polygon' | 'MultiPolygon';
  arcs: number[][] | number[][][];
}

interface WorldAtlasJson {
  transform?: {
    scale: [number, number];
    translate: [number, number];
  };
  arcs: TopoArc[];
  objects: {
    countries?: {
      type: 'GeometryCollection';
      geometries: TopoGeometry[];
    };
  };
}

type LonLat = [number, number];
type Ring = LonLat[];

function decodeArc(
  arc: TopoArc,
  scale: [number, number],
  translate: [number, number],
): LonLat[] {
  let x = 0;
  let y = 0;
  const pts: LonLat[] = [];
  for (let i = 0; i < arc.length; i++) {
    x += arc[i][0];
    y += arc[i][1];
    pts.push([x * scale[0] + translate[0], y * scale[1] + translate[1]]);
  }
  return pts;
}

function stitchRing(arcIndices: number[], decodedArcs: LonLat[][]): Ring {
  const ring: Ring = [];
  for (const rawIdx of arcIndices) {
    const reversed = rawIdx < 0;
    const arc = decodedArcs[reversed ? ~rawIdx : rawIdx];
    if (!arc) continue;
    const len = arc.length;
    for (let i = 0; i < len; i++) {
      const pt = arc[reversed ? len - 1 - i : i];
      if (ring.length > 0 && i === 0) continue;
      ring.push(pt);
    }
  }
  return ring;
}

function extractCountryRings(world: WorldAtlasJson): Ring[] {
  const scale: [number, number] = world.transform?.scale ?? [1, 1];
  const translate: [number, number] = world.transform?.translate ?? [0, 0];
  const decodedArcs = world.arcs.map((arc) => decodeArc(arc, scale, translate));
  const rings: Ring[] = [];

  for (const geom of world.objects.countries?.geometries ?? []) {
    if (geom.type === 'Polygon') {
      const polyArcs = geom.arcs as number[][];
      if (polyArcs[0]) rings.push(stitchRing(polyArcs[0], decodedArcs));
    } else if (geom.type === 'MultiPolygon') {
      const multiArcs = geom.arcs as number[][][];
      for (const poly of multiArcs) {
        if (poly[0]) rings.push(stitchRing(poly[0], decodedArcs));
      }
    }
  }
  return rings;
}

const DEG_TO_RAD = Math.PI / 180;

interface WireframeGlobeProps {
  autoRotate?: boolean;
  autoRotateSpeed?: number;
  initialRotation?: [number, number];
}

const WireframeGlobe: React.FC<WireframeGlobeProps> = ({
  autoRotate = true,
  autoRotateSpeed = 0.3,
  initialRotation = [-72, -19],
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion() ?? false;

  const ringsRef = useRef<Ring[]>([]);
  const rotationRef = useRef<[number, number]>(initialRotation);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef<[number, number]>([0, 0]);
  const visibleRef = useRef(true);
  const [dragging, setDragging] = useState(false);

  // Fetch world countries once
  useEffect(() => {
    let active = true;
    fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
      .then((res) => res.json() as Promise<WorldAtlasJson>)
      .then((json) => {
        if (active) {
          ringsRef.current = extractCountryRings(json);
        }
      })
      .catch(() => {
        // Fallback: sphere + graticule render cleanly even offline
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = wrap.clientWidth || 320;
    let height = width;

    const resize = () => {
      width = wrap.clientWidth || 320;
      height = width;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const io = new IntersectionObserver(
      (entries) => {
        visibleRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(wrap);

    const draw = () => {
      if (autoRotate && !reduced && visibleRef.current && !draggingRef.current) {
        rotationRef.current = [
          (rotationRef.current[0] + autoRotateSpeed) % 360,
          rotationRef.current[1],
        ];
      }

      const cs = getComputedStyle(wrap);
      const strokeColor = cs.color || '#8e8e93';

      ctx.clearRect(0, 0, width, height);
      const cxPos = width / 2;
      const cyPos = height / 2;
      const radius = (Math.min(width, height) / 2) * 0.92;

      const lambda0 = -rotationRef.current[0] * DEG_TO_RAD;
      const phi0 = -rotationRef.current[1] * DEG_TO_RAD;
      const sinPhi0 = Math.sin(phi0);
      const cosPhi0 = Math.cos(phi0);

      const projectPoint = (lon: number, lat: number): [number, number, boolean] => {
        const lambda = lon * DEG_TO_RAD;
        const phi = lat * DEG_TO_RAD;
        const dLambda = lambda - lambda0;
        const sinPhi = Math.sin(phi);
        const cosPhi = Math.cos(phi);
        const cosDLambda = Math.cos(dLambda);
        const cosC = sinPhi0 * sinPhi + cosPhi0 * cosPhi * cosDLambda;
        const x = cxPos + radius * cosPhi * Math.sin(dLambda);
        const y = cyPos - radius * (cosPhi0 * sinPhi - sinPhi0 * cosPhi * cosDLambda);
        return [x, y, cosC >= 0];
      };

      // Subtle graticule meridians and parallels
      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = 0.75;

      for (let lon = -150; lon <= 180; lon += 30) {
        ctx.beginPath();
        let penDown = false;
        for (let lat = -85; lat <= 85; lat += 5) {
          const [x, y, front] = projectPoint(lon, lat);
          if (front) {
            if (!penDown) {
              ctx.moveTo(x, y);
              penDown = true;
            } else {
              ctx.lineTo(x, y);
            }
          } else {
            penDown = false;
          }
        }
        ctx.stroke();
      }

      for (let lat = -60; lat <= 60; lat += 30) {
        ctx.beginPath();
        let penDown = false;
        for (let lon = -180; lon <= 180; lon += 5) {
          const [x, y, front] = projectPoint(lon, lat);
          if (front) {
            if (!penDown) {
              ctx.moveTo(x, y);
              penDown = true;
            } else {
              ctx.lineTo(x, y);
            }
          } else {
            penDown = false;
          }
        }
        ctx.stroke();
      }

      // Countries
      const rings = ringsRef.current;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 0.85;
      for (let r = 0; r < rings.length; r++) {
        const ring = rings[r];
        ctx.beginPath();
        let penDown = false;
        for (let i = 0; i < ring.length; i++) {
          const [x, y, front] = projectPoint(ring[i][0], ring[i][1]);
          if (front) {
            if (!penDown) {
              ctx.moveTo(x, y);
              penDown = true;
            } else {
              ctx.lineTo(x, y);
            }
          } else {
            penDown = false;
          }
        }
        ctx.stroke();
      }

      // Outer sphere outline
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cxPos, cyPos, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, [autoRotate, autoRotateSpeed, reduced]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = true;
    setDragging(true);
    lastPointerRef.current = [e.clientX, e.clientY];
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPointerRef.current[0];
    const dy = e.clientY - lastPointerRef.current[1];
    lastPointerRef.current = [e.clientX, e.clientY];
    rotationRef.current = [
      rotationRef.current[0] + dx * 0.45,
      Math.max(-75, Math.min(75, rotationRef.current[1] - dy * 0.45)),
    ];
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
    setDragging(false);
  };

  return (
    <div ref={wrapRef} className={styles.globeCanvasWrap} style={{ color: 'var(--text-2)' }}>
      <canvas
        ref={canvasRef}
        className={styles.globeCanvas}
        aria-label="Interactive 3D wireframe globe"
        style={{ cursor: dragging ? 'grabbing' : 'grab' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
    </div>
  );
};

export interface ContactWithGlobeProps {
  title?: string;
  subtitle?: string;
  description?: string;
  className?: string;
}

export default function ContactWithGlobe({
  title = 'Contact us',
  subtitle = 'Contact',
  description = 'Have feedback, a bug to report, or a question about Almanet? Reach out and let us know how we can help.',
  className,
}: ContactWithGlobeProps) {
  const reduced = useReducedMotion() ?? false;
  const { show } = useToast();
  const baseId = useId();

  const [fullName, setFullName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedMsg = message.trim();

    if (!trimmedName) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (!trimmedMsg) {
      setFormError('Please enter a message before submitting.');
      return;
    }

    setFormError(null);
    show({
      title: 'Message received',
      description: 'Thanks for reaching out — we will follow up shortly.',
      variant: 'success',
    });
    setFullName('');
    setCompany('');
    setEmail('');
    setMessage('');
  };

  const reveal = riseIn(12, DURATION.reveal);

  return (
    <section className={cx(styles.section, className)} aria-labelledby={`${baseId}-title`}>
      <div className={styles.container}>
        <motion.header
          className={styles.header}
          variants={reduced ? undefined : reveal}
          initial={reduced ? undefined : 'hidden'}
          whileInView={reduced ? undefined : 'visible'}
          viewport={{ once: true }}
          transition={withReducedMotion(reduced, { duration: DURATION.reveal, ease: EASE_REVEAL })}
        >
          <span className={styles.badge}>{subtitle}</span>
          <h1 id={`${baseId}-title`} className={styles.title}>
            {title}
          </h1>
          <p className={styles.subtitle}>{description}</p>
        </motion.header>

        <div className={styles.contentGrid}>
          {/* Left: Direct channels + half-revealed interactive globe */}
          <motion.div
            className={styles.leftColumn}
            variants={reduced ? undefined : reveal}
            initial={reduced ? undefined : 'hidden'}
            whileInView={reduced ? undefined : 'visible'}
            viewport={{ once: true }}
            transition={withReducedMotion(reduced, {
              duration: DURATION.slow,
              delay: 0.08,
              ease: EASE_REVEAL,
            })}
          >
            <div className={styles.contactHeader}>
              <h2 className={styles.sectionTitle}>Get in touch</h2>
              <p className={styles.sectionDesc}>
                Reach out via any channel below. We typically reply within one business day.
              </p>
            </div>

            <div className={styles.contactLinks}>
              {CONTACT_LINKS.map(({ icon: Icon, label, href }) =>
                href ? (
                  <a key={label} href={href} className={styles.contactLink}>
                    <span className={styles.contactIcon} aria-hidden="true">
                      <Icon size={16} strokeWidth={1.75} aria-hidden />
                    </span>
                    <span>{label}</span>
                  </a>
                ) : (
                  <div key={label} className={styles.contactLink}>
                    <span className={styles.contactIcon} aria-hidden="true">
                      <Icon size={16} strokeWidth={1.75} aria-hidden />
                    </span>
                    <span>{label}</span>
                  </div>
                ),
              )}
            </div>

            <div className={styles.globeContainer}>
              <WireframeGlobe autoRotate autoRotateSpeed={0.3} />
              <div className={styles.globeFade} aria-hidden="true" />
            </div>
          </motion.div>

          {/* Right: Message form card */}
          <motion.div
            className={styles.formCard}
            variants={reduced ? undefined : reveal}
            initial={reduced ? undefined : 'hidden'}
            whileInView={reduced ? undefined : 'visible'}
            viewport={{ once: true }}
            transition={withReducedMotion(reduced, {
              duration: DURATION.slow,
              delay: 0.14,
              ease: EASE_REVEAL,
            })}
          >
            <div className={styles.formHeader}>
              <h2 className={styles.formTitle}>Send a message</h2>
              <p className={styles.formDesc}>
                Fill out the form and we&apos;ll get back to you promptly.
              </p>
            </div>

            <div className={styles.formDots} role="separator" aria-orientation="horizontal" />

            <form className={styles.form} onSubmit={handleSubmit} noValidate>
              <div className={styles.formGrid}>
                <div className={styles.formField}>
                  <label htmlFor={`${baseId}-name`} className={styles.formLabel}>
                    Full name
                  </label>
                  <input
                    id={`${baseId}-name`}
                    type="text"
                    required
                    placeholder="Your name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={styles.formInput}
                  />
                </div>
                <div className={styles.formField}>
                  <label htmlFor={`${baseId}-company`} className={styles.formLabel}>
                    College / Company
                  </label>
                  <input
                    id={`${baseId}-company`}
                    type="text"
                    placeholder="Optional"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className={styles.formInput}
                  />
                </div>
              </div>

              <div className={styles.formField}>
                <label htmlFor={`${baseId}-email`} className={styles.formLabel}>
                  Email address
                </label>
                <input
                  id={`${baseId}-email`}
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={styles.formInput}
                />
              </div>

              <div className={styles.formField}>
                <label htmlFor={`${baseId}-message`} className={styles.formLabel}>
                  Message
                </label>
                <textarea
                  id={`${baseId}-message`}
                  required
                  rows={4}
                  placeholder="Type your message here…"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className={styles.formTextarea}
                />
              </div>

              {formError && (
                <p className={styles.formError} role="alert">
                  {formError}
                </p>
              )}

              <div className={styles.submitButtonWrapper}>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className={styles.submitBtn}
                  iconRight={<ArrowRight size={16} strokeWidth={1.75} className={styles.submitArrow} aria-hidden="true" />}
                >
                  Submit
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
