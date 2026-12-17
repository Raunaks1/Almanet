import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BadgeCheck,
  Briefcase,
  Camera,
  ExternalLink,
  GraduationCap,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  describeIdDocumentError,
  uploadIdDocument,
  validateIdDocument,
} from '../lib/idDocuments';
import {
  AVATAR_BUCKET,
  avatarStoragePath,
  notifyProfileUpdated,
  processAvatarImage,
  storagePathFromAvatarUrl,
  validateAvatarFile,
} from '../lib/profileAvatar';
import type { UserProfile } from './Directory';
import { COLLEGE_NAMES, getBranchesForCollege } from '../lib/colleges';
import { DURATION, EASE_REVEAL } from '../lib/motion';
import { PageHeader } from '../components/shell/PageHeader';
import { IdDocumentUpload } from '../components/verification/IdDocumentUpload';
import {
  Avatar,
  Badge,
  Button,
  Chip,
  FormField,
  Input,
  Modal,
  SegmentedControl,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { cx } from '../components/ui/internal';
import styles from './Profile.module.css';

const VISIBILITY_OPTIONS = [
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Private' },
  { value: 'alumni-only', label: 'Alumni only' },
];

/**
 * Columns the edit form may write. Everything else on the profile row
 * (id, email, created_at, verification fields, avatar_url, id_document_url)
 * is handled separately or never sent.
 */
const EDITABLE_PROFILE_KEYS = [
  'full_name', 'bio', 'visibility', 'location', 'phone', 'linkedin', 'twitter',
  'college', 'graduation_year', 'degree', 'branch', 'industry', 'employer',
  'job_title', 'years_of_experience', 'mission_statement', 'skills',
] as const;

const Profile: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const reduced = useReducedMotion() ?? false;
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Partial<UserProfile>>({});
  const [isSaving, setIsSaving] = useState(false);

  // Current user auth
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Profile photo state
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarProcessing, setAvatarProcessing] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [removeAvatarOpen, setRemoveAvatarOpen] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Verification document state
  const [idDocFile, setIdDocFile] = useState<File | null>(null);

  // UI-only state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [skillDraft, setSkillDraft] = useState('');

  // Re-fetches the profile row without touching the loading skeleton; used
  // after a save so the page shows server truth (and by the initial load).
  const loadProfile = useCallback(async () => {
    if (!id) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .single();
    if (!error && data) {
      setProfile(data as UserProfile);
      setEditForm(data as UserProfile);
    }
  }, [id]);

  useEffect(() => {
    const fetchProfileAndUser = async () => {
      setLoading(true);

      // Get current logged-in user
      const { data: { session } } = await supabase.auth.getSession();
      setCurrentUser(session?.user || null);
      await loadProfile();
      setLoading(false);
    };

    fetchProfileAndUser();
  }, [loadProfile]);

  // Object URLs for the local preview must be released when replaced/unmounted.
  useEffect(() => {
    if (!avatarPreview) return;
    return () => URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  const isOwnProfile = currentUser && profile && currentUser.id === profile.id;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setEditForm((prev) => ({ ...prev, [name]: value }));
  };

  const onIdDocument = (file: File | null) => {
    if (!file) {
      setIdDocFile(null);
      return;
    }
    const problem = validateIdDocument(file);
    if (problem) {
      toast.show({ title: 'Cannot use that file', description: problem, variant: 'warning' });
      setIdDocFile(null);
      return;
    }
    setIdDocFile(file);
  };

  /* ─── Profile photo ─── */

  const handleAvatarFile = async (file: File | null) => {
    setAvatarError(null);
    if (!file) return;

    const problem = validateAvatarFile(file);
    if (problem) {
      setAvatarError(problem);
      toast.show({ title: 'Cannot use that photo', description: problem, variant: 'warning' });
      return;
    }

    setAvatarProcessing(true);
    try {
      // Center-crop + 512x512 WebP (JPEG fallback), metadata stripped.
      const processed = await processAvatarImage(file);
      setAvatarFile(processed);
      setAvatarPreview(URL.createObjectURL(processed));
    } catch {
      setAvatarError('That file isn’t a readable image. Try a JPEG, PNG or WebP photo.');
      toast.show({ title: 'Cannot use that photo', description: 'Choose a valid JPEG, PNG or WebP image.', variant: 'warning' });
    } finally {
      setAvatarProcessing(false);
    }
  };

  /**
   * Uploads the new photo, then writes ONLY avatar_url (verified: exactly one
   * row must come back). Previous file is deleted afterwards (best effort).
   * Returns false and shows an error when anything fails.
   */
  const saveAvatarPhoto = async (file: File): Promise<boolean> => {
    if (!profile || !currentUser) return false;
    setAvatarError(null);
    setAvatarUploading(true);
    const path = avatarStoragePath(currentUser.id, file);

    try {
      const { error: uploadError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: false, cacheControl: '3600' });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
      const avatarUrl = urlData.publicUrl;

      const { data: rows, error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: avatarUrl })
        .eq('id', currentUser.id)
        .select('id, avatar_url');
      if (updateError) throw updateError;
      if (!rows || rows.length !== 1) throw new Error('avatar-not-saved');

      // Cleanup of the previous file is best effort and never blocks the save.
      const previousPath = storagePathFromAvatarUrl(profile.avatar_url);
      if (previousPath && previousPath !== path) {
        void supabase.storage.from(AVATAR_BUCKET).remove([previousPath]).then(({ error }) => {
          if (error) console.warn('Old avatar cleanup failed:', error.message);
        });
      }

      setProfile((prev) => (prev ? { ...prev, avatar_url: avatarUrl } : prev));
      setEditForm((prev) => ({ ...prev, avatar_url: avatarUrl }));
      setAvatarFile(null);
      setAvatarPreview(null);
      notifyProfileUpdated({ avatar_url: avatarUrl });
      return true;
    } catch (err) {
      // Remove the orphaned upload (harmless if the upload itself failed).
      void supabase.storage.from(AVATAR_BUCKET).remove([path]);
      console.error('Avatar save failed:', err instanceof Error ? err.message : err);
      setAvatarError('Couldn’t save your photo. Check your connection and try again.');
      toast.show({
        title: 'Couldn’t save your photo',
        description: 'The photo was not saved. Please try again.',
        variant: 'danger',
      });
      return false;
    } finally {
      setAvatarUploading(false);
    }
  };

  const retryAvatarSave = async () => {
    if (!avatarFile) return;
    const saved = await saveAvatarPhoto(avatarFile);
    if (saved) {
      toast.show({ title: 'Saved', description: 'Your profile photo has been updated.', variant: 'success' });
    }
  };

  const handleRemoveAvatar = async () => {
    if (!profile || !currentUser) return;
    setRemovingAvatar(true);
    try {
      const { data: rows, error } = await supabase
        .from('profiles')
        .update({ avatar_url: null })
        .eq('id', currentUser.id)
        .select('id, avatar_url');
      if (error) throw error;
      if (!rows || rows.length !== 1) throw new Error('avatar-not-removed');

      const path = storagePathFromAvatarUrl(profile.avatar_url);
      if (path) void supabase.storage.from(AVATAR_BUCKET).remove([path]);

      setProfile((prev) => (prev ? { ...prev, avatar_url: null } : prev));
      setEditForm((prev) => ({ ...prev, avatar_url: undefined }));
      setAvatarFile(null);
      setAvatarPreview(null);
      setAvatarError(null);
      notifyProfileUpdated({ avatar_url: null });
      setRemoveAvatarOpen(false);
      toast.show({ title: 'Photo removed', description: 'Your initials will show instead.', variant: 'success' });
    } catch (err) {
      console.error('Avatar remove failed:', err instanceof Error ? err.message : err);
      toast.show({ title: 'Couldn’t remove your photo', description: 'Please try again.', variant: 'danger' });
    } finally {
      setRemovingAvatar(false);
    }
  };

  /* ─── Save the rest of the profile ─── */

  const handleSave = async () => {
    if (!profile) return;
    setIsSaving(true);

    try {
      // 1. Photo first, as its own verified one-column update.
      if (avatarFile) {
        const saved = await saveAvatarPhoto(avatarFile);
        if (!saved) return; // error already shown; keep the form open
      }

      // 2. Verification document (existing behaviour; failure is a warning).
      let idDocumentPath: string | null = null;
      if (idDocFile) {
        try {
          idDocumentPath = await uploadIdDocument(idDocFile, profile.id);
        } catch (err) {
          console.warn('ID document upload failed:', err instanceof Error ? err.message : err);
          toast.show({
            title: 'ID document not uploaded',
            description: describeIdDocumentError(err),
            variant: 'warning',
          });
        }
      }

      // 3. Only the columns that actually changed (never id/email/created_at/
      //    verification fields/avatar_url), so column-protecting triggers
      //    cannot reset unrelated data.
      const changed: Record<string, unknown> = {};
      for (const key of EDITABLE_PROFILE_KEYS) {
        const nextValue = (editForm as unknown as Record<string, unknown>)[key];
        const prevValue = (profile as unknown as Record<string, unknown>)[key];
        const same = Array.isArray(nextValue) || Array.isArray(prevValue)
          ? ((nextValue as unknown[]) ?? []).join('|') === ((prevValue as unknown[]) ?? []).join('|')
          : String(nextValue ?? '') === String(prevValue ?? '');
        if (!same) changed[key] = nextValue;
      }
      if (idDocumentPath) changed.id_document_url = idDocumentPath;

      if (Object.keys(changed).length > 0) {
        const { data: updatedRows, error } = await supabase
          .from('profiles')
          .update(changed)
          .eq('id', profile.id)
          .select('id');
        if (error) throw error;
        // Supabase returns no error when RLS blocks an update; it updates 0 rows.
        if (!updatedRows || updatedRows.length !== 1) throw new Error('profile-not-updated');
      }

      setProfile((prev) => (prev ? { ...prev, ...changed } : prev));
      setIsEditing(false);
      setAvatarFile(null);
      setAvatarPreview(null);
      setIdDocFile(null);
      setAvatarError(null);
      await loadProfile(); // refetch server truth on the Profile page
      toast.show({ title: 'Saved', description: 'Your profile has been updated.', variant: 'success' });
    } catch (err) {
      console.error('Error saving profile:', err instanceof Error ? err.message : err);
      toast.show({ title: 'Could not save changes', description: 'Please try again.', variant: 'danger' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      const { error } = await supabase.rpc('delete_user_account');
      if (error) throw error;
      await supabase.auth.signOut();
      navigate('/');
    } catch (err: any) {
      console.error('Error deleting account:', err);
      toast.show({
        title: 'Failed to delete account',
        description: 'Please ensure the delete_user_account SQL function is set up in Supabase.',
        variant: 'danger',
      });
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  const addSkill = (raw: string) => {
    const next = raw.split(',').map((s) => s.trim()).filter((s) => s !== '');
    if (next.length === 0) return;
    setEditForm((prev) => {
      const current = prev.skills ?? profile?.skills ?? [];
      const merged = [...current];
      next.forEach((s) => {
        if (!merged.some((m) => m.toLowerCase() === s.toLowerCase())) merged.push(s);
      });
      return { ...prev, skills: merged };
    });
    setSkillDraft('');
  };

  const removeSkill = (skill: string) => {
    setEditForm((prev) => ({ ...prev, skills: (prev.skills ?? []).filter((s) => s !== skill) }));
  };

  const isDirty = useMemo(() => {
    if (!profile) return false;
    if (avatarFile) return true;
    if (idDocFile) return true;
    for (const key of EDITABLE_PROFILE_KEYS) {
      const a = (editForm as unknown as Record<string, unknown>)[key];
      const b = (profile as unknown as Record<string, unknown>)[key];
      const same = Array.isArray(a) || Array.isArray(b)
        ? ((a as unknown[]) ?? []).join('|') === ((b as unknown[]) ?? []).join('|')
        : String(a ?? '') === String(b ?? '');
      if (!same) return true;
    }
    return false;
  }, [avatarFile, editForm, idDocFile, profile]);

  const cancelEdit = () => {
    if (profile) setEditForm(profile);
    setIsEditing(false);
    setAvatarFile(null);
    setAvatarPreview(null);
    setAvatarError(null);
    setIdDocFile(null);
    setSkillDraft('');
  };

  if (loading) {
    return (
      <div className={styles.page} aria-busy="true" aria-label="Loading profile">
        <div className={styles.hero}>
          <div className={styles.heroInner}>
            <Skeleton width={88} height={88} radius="circle" />
            <div style={{ flex: 1, minWidth: 220 }}>
              <Skeleton width="55%" height={30} radius={8} />
              <div style={{ height: 8 }} />
              <Skeleton width="40%" height={16} />
              <div style={{ height: 12 }} />
              <Skeleton width={100} height={28} radius={999} />
            </div>
          </div>
        </div>
        <div className={styles.group}><div style={{ padding: 18 }}><Skeleton width="90%" height={14} /><div style={{ height: 8 }} /><Skeleton width="70%" height={14} /></div></div>
        <div className={styles.group}><div style={{ padding: 18 }}><Skeleton width="80%" height={14} /><div style={{ height: 8 }} /><Skeleton width="60%" height={14} /></div></div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className={styles.statePage}>
        <div className={styles.group} style={{ padding: 28, textAlign: 'center', maxWidth: 420 }}>
          <h2 style={{ margin: 0, font: 'var(--type-headline)', color: 'var(--text)' }}>Profile not found</h2>
          <p style={{ margin: '8px 0 16px', font: 'var(--type-subhead)', color: 'var(--text-2)' }}>
            This profile may not exist or is unavailable.
          </p>
          <Button onClick={() => navigate('/directory')}>Back to directory</Button>
        </div>
      </div>
    );
  }

  const displayAvatar = avatarPreview || profile.avatar_url || null;
  const roleLine = profile.user_type === 'alumni'
    ? (profile.job_title ? `${profile.job_title}${profile.employer || profile.industry ? ` at ${profile.employer || profile.industry}` : ''}` : (profile.industry || 'Alumni'))
    : profile.user_type === 'student'
      ? (profile.degree ? `${profile.degree} student` : 'Student')
      : 'Admin';

  const viewTransition = reduced
    ? { duration: 0.12 }
    : { duration: DURATION.reveal, ease: EASE_REVEAL };

  return (
    <div className={styles.page}>
      {isOwnProfile && (
        <PageHeader
          title={isEditing ? 'Edit profile' : 'Your profile'}
          subtitle={isEditing ? 'Update your details and save when you’re ready.' : 'How others see you in the community.'}
          actions={!isEditing ? <Button onClick={() => setIsEditing(true)}>Edit profile</Button> : undefined}
        />
      )}

      {/* Hero */}
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.heroAvatarWrap}>
            <Avatar name={editForm.full_name || profile.full_name} src={displayAvatar} size="xl" alt="" />
            {(avatarProcessing || avatarUploading) && (
              <span className={styles.avatarBusy} aria-hidden="true">
                <span className={styles.avatarSpinner} />
              </span>
            )}
            {isEditing && isOwnProfile && profile.user_type !== 'admin' && (
              <>
                <button
                  type="button"
                  className={styles.avatarEditBtn}
                  aria-label="Change profile photo"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarProcessing || avatarUploading}
                >
                  <Camera size={16} strokeWidth={1.75} aria-hidden="true" />
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    // Reset so picking the same file again still fires onChange.
                    e.target.value = '';
                    void handleAvatarFile(file);
                  }}
                />
              </>
            )}
          </div>
          <div className={styles.heroBody}>
            <div className={styles.nameRow}>
              <h1 className={styles.name}>{isEditing ? (editForm.full_name || profile.full_name) : profile.full_name}</h1>
              {profile.verification_status === 'approved' && (
                <span className={styles.verified} title="Verified" aria-label="Verified">
                  <BadgeCheck size={22} strokeWidth={1.75} />
                </span>
              )}
            </div>
            <p className={styles.roleLine}>{roleLine}</p>
            <div className={styles.badges}>
              <Badge variant="accent">
                {profile.user_type === 'alumni' ? 'Alumni' : profile.user_type === 'student' ? 'Student' : 'Admin'}
              </Badge>
              {profile.visibility && profile.visibility !== 'public' && (
                <Badge variant="neutral">{profile.visibility === 'alumni-only' ? 'Alumni only' : 'Private'}</Badge>
              )}
            </div>
            {!isEditing && (
              <div className={styles.quickActions}>
                {!isOwnProfile && (
                  <Link to={`/chat?dm=${profile.id}`} className={cx(styles.qaBtn, styles.qaPrimary)}>
                    <MessageCircle size={16} strokeWidth={1.75} aria-hidden="true" />
                    Message
                  </Link>
                )}
                {profile.linkedin && (
                  <a href={profile.linkedin} target="_blank" rel="noreferrer" className={styles.qaBtn}>
                    <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />
                    LinkedIn
                  </a>
                )}
                {profile.twitter && (
                  <a href={profile.twitter} target="_blank" rel="noreferrer" className={styles.qaBtn}>
                    <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />
                    Twitter
                  </a>
                )}
              </div>
            )}
            {isEditing && isOwnProfile && (avatarPreview || profile.avatar_url) && (
              <button
                type="button"
                className={styles.avatarRemove}
                onClick={() => {
                  if (profile.avatar_url) {
                    setRemoveAvatarOpen(true);
                  } else {
                    setAvatarFile(null);
                    setAvatarPreview(null);
                  }
                }}
                disabled={avatarProcessing || avatarUploading || removingAvatar}
              >
                Remove photo
              </button>
            )}
            {isEditing && isOwnProfile && avatarError && (
              <div className={styles.avatarError} role="alert">
                <span>{avatarError}</span>
                {avatarFile && (
                  <button
                    type="button"
                    className={styles.avatarRetry}
                    onClick={() => void retryAvatarSave()}
                    disabled={avatarUploading}
                  >
                    Try again
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <AnimatePresence mode="wait" initial={false}>
        {!isEditing ? (
          <motion.div
            key="view"
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={viewTransition}
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <section className={styles.group} aria-labelledby="about-title">
              <div className={styles.groupHeader}><h2 id="about-title" className={styles.groupTitle}>About</h2></div>
              <ul className={styles.rows}>
                <li className={styles.row}>
                  <span className={styles.rowBody}>
                    <p className={cx(styles.rowValue, !profile.bio && styles.rowEmpty)}>
                      {profile.bio || 'No bio added yet.'}
                    </p>
                  </span>
                </li>
              </ul>
            </section>

            {(profile.user_type === 'alumni' || profile.employer || profile.job_title || profile.industry) && (
              <section className={styles.group} aria-labelledby="exp-title">
                <div className={styles.groupHeader}><h2 id="exp-title" className={styles.groupTitle}>Experience</h2></div>
                <ul className={styles.rows}>
                  {(profile.job_title || profile.employer) && (
                    <li className={styles.row}>
                      <Briefcase size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                      <span className={styles.rowBody}>
                        <span className={styles.rowLabel}>Role</span>
                        <p className={styles.rowValue}>
                          {[profile.job_title, profile.employer].filter(Boolean).join(' · ')}
                        </p>
                      </span>
                    </li>
                  )}
                  {profile.industry && (
                    <li className={styles.row}>
                      <span className={styles.rowIcon} style={{ width: 18 }} aria-hidden="true" />
                      <span className={styles.rowBody}>
                        <span className={styles.rowLabel}>Industry</span>
                        <p className={styles.rowValue}>{profile.industry}</p>
                      </span>
                    </li>
                  )}
                  {profile.years_of_experience != null && (
                    <li className={styles.row}>
                      <span className={styles.rowIcon} style={{ width: 18 }} aria-hidden="true" />
                      <span className={styles.rowBody}>
                        <span className={styles.rowLabel}>Experience</span>
                        <p className={styles.rowValue}>{profile.years_of_experience} years</p>
                      </span>
                    </li>
                  )}
                </ul>
              </section>
            )}

            {(profile.college || profile.degree || profile.branch || profile.graduation_year) && (
              <section className={styles.group} aria-labelledby="edu-title">
                <div className={styles.groupHeader}><h2 id="edu-title" className={styles.groupTitle}>Education</h2></div>
                <ul className={styles.rows}>
                  {profile.college && (
                    <li className={styles.row}>
                      <GraduationCap size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                      <span className={styles.rowBody}>
                        <span className={styles.rowLabel}>College</span>
                        <p className={styles.rowValue}>{profile.college}</p>
                      </span>
                    </li>
                  )}
                  {(profile.degree || profile.branch) && (
                    <li className={styles.row}>
                      <span className={styles.rowIcon} style={{ width: 18 }} aria-hidden="true" />
                      <span className={styles.rowBody}>
                        <span className={styles.rowLabel}>Program</span>
                        <p className={styles.rowValue}>{[profile.degree, profile.branch].filter(Boolean).join(' · ')}</p>
                      </span>
                    </li>
                  )}
                  {profile.graduation_year && (
                    <li className={styles.row}>
                      <span className={styles.rowIcon} style={{ width: 18 }} aria-hidden="true" />
                      <span className={styles.rowBody}>
                        <span className={styles.rowLabel}>Graduation year</span>
                        <p className={styles.rowValue}>{profile.graduation_year}</p>
                      </span>
                    </li>
                  )}
                </ul>
              </section>
            )}

            {profile.user_type !== 'admin' && (
              <section className={styles.group} aria-labelledby="skills-title">
                <div className={styles.groupHeader}><h2 id="skills-title" className={styles.groupTitle}>Skills</h2></div>
                {profile.skills && profile.skills.length > 0 ? (
                  <div className={styles.skillsWrap}>
                    {profile.skills.map((skill) => (
                      <Badge key={skill} variant="neutral">{skill}</Badge>
                    ))}
                  </div>
                ) : (
                  <ul className={styles.rows}><li className={styles.row}><p className={cx(styles.rowValue, styles.rowEmpty)}>No skills listed.</p></li></ul>
                )}
              </section>
            )}

            <section className={styles.group} aria-labelledby="contact-title">
              <div className={styles.groupHeader}><h2 id="contact-title" className={styles.groupTitle}>Contact</h2></div>
              <ul className={styles.rows}>
                <li className={styles.row}>
                  <Mail size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                  <span className={styles.rowBody}>
                    <span className={styles.rowLabel}>Email</span>
                    <p className={styles.rowValue}>{profile.email}</p>
                  </span>
                </li>
                {profile.phone && (
                  <li className={styles.row}>
                    <Phone size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                    <span className={styles.rowBody}>
                      <span className={styles.rowLabel}>Phone</span>
                      <p className={styles.rowValue}>{profile.phone}</p>
                    </span>
                  </li>
                )}
                {profile.location && (
                  <li className={styles.row}>
                    <MapPin size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                    <span className={styles.rowBody}>
                      <span className={styles.rowLabel}>Location</span>
                      <p className={styles.rowValue}>{profile.location}</p>
                    </span>
                  </li>
                )}
              </ul>
            </section>
          </motion.div>
        ) : (
          <motion.div
            key="edit"
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={viewTransition}
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <section className={styles.group}>
              <div className={styles.groupHeader}><h2 className={styles.groupTitle}>About</h2></div>
              <div className={styles.editForm}>
                <FormField label="Full name">
                  <Input name="full_name" value={editForm.full_name || ''} onChange={handleInputChange} />
                </FormField>
                <FormField label="Bio">
                  <Textarea name="bio" rows={4} value={editForm.bio || ''} onChange={handleInputChange} placeholder="Tell us about yourself…" />
                </FormField>
                <div className={styles.segRow}>
                  <span className={styles.segLabel}>Profile visibility</span>
                  <SegmentedControl
                    aria-label="Profile visibility"
                    value={(editForm.visibility as string) || 'public'}
                    onChange={(v) => setEditForm((prev) => ({ ...prev, visibility: v as UserProfile['visibility'] }))}
                    options={VISIBILITY_OPTIONS}
                  />
                </div>
              </div>
            </section>

            <section className={styles.group}>
              <div className={styles.groupHeader}><h2 className={styles.groupTitle}>Contact</h2></div>
              <div className={styles.editForm}>
                <div className={styles.editGrid}>
                  <FormField label="Location">
                    <Input name="location" value={editForm.location || ''} onChange={handleInputChange} placeholder="City, Country" />
                  </FormField>
                  <FormField label="Phone">
                    <Input type="tel" name="phone" value={editForm.phone || ''} onChange={handleInputChange} placeholder="+91 98765 43210" />
                  </FormField>
                  <FormField label="LinkedIn URL">
                    <Input type="url" name="linkedin" value={editForm.linkedin || ''} onChange={handleInputChange} placeholder="https://linkedin.com/in/username" />
                  </FormField>
                  <FormField label="Twitter / X URL">
                    <Input type="url" name="twitter" value={editForm.twitter || ''} onChange={handleInputChange} placeholder="https://twitter.com/username" />
                  </FormField>
                </div>
              </div>
            </section>

            {profile.user_type !== 'admin' && (
              <section className={styles.group}>
                <div className={styles.groupHeader}><h2 className={styles.groupTitle}>Verification document</h2></div>
                <div className={styles.editForm}>
                  <IdDocumentUpload
                    file={idDocFile}
                    onFileChange={onIdDocument}
                    existing={!!profile.id_document_url}
                    inputId="profile-id-document"
                  />
                </div>
              </section>
            )}

            {profile.user_type === 'student' && (
              <section className={styles.group}>
                <div className={styles.groupHeader}><h2 className={styles.groupTitle}>Education</h2></div>
                <div className={styles.editForm}>
                  <div className={styles.editGrid}>
                    <FormField label="College / university">
                      <Select
                        name="college"
                        value={editForm.college || ''}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, college: e.target.value, branch: '' }))}
                      >
                        <option value="">— Select college —</option>
                        {COLLEGE_NAMES.map((name) => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </Select>
                    </FormField>
                    <FormField label="Graduation year">
                      <Input type="number" name="graduation_year" value={(editForm.graduation_year as any) || ''} onChange={handleInputChange} />
                    </FormField>
                    <FormField label="Degree">
                      <Select name="degree" value={editForm.degree || ''} onChange={handleInputChange}>
                        <option value="">— Select degree —</option>
                        <option value="B.Tech / B.E. (Bachelor of Technology / Engineering)">B.Tech / B.E. (Bachelor of Technology / Engineering)</option>
                        <option value="M.Tech / M.E. (Master of Technology / Engineering)">M.Tech / M.E. (Master of Technology / Engineering)</option>
                        <option value="Ph.D.">Ph.D.</option>
                      </Select>
                    </FormField>
                    <FormField label="Branch / major">
                      <Select
                        name="branch"
                        value={editForm.branch || ''}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, branch: e.target.value }))}
                        disabled={!editForm.college}
                      >
                        <option value="">{editForm.college ? '— Select branch —' : '— Select college first —'}</option>
                        {getBranchesForCollege(editForm.college || '').map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </Select>
                    </FormField>
                  </div>
                </div>
              </section>
            )}

            {profile.user_type === 'alumni' && (
              <section className={styles.group}>
                <div className={styles.groupHeader}><h2 className={styles.groupTitle}>Experience & education</h2></div>
                <div className={styles.editForm}>
                  <div className={styles.editGrid}>
                    <FormField label="Current employer">
                      <Input name="employer" value={editForm.employer || ''} onChange={handleInputChange} />
                    </FormField>
                    <FormField label="Job title">
                      <Input name="job_title" value={editForm.job_title || ''} onChange={handleInputChange} />
                    </FormField>
                    <FormField label="Industry">
                      <Input name="industry" value={editForm.industry || ''} onChange={handleInputChange} />
                    </FormField>
                    <FormField label="Years of experience">
                      <Input type="number" name="years_of_experience" value={(editForm.years_of_experience as any) || ''} onChange={handleInputChange} />
                    </FormField>
                    <FormField label="College / university">
                      <Input name="college" value={editForm.college || ''} onChange={handleInputChange} />
                    </FormField>
                    <FormField label="Graduation year">
                      <Input type="number" name="graduation_year" value={(editForm.graduation_year as any) || ''} onChange={handleInputChange} />
                    </FormField>
                  </div>
                </div>
              </section>
            )}

            {profile.user_type === 'admin' && (
              <section className={styles.group}>
                <div className={styles.groupHeader}><h2 className={styles.groupTitle}>Institution details</h2></div>
                <div className={styles.editForm}>
                  <FormField label="Mission statement">
                    <Textarea name="mission_statement" rows={3} value={editForm.mission_statement || ''} onChange={handleInputChange} />
                  </FormField>
                </div>
              </section>
            )}

            {profile.user_type !== 'admin' && (
              <section className={styles.group}>
                <div className={styles.groupHeader}><h2 className={styles.groupTitle}>Skills</h2></div>
                <div className={styles.editForm}>
                  <FormField label="Skills" hint="Press Enter or comma to add a skill.">
                    <div className={styles.skillInputWrap}>
                      <div className={styles.skillChips}>
                        <AnimatePresence initial={false}>
                          {(editForm.skills ?? []).map((skill) => (
                            <motion.span
                              key={skill}
                              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                              transition={{ duration: DURATION.fast, ease: EASE_REVEAL }}
                              style={{ display: 'inline-flex' }}
                            >
                              <Chip onRemove={() => removeSkill(skill)}>{skill}</Chip>
                            </motion.span>
                          ))}
                        </AnimatePresence>
                      </div>
                      <input
                        className={styles.skillInput}
                        value={skillDraft}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v.includes(',')) addSkill(v);
                          else setSkillDraft(v);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addSkill(skillDraft);
                          } else if (e.key === 'Backspace' && !skillDraft && (editForm.skills?.length ?? 0) > 0) {
                            removeSkill(editForm.skills![editForm.skills!.length - 1]);
                          }
                        }}
                        placeholder={(editForm.skills?.length ?? 0) === 0 ? 'e.g. React, TypeScript, Design' : 'Add a skill'}
                        aria-label="Add a skill"
                      />
                    </div>
                  </FormField>
                </div>
              </section>
            )}

            {isOwnProfile && (
              <section className={cx(styles.group, styles.dangerGroup)}>
                <div className={styles.groupHeader}><h2 className={styles.groupTitle}>Danger zone</h2></div>
                <div className={styles.dangerBody}>
                  <p className={styles.dangerText}>
                    Permanently delete your account and profile data. This action cannot be undone.
                  </p>
                  <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
                    Delete account
                  </Button>
                </div>
              </section>
            )}

            {/* Sticky save bar */}
            <div className={styles.saveBar} role="region" aria-label="Save changes">
              <p className={styles.saveHint}>
                {isDirty ? <><strong>Unsaved changes.</strong> Save when you’re ready.</> : 'No unsaved changes.'}
              </p>
              <div className={styles.saveActions}>
                <Button variant="secondary" onClick={cancelEdit} disabled={isSaving}>Cancel</Button>
                <Button
                  onClick={handleSave}
                  loading={isSaving}
                  disabled={(!isDirty && !avatarFile) || avatarProcessing || avatarUploading}
                >
                  Save changes
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Modal
        open={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        title="Delete account?"
        subtitle="This will permanently erase your profile data. This action cannot be undone."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)} disabled={deleting}>Cancel</Button>
            <Button variant="destructive" onClick={handleDeleteAccount} loading={deleting}>Delete account</Button>
          </>
        }
      >
        <p style={{ margin: 0, font: 'var(--type-subhead)', color: 'var(--text-2)' }}>
          If you’re sure, confirm below. You’ll be signed out and returned to the home page.
        </p>
      </Modal>

      <Modal
        open={removeAvatarOpen}
        onClose={() => !removingAvatar && setRemoveAvatarOpen(false)}
        title="Remove profile photo?"
        subtitle="Your initials will show instead. You can upload a new photo anytime."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoveAvatarOpen(false)} disabled={removingAvatar}>Cancel</Button>
            <Button variant="destructive" onClick={() => void handleRemoveAvatar()} loading={removingAvatar}>Remove photo</Button>
          </>
        }
      >
        <p style={{ margin: 0, font: 'var(--type-subhead)', color: 'var(--text-2)' }}>
          The current photo is deleted from your profile and storage.
        </p>
      </Modal>
    </div>
  );
};

export default Profile;
