import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TypingEventPayload } from './chat';

export interface TypingUser {
  userId: string;
  userName: string;
}

interface UseTypingIndicatorOptions {
  channelId: string | null;
  userId: string | null;
  userName: string;
  /** Sends a broadcast typing event on the open channel (implemented by Chat). */
  sendTyping: (payload: TypingEventPayload) => void | Promise<unknown>;
}

/** Sender resends `true` at most this often while typing continues (leading edge). */
export const TYPING_THROTTLE_MS = 2500;
/** Sender emits `false` after this long without a keystroke. */
export const TYPING_IDLE_MS = 4000;
/** Receiver drops a typing user this long after their last `true` event. */
export const TYPING_EXPIRY_MS = 5000;

/**
 * Typing state for the open channel, isolated from the message list:
 * - Outgoing: first keystroke sends immediately, then throttled to 2.5s;
 *   `false` after 4s idle, on stopTyping() (send/blur/clear/switch/unmount).
 * - Incoming: per-user 5s expiry timers refreshed by every event, so a
 *   lost "stopped" event or a closed tab can never stick the indicator.
 */
export function useTypingIndicator({ channelId, userId, userName, sendTyping }: UseTypingIndicatorOptions) {
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);

  const channelIdRef = useRef<string | null>(channelId);
  const userIdRef = useRef<string | null>(userId);
  const userNameRef = useRef(userName);
  const sendRef = useRef(sendTyping);
  sendRef.current = sendTyping;
  channelIdRef.current = channelId;
  userIdRef.current = userId;
  userNameRef.current = userName;

  const isActiveRef = useRef(false);
  const lastSentAtRef = useRef(0);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const expiryTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const broadcast = useCallback((isTyping: boolean) => {
    const ch = channelIdRef.current;
    const uid = userIdRef.current;
    if (!ch || !uid || !sendRef.current) return;
    const result = sendRef.current({
      channelId: ch,
      userId: uid,
      name: userNameRef.current || 'Someone',
      isTyping,
    });
    if (isTyping) {
      // If the channel was not joined yet the send resolves false; reset so
      // the next keystroke retries immediately instead of waiting out the throttle.
      void Promise.resolve(result).then((ok) => {
        if (ok === false) {
          isActiveRef.current = false;
          lastSentAtRef.current = 0;
        }
      }).catch(() => {
        isActiveRef.current = false;
        lastSentAtRef.current = 0;
      });
    }
  }, []);

  const stopTyping = useCallback(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (isActiveRef.current) {
      isActiveRef.current = false;
      lastSentAtRef.current = 0;
      broadcast(false);
    }
  }, [broadcast]);

  /** Call on every keystroke. Leading-edge throttle, 4s idle stop. */
  const notifyTyping = useCallback(() => {
    if (!channelIdRef.current || !userIdRef.current) return;
    const now = Date.now();
    if (!isActiveRef.current || now - lastSentAtRef.current >= TYPING_THROTTLE_MS) {
      isActiveRef.current = true;
      lastSentAtRef.current = now;
      broadcast(true);
    }
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      idleTimerRef.current = null;
      stopTyping();
    }, TYPING_IDLE_MS);
  }, [broadcast, stopTyping]);

  const removeTypingUser = useCallback((targetUserId: string) => {
    const timer = expiryTimersRef.current.get(targetUserId);
    if (timer) {
      clearTimeout(timer);
      expiryTimersRef.current.delete(targetUserId);
    }
    setTypingUsers((prev) => (prev.some((u) => u.userId === targetUserId) ? prev.filter((u) => u.userId !== targetUserId) : prev));
  }, []);

  /** Call when a message from this user arrives, or when they stop typing. */
  const clearTypingForUser = useCallback(
    (targetUserId: string) => removeTypingUser(targetUserId),
    [removeTypingUser],
  );

  const handleTypingEvent = useCallback(
    (payload: TypingEventPayload | null | undefined) => {
      if (!payload || !payload.userId) return;
      if (payload.userId === userIdRef.current) return; // ignore my own events
      if (payload.channelId && channelIdRef.current && payload.channelId !== channelIdRef.current) return;

      if (!payload.isTyping) {
        removeTypingUser(payload.userId);
        return;
      }

      const name = payload.name || 'Someone';
      setTypingUsers((prev) => {
        const existing = prev.find((u) => u.userId === payload.userId);
        if (existing) {
          return existing.userName === name
            ? prev
            : prev.map((u) => (u.userId === payload.userId ? { ...u, userName: name } : u));
        }
        return [...prev, { userId: payload.userId, userName: name }];
      });

      // Refresh the 5s expiry on every event.
      const old = expiryTimersRef.current.get(payload.userId);
      if (old) clearTimeout(old);
      const timer = setTimeout(() => removeTypingUser(payload.userId), TYPING_EXPIRY_MS);
      expiryTimersRef.current.set(payload.userId, timer);
    },
    [removeTypingUser],
  );

  // Channel switch / unmount: tell the (captured) old channel I stopped,
  // drop locals. Chat's sendTyping reads the still-live channel ref during
  // cleanup, which is still the old channel at that point.
  useEffect(() => {
    const capturedChannelId = channelId;
    const expiryTimers = expiryTimersRef.current;
    const sendTypingLatest = sendRef.current;
    const idleTimer = idleTimerRef;
    return () => {
      if (idleTimer.current) {
        clearTimeout(idleTimer.current);
        idleTimer.current = null;
      }
      if (isActiveRef.current && capturedChannelId && userIdRef.current) {
        isActiveRef.current = false;
        lastSentAtRef.current = 0;
        void sendTypingLatest?.({
          channelId: capturedChannelId,
          userId: userIdRef.current,
          name: userNameRef.current || 'Someone',
          isTyping: false,
        });
      }
      expiryTimers.forEach((timer) => clearTimeout(timer));
      expiryTimers.clear();
    };
  }, [channelId]);

  useEffect(() => {
    // Fresh channel starts with nobody typing.
    setTypingUsers([]);
    expiryTimersRef.current.forEach((timer) => clearTimeout(timer));
    expiryTimersRef.current.clear();
    isActiveRef.current = false;
    lastSentAtRef.current = 0;
  }, [channelId]);

  // Page hide/close: best-effort stop (receivers also expire after 5s).
  useEffect(() => {
    const onPageHide = () => stopTyping();
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [stopTyping]);

  return useMemo(
    () => ({ typingUsers, notifyTyping, stopTyping, handleTypingEvent, clearTypingForUser }),
    [typingUsers, notifyTyping, stopTyping, handleTypingEvent, clearTypingForUser],
  );
}

/**
 * Sentence form: "Meera is typing" / "Meera and Rohan are typing" /
 * "3 people are typing". For DMs the header uses "typing…" instead.
 */
export function formatTypingSentence(users: TypingUser[]): string {
  if (users.length === 0) return '';
  if (users.length === 1) return `${users[0].userName} is typing`;
  if (users.length === 2) return `${users[0].userName} and ${users[1].userName} are typing`;
  return `${users.length} people are typing`;
}

/** Header subtitle: DM shows "typing…", groups use the sentence form. */
export function formatTypingHeaderText(users: TypingUser[], isGroup: boolean): string {
  if (users.length === 0) return '';
  return isGroup ? formatTypingSentence(users) : 'typing…';
}
