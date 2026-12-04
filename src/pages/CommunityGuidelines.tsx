import React from 'react';
import { motion } from 'motion/react';
import { DURATION, EASE_REVEAL } from '../lib/motion';
import SiteFooter from '../components/layout/SiteFooter';
import styles from './CommunityGuidelines.module.css';

export default function CommunityGuidelines() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <motion.div
          className={styles.card}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: DURATION.reveal, ease: EASE_REVEAL }}
        >
          <h1 className={styles.title}>Community Guidelines</h1>
          <p className={styles.meta}>
            Effective date: December 4, 2026&nbsp;&nbsp;•&nbsp;&nbsp;Almanet
          </p>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Purpose</h2>
            <p className={styles.body}>
              Almanet is a professional alumni network connecting students,
              graduates, and college administrators. These Community Guidelines
              describe how we expect members to behave so that everyone feels
              safe, respected, and welcome.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Be Respectful &amp; Inclusive</h2>
            <p className={styles.body}>
              Treat every member with kindness and respect. Almanet welcomes
              people of all backgrounds, identities, and experiences. Do not
              post content that:
            </p>
            <ul className={styles.list}>
              <li>Attacks or demeans based on race, gender, religion, sexuality,
                disability, or caste.</li>
              <li>Uses hate speech, slurs, or dehumanizing language.</li>
              <li>Shares private or personal information about others without
                consent.</li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Be Professional</h2>
            <p className={styles.body}>
              Almanet is a professional network. Keep posts and messages
              relevant to education, careers, and alumni connection:
            </p>
            <ul className={styles.list}>
              <li>Share job opportunities, event invitations, and industry
                insights.</li>
              <li>Ask for and offer mentorship, referrals, and advice.</li>
              <li>Reconnect with batchmates and celebrate their achievements.</li>
            </ul>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>No Harassment or Spam</h2>
            <p className={styles.body}>
              Do not send unsolicited messages, promotional content, or spam.
              Repeated unwanted contact after someone asks you to stop is
              considered harassment and may result in account restriction.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Accuracy &amp; Integrity</h2>
            <p className={styles.body}>
              Represent yourself honestly. Do not impersonate others, submit
              false credentials, or create fake accounts. Verification documents
              are checked by administrators to help keep the community
              trustworthy.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Reporting Violations</h2>
            <p className={styles.body}>
              If you see content or behavior that violates these guidelines,
              please report it through the platform or contact us at
              community@almanet.com. We review reports promptly and take
              appropriate action.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Enforcement</h2>
            <p className={styles.body}>
              Violations may result in content removal, temporary suspension, or
              permanent account termination, depending on severity. Decisions
              are made by Almanet administrators and are final.
            </p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Updates</h2>
            <p className={styles.body}>
              These guidelines may be updated as the community grows. We will
              notify members of significant changes through the platform.
            </p>
          </section>

          <p className={styles.footerNote}>
            By using Almanet, you agree to abide by these Community Guidelines
            and our Terms of Use.
          </p>
        </motion.div>
      </main>
      <SiteFooter />
    </div>
  );
}
