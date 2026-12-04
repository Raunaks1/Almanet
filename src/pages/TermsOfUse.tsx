import React from 'react';
import { motion } from 'motion/react';
import { DURATION, EASE_REVEAL } from '../lib/motion';
import SiteFooter from '../components/layout/SiteFooter';
import styles from './TermsOfUse.module.css';

export default function TermsOfUse() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <motion.div
          className={styles.card}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: DURATION.reveal, ease: EASE_REVEAL }}
        >
          <h1 className={styles.title}>Terms of Use</h1>
          <p className={styles.meta}>
            Effective date: December 4, 2026&nbsp;&nbsp;•&nbsp;&nbsp;Almanet
          </p>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Acceptance of Terms</h2>
            <p className={styles.body}>
              By accessing or using Almanet (&ldquo;we,&rdquo; &ldquo;us,&rdquo;
              or &ldquo;our&rdquo;), including our website and alumni network
              platform (&ldquo;the Service&rdquo;), you agree to be bound by
              these Terms of Use (&ldquo;Terms&rdquo;). If you do not agree, you
              may not use the Service.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Eligibility</h2>
            <p className={styles.body}>
              The Service is intended for students, alumni, and college
              administrators. You must be at least 13 years old to create an
              account. By registering, you represent that you meet these
              eligibility requirements and that all information you provide is
              accurate.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Account &amp; Verification</h2>
            <p className={styles.body}>
              You are responsible for maintaining the confidentiality of your
              account credentials. Account verification may require submission of
              identification documents. Verified status is granted at our sole
              discretion and may be revoked at any time.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>User Conduct</h2>
            <p className={styles.body}>
              You agree not to:
            </p>
            <ul className={styles.list}>
              <li>Post unlawful, harassing, or abusive content.</li>
              <li>Impersonate another person or entity.</li>
              <li>Upload or transmit viruses or malicious code.</li>
              <li>Scrape or otherwise collect data from the Service without
                permission.</li>
              <li>Use the Service for commercial solicitation or spam.</li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>User Content</h2>
            <p className={styles.body}>
              You retain ownership of content you post on the Service. By
              posting, you grant us a non-exclusive, worldwide license to host,
              display, and distribute your content as part of the Service. You
              may delete your content at any time through your account settings.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Termination</h2>
            <p className={styles.body}>
              We may suspend or terminate your account at any time, without
              prior notice, for conduct that violates these Terms or is harmful
              to other users. Upon termination, your access to the Service ends
              immediately.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Limitation of Liability</h2>
            <p className={styles.body}>
              The Service is provided on an &ldquo;as is&rdquo; basis without
              warranties of any kind. To the fullest extent permitted by law, we
              are not liable for indirect, incidental, or consequential damages
              arising from your use of the Service.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Governing Law</h2>
            <p className={styles.body}>
              These Terms are governed by the laws of Maharashtra, India,
              without regard to conflict-of-law principles. Any disputes will be
              resolved in the courts of Mumbai, Maharashtra.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Contact Us</h2>
            <p className={styles.body}>
              Questions about these Terms? Contact us at
              legal@almanet.com or use the Contact form on our website.
            </p>
          </section>

          <p className={styles.footerNote}>
            These Terms may be updated periodically. Continued use of the
            Service after changes are posted constitutes acceptance of the
            revised Terms.
          </p>
        </motion.div>
      </main>
      <SiteFooter />
    </div>
  );
}
