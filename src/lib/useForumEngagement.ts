import { useCallback, useEffect, useRef, useState } from 'react';
import {
  bumpLocalView,
  fetchLikedPostIds,
  forumEngagementBackendAvailable,
  markViewRecorded,
  readLocalEngagement,
  recordForumView,
  setForumLike,
  shouldRecordView,
  subscribeToForumEngagement,
  subscribeToLocalEngagement,
  writeLocalEngagement,
  type ForumPostUpdate,
} from './forumEngagement';

export interface EngagementPost {
  id: string;
  likes_count?: number;
  views_count?: number;
}

export interface PostEngagement {
  liked: boolean;
  likes: number;
  views: number;
  /** Increments on each like; keys the heart so the pop replays. */
  tick: number;
}

/** `pending` while the schema probe runs; `local` is the pre-migration fallback. */
export type EngagementMode = 'pending' | 'local' | 'realtime';

export interface ForumEngagementOptions {
  onError?: (message: string) => void;
  /** Realtime `forum_posts` changes the page also cares about (reply counts). */
  onServerUpdate?: (update: ForumPostUpdate) => void;
}

export interface ForumEngagementResult {
  engagement: Record<string, PostEngagement>;
  mode: EngagementMode;
  toggleLike: (postId: string) => void;
  registerView: (postId: string) => void;
}

const EMPTY: PostEngagement = { liked: false, likes: 0, views: 0, tick: 0 };

const baselineFor = (post?: EngagementPost): PostEngagement => ({
  liked: false,
  likes: Number(post?.likes_count ?? 0) || 0,
  views: Number(post?.views_count ?? 0) || 0,
  tick: 0,
});

function messageFor(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Please try again.';
}

/**
 * Likes + views for the forum feed.
 *
 * Optimistic locally, then persisted to Supabase when the engagement schema is
 * present. Without the schema, counts are stored per browser and synced across
 * tabs through the `storage` event. In Supabase mode, `forum_posts` UPDATEs are
 * streamed over realtime so everyone's counts move without a refresh.
 */
