import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Building, CheckCircle, Copy, ExternalLink, FileText, GraduationCap, Loader2, Mail, XCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { createIdDocumentSignedUrl, describeIdDocumentError } from '../lib/idDocuments';
import type { UserProfile } from './Directory';
import { PageHeader } from '../components/shell/PageHeader';
import { Avatar, Badge, EmptyState, Skeleton, useToast } from '../components/ui';
import { DURATION, EASE_REVEAL, SPRING } from '../lib/motion';
import styles from './AdminDashboard.module.css';

type DocStatus = { state: 'loading' } | { state: 'error'; message: string };

const formatSubmitted = (value?: string) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
};

const AdminDashboard: React.FC = () => {
  const [pendingUsers, setPendingUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmingRejectId, setConfirmingRejectId] = useState<string | null>(null);
  const [docStatus, setDocStatus] = useState<Record<string, DocStatus>>({});
  const [docFallback, setDocFallback] = useState<{ userId: string; url: string } | null>(null);
  const [viewerIsAdmin, setViewerIsAdmin] = useState(false);
  const toast = useToast();
  const reduced = useReducedMotion() ?? false;

  useEffect(() => {
    fetchPendingUsers();
  }, []);

  // Signed fallback links are short-lived; drop them after 60 seconds.
  useEffect(() => {
    if (!docFallback) return;
    const timer = window.setTimeout(() => setDocFallback(null), 60_000);
    return () => window.clearTimeout(timer);
  }, [docFallback]);

  // fetch logic: filter pending users by the admin's own college
  const fetchPendingUsers = async () => {
    setLoading(true);

    // Determine the admin's college (and role) from their profile
    const { data: { session } } = await supabase.auth.getSession();
    let collegeFilter: string | null = null;
    if (session) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('college, user_type')
        .eq('id', session.user.id)
        .single();
      setViewerIsAdmin(profile?.user_type === 'admin');
      if (profile?.college) {
        collegeFilter = profile.college;
      }
    }

    let query = supabase
      .from('profiles')
      .select('*')
      .eq('verification_status', 'pending')
      .order('created_at', { ascending: false });

    if (collegeFilter) {
      query = query.eq('college', collegeFilter);
    }

    const { data, error } = await query;

    if (!error && data) {
      setPendingUsers(data as UserProfile[]);
    }
    setLoading(false);
  };

  // approve logic unchanged (update + filter on success); UI feedback via Toast
  const handleApprove = async (id: string) => {
    const { error } = await supabase
      .from('profiles')
      .update({ verification_status: 'approved' })
      .eq('id', id);

    if (!error) {
      setPendingUsers((prev) => prev.filter((u) => u.id !== id));
      toast.show({
        title: 'User approved',
        description: 'They now have full access to the network.',
        variant: 'success',
        action: { label: 'Undo', onClick: () => {} }, // UI only
      });
    } else {
      toast.show({ title: 'Error updating user', variant: 'danger' });
    }
  };

  // reject logic unchanged (update + filter on success); UI feedback via Toast
  const handleReject = async (id: string) => {
    const { error } = await supabase
      .from('profiles')
      .update({ verification_status: 'rejected' })
      .eq('id', id);

    if (!error) {
      setPendingUsers((prev) => prev.filter((u) => u.id !== id));
      setConfirmingRejectId(null);
      toast.show({
        title: 'User rejected',
        variant: 'neutral',
        action: { label: 'Undo', onClick: () => {} }, // UI only
      });
    } else {
      toast.show({ title: 'Error updating user', variant: 'danger' });
    }
  };

  const setDocStatusFor = (id: string, status: DocStatus | null) => {
    setDocStatus((prev) => {
      const next = { ...prev };
      if (status) next[id] = status;
      else delete next[id];
      return next;
    });
  };

  // Opens the member's ID document in a NEW tab via a 60-second signed URL.
  // Never navigates the current tab and never signs the admin out.
  const openIdDocument = async (profile: UserProfile, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const path = profile.id_document_url;
    if (!path) {
      toast.show({
        title: 'No ID uploaded',
        description: 'This member has not uploaded a document.',
        variant: 'warning',
      });
      return;
    }

    setDocFallback(null);
    setDocStatusFor(profile.id, { state: 'loading' });

    try {
      // Double-check that the current viewer is an admin before signing a URL.
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setDocStatusFor(profile.id, {
          state: 'error',
          message: 'Your session expired. Refresh the page and try again.',
        });
        return;
      }
      const { data: me, error: meError } = await supabase
        .from('profiles')
        .select('user_type')
        .eq('id', session.user.id)
        .single();
      if (meError || me?.user_type !== 'admin') {
        setDocStatusFor(profile.id, {
          state: 'error',
          message: 'You do not have permission to view this document.',
        });
        return;
      }

      const url = await createIdDocumentSignedUrl(path, 60);
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      if (!win) {
        // Popup blocked: keep the signed URL on-screen for ~60 seconds only.
        setDocFallback({ userId: profile.id, url });
      }
      setDocStatusFor(profile.id, null);
    } catch (err) {
      // Log only the error message — never the signed URL or tokens.
      console.warn('ID document signed URL failed:', err instanceof Error ? err.message : err);
      setDocStatusFor(profile.id, { state: 'error', message: describeIdDocumentError(err) });
    }
  };

  const copyDocLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.show({
        title: 'Link copied',
        description: 'It expires in about a minute.',
        variant: 'success',
      });
    } catch {
      toast.show({ title: 'Could not copy the link', description: 'Select and copy it manually.', variant: 'danger' });
    }
  };

  const exitMotion = reduced
    ? { opacity: 0, transition: { duration: DURATION.fast } }
    : { opacity: 0, height: 0, marginBottom: 0, transition: { duration: DURATION.normal, ease: EASE_REVEAL } };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Pending Verifications"
        subtitle="Review registrations and grant full access to the network."
        actions={
          <Badge variant={pendingUsers.length > 0 ? 'warning' : 'success'} dot>
            {pendingUsers.length} pending
          </Badge>
        }
      />

      <section className={styles.stats} aria-label="Verification stats">
        <div className={styles.statTile}>
          <p className={styles.statLabel}>Pending</p>
          <p className={styles.statValue}>{loading ? '—' : pendingUsers.length}</p>
        </div>
        <div className={styles.statTile}>
          <p className={styles.statLabel}>Approved today</p>
          <p className={styles.statValue}>—</p>
        </div>
        <div className={styles.statTile}>
          <p className={styles.statLabel}>Total</p>
          <p className={styles.statValue}>—</p>
        </div>
      </section>

      <section className={styles.queue} aria-label="Verification queue">
        {loading ? (
          Array.from({ length: 3 }, (_, i) => (
            <div key={i} className={styles.skelCard}>
              <Skeleton width={48} height={48} radius="circle" />
              <div style={{ display: 'grid', gap: 8 }}>
                <Skeleton width="38%" height={18} />
                <Skeleton width="55%" height={14} />
                <Skeleton width="46%" height={14} />
                <Skeleton width="60%" height={14} />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Skeleton width={88} height={38} radius={999} />
                <Skeleton width={92} height={38} radius={999} />
              </div>
            </div>
          ))
        ) : pendingUsers.length === 0 ? (
          <EmptyState
            icon={<CheckCircle size={28} strokeWidth={1.75} />}
            title="All caught up"
            description="There are no pending users in the verification queue."
          />
        ) : (
          <AnimatePresence initial={false}>
            {pendingUsers.map((user) => {
              const confirming = confirmingRejectId === user.id;
              const submitted = formatSubmitted((user as any).created_at);
              const docState = docStatus[user.id];
              return (
                <motion.div
                  key={user.id}
                  className={styles.itemWrap}
                  layout={!reduced}
                  initial={reduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={exitMotion}
                  transition={reduced ? { duration: 0.12 } : SPRING}
                >
                  <article className={styles.card}>
                    <Avatar name={user.full_name} src={user.avatar_url ?? undefined} size="md" alt="" />
                    <div className={styles.body}>
                      <div className={styles.nameRow}>
                        <h3 className={styles.name}>{user.full_name}</h3>
                        <Badge variant={user.user_type === 'student' ? 'accent' : 'neutral'} size="sm">
                          {user.user_type}
                        </Badge>
                      </div>
                      <div className={styles.meta}>
                        <span className={styles.metaItem}>
                          <Building size={14} strokeWidth={1.75} aria-hidden="true" />
                          {user.college || '—'}
                        </span>
                        <span className={styles.metaItem}>
                          <GraduationCap size={14} strokeWidth={1.75} aria-hidden="true" />
                          {[user.degree, user.branch].filter(Boolean).join(' in ') || '—'}
                          {user.graduation_year ? ` (${user.graduation_year})` : ''}
                        </span>
                      </div>
                      <div className={styles.detail}>
                        <span className={styles.metaItem}>
                          <Mail size={14} strokeWidth={1.75} aria-hidden="true" />
                          {user.email}
                        </span>
                        <span><strong>Submitted</strong> {submitted}</span>
                        <span className={styles.docControl}>
                          <strong>Document</strong>{' '}
                          {!viewerIsAdmin ? (
                            <span className={styles.docMissing}>Restricted</span>
                          ) : user.id_document_url ? (
                            <button
                              type="button"
                              className={styles.docLink}
                              onClick={(e) => openIdDocument(user, e)}
                              aria-label={`View uploaded ID document for ${user.full_name}`}
                              disabled={docState?.state === 'loading'}
                              aria-busy={docState?.state === 'loading'}
                            >
                              {docState?.state === 'loading' ? (
                                <>
                                  <Loader2 size={13} strokeWidth={1.75} className={styles.spin} aria-hidden="true" />
                                  Opening…
                                </>
                              ) : (
                                <>
                                  <FileText size={13} strokeWidth={1.75} aria-hidden="true" />
                                  View document
                                  <ExternalLink size={13} strokeWidth={1.75} aria-hidden="true" />
                                </>
                              )}
                            </button>
                          ) : (
                            <span className={styles.docMissing}>No ID uploaded</span>
                          )}
                          {docState?.state === 'error' && (
                            <span className={styles.docError} role="alert">
                              {docState.message}
                              <button
                                type="button"
                                className={styles.docRetry}
                                onClick={(e) => openIdDocument(user, e)}
                              >
                                Retry
                              </button>
                            </span>
                          )}
                          {docFallback?.userId === user.id && (
                            <span className={styles.docFallback}>
                              <a
                                href={docFallback.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={styles.docFallbackLink}
                              >
                                Open document
                              </a>
                              <button
                                type="button"
                                className={styles.docFallbackCopy}
                                onClick={() => copyDocLink(docFallback.url)}
                              >
                                <Copy size={12} strokeWidth={1.75} aria-hidden="true" />
                                Copy link
                              </button>
                              <span className={styles.docFallbackHint}>Link expires in about a minute</span>
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.rejectBtn}
                        onClick={() => setConfirmingRejectId(confirming ? null : user.id)}
                        aria-expanded={confirming}
                        aria-haspopup="dialog"
                      >
                        <XCircle size={16} strokeWidth={1.75} aria-hidden="true" />
                        Reject
                      </button>
                      <button type="button" className={styles.approveBtn} onClick={() => handleApprove(user.id)}>
                        <CheckCircle size={16} strokeWidth={1.75} aria-hidden="true" />
                        Approve
                      </button>

                      <AnimatePresence>
                        {confirming && (
                          <motion.div
                            className={styles.popover}
                            role="dialog"
                            aria-label="Confirm rejection"
                            initial={reduced ? false : { opacity: 0, y: -4, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                            transition={reduced ? { duration: 0.1 } : SPRING}
                          >
                            <p>Reject this verification request?</p>
                            <div className={styles.popoverActions}>
                              <button type="button" className={styles.popCancel} onClick={() => setConfirmingRejectId(null)}>
                                Cancel
                              </button>
                              <button type="button" className={styles.popConfirm} onClick={() => handleReject(user.id)}>
                                Reject
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </article>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </section>
    </div>
  );
};

export default AdminDashboard;
