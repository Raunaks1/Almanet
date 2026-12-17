import { supabase } from './supabase';

/**
 * Forum engagement (likes + views) data layer.
 *
 * The design-first build shipped local-only counters. This module upgrades them
 * to Supabase while staying functional before the migration is applied:
 *
 *   • When `forum_posts.likes_count` / `views_count` and `forum_likes` exist,
 *     counts are read from Postgres and kept in sync with realtime UPDATEs.
 *   • Otherwise everything lives in localStorage, and the `storage` event keeps
 *     tabs in sync, so the counter behaviour is still correct pre-migration.
 *
 * Required schema is documented in the SQL block shipped with this change:
 * the two counter columns, a `forum_likes` join table with RLS, a trigger that
 * keeps `likes_count` truthful, a `forum_record_view` RPC, and `forum_posts`
 * added to the `supabase_realtime` publication.
 */

const LOCAL_KEY = 'almanet:forum:engagement:v1';
const VIEWED_KEY = 'almanet:forum:viewed:session:v1';

export interface LocalEngagement {
  likes: number;
  views: number;
  liked: boolean;
}

export interface ForumPostUpdate {
  postId: string;
  likes: number | null;
  views: number | null;
  replies: number | null;
}

// ── Storage helpers ──────────────────────────────────────────────────────

function readJson<T extends object>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or quota exceeded — the UI keeps working in memory.
  }
}

export function readLocalEngagement(): Record<string, LocalEngagement> {
  return readJson<Record<string, LocalEngagement>>(LOCAL_KEY, {});
}

export function writeLocalEngagement(next: Record<string, LocalEngagement>): void {
  writeJson(LOCAL_KEY, next);
}

/** Persist a view and return the new local count. */
export function bumpLocalView(postId: string): number {
  const stored = readLocalEngagement();
  const current = stored[postId] ?? { likes: 0, views: 0, liked: false };
  const views = (Number(current.views) || 0) + 1;
  stored[postId] = { ...current, views };
  writeLocalEngagement(stored);
  return views;
}

/**
 * View de-duplication is per tab session: a reload doesn't inflate the count,
 * but a fresh tab does (which also makes realtime easy to verify). It lives in
 * sessionStorage — never localStorage — so state from the pre-migration local
 * fallback can't suppress the switch to server-side views.
 */
const viewedThisSession = new Set<string>();
let viewedLoaded = false;

function loadViewed(): Set<string> {
  if (viewedLoaded) return viewedThisSession;
  viewedLoaded = true;
  try {
    const raw = window.sessionStorage.getItem(VIEWED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) {
      for (const id of parsed) {
        if (typeof id === 'string') viewedThisSession.add(id);
      }
    }
  } catch {
    // Private mode — the in-memory set still prevents double counting.
  }
  return viewedThisSession;
}

function persistViewed(): void {
  try {
    window.sessionStorage.setItem(VIEWED_KEY, JSON.stringify([...viewedThisSession]));
  } catch {
    // Ignore storage failures; de-dupe still works for this page lifetime.
  }
}

export function shouldRecordView(postId: string): boolean {
  return !loadViewed().has(postId);
}

export function markViewRecorded(postId: string): void {
  loadViewed().add(postId);
  persistViewed();
}

export function subscribeToLocalEngagement(onChange: () => void): () => void {
  const handler = (event: StorageEvent) => {
    if (event.key === null || event.key === LOCAL_KEY) onChange();
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}

// ── Backend detection ────────────────────────────────────────────────────
// Two cheap HEAD requests decide which mode to run in. The result is cached
// for the lifetime of the tab, so this costs one round-trip on first use.

let backendProbe: Promise<boolean> | null = null;

export function forumEngagementBackendAvailable(): Promise<boolean> {
  backendProbe ??= detectForumEngagementBackend();
  return backendProbe;
}

async function detectForumEngagementBackend(): Promise<boolean> {
  try {
    const [counts, likes] = await Promise.all([
      supabase.from('forum_posts').select('likes_count, views_count', { head: true }).limit(1),
      supabase.from('forum_likes').select('post_id', { head: true }).limit(1),
    ]);
    return !counts.error && !likes.error;
  } catch {
    return false;
  }
}

// ── Backend reads / writes ───────────────────────────────────────────────

/** PostgREST serialises bigint counters as numbers, but accept string forms. */
function toCount(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export async function fetchLikedPostIds(postIds: string[], userId: string): Promise<Set<string>> {
  if (postIds.length === 0) return new Set();
  const { data, error } = await supabase
    .from('forum_likes')
    .select('post_id')
    .eq('user_id', userId)
    .in('post_id', postIds);
  if (error) throw error;
  return new Set(((data ?? []) as Array<{ post_id: string }>).map((row) => String(row.post_id)));
}

export async function setForumLike(
  postId: string,
  userId: string,
  liked: boolean,
): Promise<void> {
  if (liked) {
    const { error } = await supabase
      .from('forum_likes')
      .insert({ post_id: postId, user_id: userId });
    // 23505 = unique violation: a concurrent tab already recorded the like,
    // which is exactly the state we wanted. Treat it as success.
    if (error && error.code !== '23505') throw error;
    return;
  }

  const { error } = await supabase
    .from('forum_likes')
    .delete()
    .eq('post_id', postId)
    .eq('user_id', userId);
  if (error) throw error;
}

let viewFailureLogged = false;

/** Atomic view increment. Returns the new count, or null when unavailable. */
export async function recordForumView(postId: string): Promise<number | null> {
  const { data, error } = await supabase.rpc('forum_record_view', { p_post_id: postId });
  if (error) {
    if (!viewFailureLogged) {
      viewFailureLogged = true;
      console.warn('[Forums] view tracking is unavailable:', error.message);
    }
    return null;
  }
  return toCount(data);
}

let channelSeq = 0;

export function subscribeToForumEngagement(
  onUpdate: (update: ForumPostUpdate) => void,
): () => void {
  const channel = supabase
    .channel(`forum-engagement:${(channelSeq += 1)}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'forum_posts' },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (typeof row.id !== 'string') return;
        onUpdate({
          postId: row.id,
          likes: toCount(row.likes_count),
          views: toCount(row.views_count),
          replies: toCount(row.replies_count),
        });
      },
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