export function useForumEngagement(
  posts: EngagementPost[],
  userId: string | null,
  options: ForumEngagementOptions = {},
): ForumEngagementResult {
  const [entries, setEntries] = useState<Record<string, PostEngagement>>({});
  const [mode, setMode] = useState<EngagementMode>('pending');

  const entriesRef = useRef(entries);
  const postsRef = useRef(posts);
  const userIdRef = useRef(userId);
  const onErrorRef = useRef(options.onError);
  const onServerUpdateRef = useRef(options.onServerUpdate);
  const touchedRef = useRef<Set<string>>(new Set());
  const inFlightViewsRef = useRef<Set<string>>(new Set());
  const hydratedLocalRef = useRef(false);

  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    onErrorRef.current = options.onError;
  }, [options.onError]);

  useEffect(() => {
    onServerUpdateRef.current = options.onServerUpdate;
  }, [options.onServerUpdate]);

  /** Merge a patch into the entries map without dropping other posts. */
  const apply = useCallback(
    (updater: (prev: Record<string, PostEngagement>) => Record<string, PostEngagement>) => {
      const next = updater(entriesRef.current);
      if (next === entriesRef.current) return;
      entriesRef.current = next;
      setEntries(next);
    },
    [],
  );

  const getEntry = useCallback((postId: string): PostEngagement => {
    const existing = entriesRef.current[postId];
    if (existing) return existing;
    return baselineFor(postsRef.current.find((post) => post.id === postId));
  }, []);

  // Seed every post from the server row (0 until the columns exist).
  useEffect(() => {
    if (posts.length === 0) return;
    apply((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const post of posts) {
        if (!next[post.id]) {
          next[post.id] = baselineFor(post);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [posts, apply]);

  // Decide once whether the backend schema is live.
  useEffect(() => {
    let cancelled = false;
    forumEngagementBackendAvailable()
      .then((available) => {
        if (!cancelled) setMode(available ? 'realtime' : 'local');
      })
      .catch(() => {
        if (!cancelled) setMode('local');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Local fallback: hydrate persisted counts once.
  useEffect(() => {
    if (mode !== 'local' || hydratedLocalRef.current) return;
    hydratedLocalRef.current = true;
    const stored = readLocalEngagement();
    apply((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [postId, value] of Object.entries(stored)) {
        next[postId] = {
          liked: Boolean(value.liked),
          likes: Number(value.likes) || 0,
          views: Number(value.views) || 0,
          tick: next[postId]?.tick ?? 0,
        };
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [mode, apply]);

  // Supabase mode: which posts has this user already liked?
  useEffect(() => {
    if (mode !== 'realtime' || !userId || posts.length === 0) return;
    let cancelled = false;
    const ids = posts.map((post) => post.id);

    fetchLikedPostIds(ids, userId)
      .then((likedIds) => {
        if (cancelled) return;
        apply((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const id of ids) {
            // Don't clobber a toggle the user just made while this loaded.
            if (touchedRef.current.has(id)) continue;
            const current = next[id] ?? EMPTY;
            if (current.liked === likedIds.has(id)) continue;
            next[id] = { ...current, liked: likedIds.has(id) };
            changed = true;
          }
          return changed ? next : prev;
        });
      })
      .catch((error) => {
        console.warn('[Forums] could not load likes:', error);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, userId, posts, apply]);

  // Supabase mode: stream counter updates from other users.
  useEffect(() => {
    if (mode !== 'realtime') return;
    return subscribeToForumEngagement((update) => {
      if (update.replies !== null) onServerUpdateRef.current?.(update);

      apply((prev) => {
        const current = prev[update.postId];
        if (!current) return prev;
        const likes = update.likes ?? current.likes;
        const views = update.views ?? current.views;
        if (likes === current.likes && views === current.views) return prev;
        return { ...prev, [update.postId]: { ...current, likes, views } };
      });
    });
  }, [mode, apply]);

  // Local fallback: another tab changed the counts.
  useEffect(() => {
    if (mode !== 'local') return;
    return subscribeToLocalEngagement(() => {
      const stored = readLocalEngagement();
      apply((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [postId, value] of Object.entries(stored)) {
          next[postId] = {
            liked: Boolean(value.liked),
            likes: Number(value.likes) || 0,
            views: Number(value.views) || 0,
            tick: next[postId]?.tick ?? 0,
          };
          changed = true;
        }
        return changed ? next : prev;
      });
    });
  }, [mode, apply]);

  const toggleLike = useCallback(
    (postId: string) => {
      if (mode === 'pending') return;

      const current = getEntry(postId);
      const liked = !current.liked;
      const likes = Math.max(0, current.likes + (liked ? 1 : -1));
      touchedRef.current.add(postId);

      apply((prev) => ({
        ...prev,
        [postId]: { ...current, liked, likes, tick: liked ? current.tick + 1 : current.tick },
      }));

      if (mode === 'local') {
        const stored = readLocalEngagement();
        stored[postId] = { likes, views: current.views, liked };
        writeLocalEngagement(stored);
        return;
      }

      const activeUserId = userIdRef.current;
      if (!activeUserId) {
        apply((prev) => {
          const entry = prev[postId];
          if (!entry || entry.liked !== liked) return prev;
          return { ...prev, [postId]: { ...entry, liked: current.liked, likes: current.likes } };
        });
        onErrorRef.current?.('Your session is still loading. Try again in a moment.');
        return;
      }

      void setForumLike(postId, activeUserId, liked).catch((error: unknown) => {
        console.warn('[Forums] like failed:', error);
        // Roll back only if the UI still shows the value this request wrote.
        apply((prev) => {
          const entry = prev[postId];
          if (!entry || entry.liked !== liked) return prev;
          return {
            ...prev,
            [postId]: {
              ...entry,
              liked: current.liked,
              likes: current.likes,
              tick: current.tick,
            },
          };
        });
        onErrorRef.current?.(messageFor(error));
      });
    },
    [mode, apply, getEntry],
  );

  const registerView = useCallback(
    (postId: string) => {
      if (mode === 'pending') return;
      if (inFlightViewsRef.current.has(postId) || !shouldRecordView(postId)) return;

      const baseline = getEntry(postId);

      if (mode === 'local') {
        markViewRecorded(postId);
        const views = bumpLocalView(postId);
        apply((prev) => ({
          ...prev,
          [postId]: { ...(prev[postId] ?? baseline), views },
        }));
        return;
      }

      // Optimistic bump, then adopt the authoritative counter from Postgres.
      // The view is only marked as seen once the RPC succeeds, so a failed
      // call can be retried instead of being suppressed for the session.
      inFlightViewsRef.current.add(postId);
      apply((prev) => ({
        ...prev,
        [postId]: { ...(prev[postId] ?? baseline), views: baseline.views + 1 },
      }));

      void recordForumView(postId)
        .then((views) => {
          if (views === null) return;
          markViewRecorded(postId);
          apply((prev) => {
            const entry = prev[postId];
            if (!entry || entry.views === views) return prev;
            return { ...prev, [postId]: { ...entry, views } };
          });
        })
        .finally(() => {
          inFlightViewsRef.current.delete(postId);
        });
    },
    [mode, apply, getEntry],
  );

  return { engagement: entries, mode, toggleLike, registerView };
}
