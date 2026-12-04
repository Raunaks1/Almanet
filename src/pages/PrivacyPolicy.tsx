import React from 'react';
import { motion } from 'motion/react';
import { DURATION, EASE_REVEAL } from '../lib/motion';
import SiteFooter from '../components/layout/SiteFooter';
import styles from './PrivacyPolicy.module.css';

export default function PrivacyPolicy() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <motion.div
          className={styles.card}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: DURATION.reveal, ease: EASE_REVEAL }}
        >
          <h1 className={styles.title}>Privacy Policy</h1>
          <p className={styles.meta}>
            Effective date: December 4, 2026&nbsp;&nbsp;•&nbsp;&nbsp;Almanet
          </p>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Introduction</h2>
            <p className={styles.body}>
              Almanet (&ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;)
              operates the alumni network platform at almanet.com and related
              services (&ldquo;the Service&rdquo;). We respect your privacy and
              are committed to protecting your personal information. This Privacy
              Policy explains what information we collect, how we use it, and
              your rights regarding your data.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Information We Collect</h2>
            <p className={styles.body}>
              We collect information you provide directly to us, including:
            </p>
            <ul className={styles.list}>
              <li>
                <strong>Account information:</strong> name, email address,
                password, college, branch, degree, graduation year, and profile
                photo when you register.
              </li>
              <li>
                <strong>Profile details:</strong> bio, skills, location,
                LinkedIn URL, and other information you choose to display on your
                profile.
              </li>
              <li>
                <strong>Verification documents:</strong> government ID or other
                documents submitted for account verification. These are stored
                privately and accessed only by authorized administrators.
              </li>
              <li>
                <strong>Communications:</strong> messages, forum posts, and
                other content you share through the platform.
              </li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>How We Use Your Information</h2>
            <p className={styles.body}>
              We use your information to:
            </p>
            <ul className={styles.list}>
              <li>Create and maintain your alumni network account.</li>
              <li>Verify your identity and college affiliation.</li>
              <li>Connect you with batchmates and alumni.</li>
              <li>Deliver job and event recommendations.</li>
              <li>Send account-related and service updates.</li>
              <li>Improve and secure the platform.</li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Sharing &amp; Disclosure</h2>
            <p className={styles.body}>
              We do not sell your personal information. We share data only with:
            </p>
            <ul className={styles.list}>
              <li>
                <strong>College administrators:</strong> limited profile
                information for verification and alumni management.
              </li>
              <li>
                <strong>Service providers:</strong> trusted third parties that
                host or operate the Service on our behalf.
              </li>
              <li>
                <strong>Legal requirements:</strong> when required by law or to
                protect rights and safety.
              </li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Your Rights</h2>
            <p className={styles.body}>
              You may request access to, correction of, or deletion of your
              personal data at any time. To exercise these rights, contact us
              through the Contact page or your account settings.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Contact Us</h2>
            <p className={styles.body}>
              Questions about this Privacy Policy? Contact us at
              privacy@almanet.com or use the Contact form on our website.
            </p>
          </section>

          <p className={styles.footerNote}>
            This policy may be updated periodically. Changes will be posted on
            this page with a revised effective date.
          </p>
        </motion.div>
      </main>
      <SiteFooter />
    </div>
  );
}
