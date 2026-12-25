import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  Ban,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Search,
  Send,
  Trash2,
  UserRound,
} from 'lucide-react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  ChatMessageError,
  DMChannelError,
  EDIT_WINDOW_MS,
  deleteMessage,
  editMessage,
  fetchChannelMemberIds,
  fetchChannelsForUser,
  fetchLatestMessages,
  fetchMessages,
  getOrCreateBatchChannels,
  getOrCreateDMChannel,
  isReceiptFunctionMissing,
  markDeliveredOnLoadOnce,
  markRead,
  normalizeMessageRow,
  scheduleMarkDelivered,
  searchUsers,
  sendMessage,
  sendTypingEvent,
  subscribeToChatChannel,
} from '../lib/chat';
import type { ChannelWithMeta, Message } from '../lib/chat';
import { getMessageStatus, getMessageStatusCounts } from '../lib/messageStatus';
import type { MessageStatus } from '../lib/messageStatus';
import {
  formatTypingHeaderText,
  formatTypingSentence,
  useTypingIndicator,
} from '../lib/useTypingIndicator';
import type { TypingUser } from '../lib/useTypingIndicator';
import { MessageStatusTicks } from '../components/MessageStatusTicks';
import { Avatar, Button, Menu, Modal, Skeleton, useToast } from '../components/ui';
import { cx } from '../components/ui/internal';
import { SPRING } from '../lib/motion';
import styles from './Chat.module.css';

/* ─── Helpers ─── */

function sortMessages(msgs: Message[]): Message[] {
  return [...msgs].sort((a, b) => {
    const diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (diff !== 0) return diff;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

function logReceiptError(scope: string, err: unknown): void {
  // Codes/names only — never payloads or message content.
  const code = (err as { code?: string } | null)?.code;
  const name = err instanceof Error ? err.name : typeof err;
  console.error(scope, code ?? name);
}

/* ─── Memoised message row (status-only updates re-render just this row) ─── */

interface MessageRowProps {
  msg: Message;
  isMine: boolean;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  showSenderName: boolean;
  tailClass: string;
  status: MessageStatus | null;
  readCount: number;
  recipientCount: number;
  isGroup: boolean;
  reduced: boolean;
  isEditing: boolean;
  isSaving: boolean;
  actionsOpen: boolean;
  onRetry: (msg: Message) => void;
  onOpenActions: (msg: Message, anchor: DOMRect, trigger: HTMLButtonElement | null) => void;
  onSaveEdit: (id: string, content: string) => void;
  onCancelEdit: () => void;
}

const formatClock = (value: string) =>
  new Date(value).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

const MessageRow = memo(function MessageRow({
  msg,
  isMine,
  isFirstInGroup,
  isLastInGroup,
  showSenderName,
  tailClass,
  status,
  readCount,
  recipientCount,
  isGroup,
  reduced,
  isEditing,
  isSaving,
  actionsOpen,
  onRetry,
  onOpenActions,
  onSaveEdit,
  onCancelEdit,
}: MessageRowProps) {
  const isDeleted = Boolean(msg.deleted_at);
  const [draft, setDraft] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editNotice, setEditNotice] = useState<string | null>(null);
  const editAreaRef = useRef<HTMLTextAreaElement>(null);
  const wasEditingRef = useRef(false);
  const lastServerContentRef = useRef(msg.content);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);

  // Open/close the inline editor. Only the transition opens it, so a realtime
  // content update never overwrites the user's draft.
  useEffect(() => {
    if (isEditing && !wasEditingRef.current) {
      setDraft(msg.content);
      setEditError(null);
      setEditNotice(null);
      requestAnimationFrame(() => editAreaRef.current?.focus());
    } else if (!isEditing && wasEditingRef.current) {
      setDraft('');
      setEditError(null);
      setEditNotice(null);
    }
    wasEditingRef.current = isEditing;
  }, [isEditing, msg.content]);

  // A message deleted elsewhere can no longer be edited: close the editor.
  useEffect(() => {
    if (isDeleted && isEditing) onCancelEdit();
  }, [isDeleted, isEditing, onCancelEdit]);

  // The same message changed on another device while this editor is open.
  useEffect(() => {
    if (msg.content !== lastServerContentRef.current) {
      if (isEditing) setEditNotice('This message was updated elsewhere');
      lastServerContentRef.current = msg.content;
    }
  }, [msg.content, isEditing]);

  // Auto-grow the editor.
  useEffect(() => {
    const el = editAreaRef.current;
    if (!el || !isEditing) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draft, isEditing]);

  // Never leave a long-press timer behind.
  useEffect(
    () => () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    },
    [],
  );

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  const onBubblePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isMine || isDeleted || isEditing || isSaving || msg.status || e.pointerType !== 'touch') return;
    cancelLongPress();
    pressStartRef.current = { x: e.clientX, y: e.clientY };
    const rect = e.currentTarget.getBoundingClientRect();
    longPressTimerRef.current = setTimeout(() => {
      longPressTimerRef.current = null;
      pressStartRef.current = null;
      onOpenActions(msg, rect, null);
    }, 450);
  };

  const onBubblePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pressStartRef.current;
    if (!start) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) cancelLongPress();
  };

  const saveEdit = () => {
    const text = draft.trim();
    if (!text) {
      setEditError('To remove a message, use Delete');
      return;
    }
    if (text === msg.content.trim()) {
      onCancelEdit();
      return;
    }
    if (text.length > 4000) {
      setEditError('Messages can be up to 4000 characters');
      return;
    }
    onSaveEdit(msg.id, text);
  };

  const editedTime = msg.edited_at ? formatClock(msg.edited_at) : '';
  const showMeta = isMine || isLastInGroup || Boolean(msg.edited_at) || isDeleted;

  return (
    <motion.div
      className={cx(styles.msgRow, isMine ? styles.msgMine : styles.msgTheirs)}
      style={{ marginTop: isFirstInGroup ? 6 : 1 }}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0.1 } : SPRING}
    >
      {isMine && !isDeleted && !isEditing && !isSaving && !msg.status && (
        <button
          type="button"
          className={cx(styles.actionsBtn, actionsOpen && styles.actionsBtnActive)}
          aria-label="Message actions"
          aria-haspopup="menu"
          onClick={(e) => onOpenActions(msg, e.currentTarget.getBoundingClientRect(), e.currentTarget)}
        >
          <span className={styles.actionsBtnFace} aria-hidden="true">
            <MoreHorizontal size={16} strokeWidth={1.75} />
          </span>
        </button>
      )}
      <div className={styles.msgStack}>
        {!isMine && showSenderName && <span className={styles.senderName}>{msg.sender_name}</span>}
        <div
          className={cx(
            styles.bubble,
            isMine ? styles.bubbleMine : styles.bubbleTheirs,
            tailClass,
            isDeleted && styles.bubbleDeleted,
            isEditing && styles.bubbleEditing,
            isMine && !isDeleted && !isEditing && styles.bubbleOwnActions,
          )}
          onPointerDown={onBubblePointerDown}
          onPointerMove={onBubblePointerMove}
          onPointerUp={cancelLongPress}
          onPointerCancel={cancelLongPress}
          onPointerLeave={cancelLongPress}
          onContextMenu={(e) => {
            if (isMine && !isDeleted && window.matchMedia('(hover: none)').matches) e.preventDefault();
          }}
        >
          {isEditing ? (
            <div className={styles.editor}>
              <textarea
                ref={editAreaRef}
                className={styles.editArea}
                value={draft}
                maxLength={4000}
                aria-label="Edit message"
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (editError) setEditError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    saveEdit();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    onCancelEdit();
                  }
                }}
              />
              {draft.length >= 3600 && <span className={styles.editCounter}>{draft.length}/4000</span>}
              {editError && <p className={styles.editError} role="alert">{editError}</p>}
              {editNotice && <p className={styles.editNotice}>{editNotice}</p>}
              <div className={styles.editActions}>
                <button type="button" className={styles.editBtn} onClick={onCancelEdit}>
                  Cancel
                </button>
                <button type="button" className={cx(styles.editBtn, styles.editBtnPrimary)} onClick={saveEdit}>
                  Save
                </button>
              </div>
            </div>
          ) : isDeleted ? (
            <span className={styles.tombstone}>
              <Ban size={13} strokeWidth={1.75} aria-hidden="true" />
              This message was deleted
            </span>
          ) : (
            <span key={msg.content} className={styles.msgText}>{msg.content}</span>
          )}
        </div>
        {showMeta && (
          <span className={styles.msgMeta}>
            <span>{formatClock(msg.created_at)}</span>
            {msg.edited_at && !isDeleted && (
              <span className={styles.editedLabel} title={`Edited at ${editedTime}`}>
                edited
                <span className={styles.visuallyHidden}> at {editedTime}</span>
              </span>
            )}
            {isSaving && <span className={styles.savingLabel} role="status">Saving…</span>}
            {isMine && status && !isDeleted && (
              <MessageStatusTicks
                status={status}
                isGroup={isGroup}
                readCount={readCount}
                recipientCount={recipientCount}
                onRetry={status === 'failed' ? () => onRetry(msg) : undefined}
              />
            )}
          </span>
        )}
      </div>
    </motion.div>
  );
});

/* ─── Typing bubble ─── */

const TypingBubble = memo(function TypingBubble({ users, isGroup, reduced }: { users: TypingUser[]; isGroup: boolean; reduced: boolean }) {
  return (
    <motion.div
      className={cx(styles.msgRow, styles.msgTheirs)}
      style={{ marginTop: 6, transformOrigin: 'bottom left' }}
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0.08 : 0.15, ease: 'easeOut' }}
      aria-hidden="true"
    >
      <div className={styles.msgStack}>
        {isGroup && <span className={styles.senderName}>{formatTypingSentence(users)}</span>}
        <div className={cx(styles.bubble, styles.bubbleTheirs)}>
          <span className={styles.typingDots}>
            <span className={styles.typingDot} />
            <span className={styles.typingDot} />
            <span className={styles.typingDot} />
          </span>
        </div>
      </div>
    </motion.div>
  );
});

/* ─── Chat ─── */

const Chat: React.FC = () => {
  const navigate = useNavigate();
  const { channelId: urlChannelId } = useParams<{ channelId?: string }>();
  const [searchParams] = useSearchParams();
  const reduced = useReducedMotion() ?? false;

  // Auth & Profile
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [currentProfile, setCurrentProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const currentUserId = (currentUser?.id as string | undefined) ?? null;
  const myName = currentProfile?.full_name || 'User';

  // Channels
  const [channels, setChannels] = useState<ChannelWithMeta[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [channelsLoading, setChannelsLoading] = useState(true);
  const [recipientState, setRecipientState] = useState<{ channelId: string; ids: string[] }>({ channelId: '', ids: [] });

  // Messages
  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Edit / delete (sender only)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingMessageId, setSavingMessageId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Message | null>(null);
  const [editExpiredIds, setEditExpiredIds] = useState<Set<string>>(() => new Set());
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuMessageId, setMenuMessageId] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<DOMRect | null>(null);
  const [menuForceSheet, setMenuForceSheet] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const toast = useToast();

  // Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [conversationFilter, setConversationFilter] = useState<'all' | 'batch' | 'dm'>('all');

  // UI-only state
  const [mobilePane, setMobilePane] = useState<'list' | 'thread'>('list');
  // Local draft conversation: no DM channel is created until the first send.
  const [draftDm, setDraftDm] = useState<{ id: string; name: string; avatar?: string | null } | null>(null);
  const [draft, setDraft] = useState('');
  const [bottomVisible, setBottomVisible] = useState(true);
  const [typingAnnouncement, setTypingAnnouncement] = useState('');

  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const listSearchRef = useRef<HTMLInputElement>(null);
  const listTitleRef = useRef<HTMLHeadingElement>(null);
  const threadTitleRef = useRef<HTMLHeadingElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const chatChannelRef = useRef<RealtimeChannel | null>(null);

  // Live refs for realtime/debounced callbacks (no stale closures, no re-subscribes)
  const messagesRef = useRef<Message[]>(messages);
  messagesRef.current = messages;
  const channelsRef = useRef(channels);
  channelsRef.current = channels;
  const activeChannelIdRef = useRef(activeChannelId);
  activeChannelIdRef.current = activeChannelId;
  const mobilePaneRef = useRef(mobilePane);
  mobilePaneRef.current = mobilePane;
  const currentUserIdRef = useRef(currentUserId);
  currentUserIdRef.current = currentUserId;
  const myNameRef = useRef(myName);
  myNameRef.current = myName;
  const bottomVisibleRef = useRef(true);
  const senderNameCacheRef = useRef(new Map<string, string>());
  const markedReadRef = useRef<Record<string, string>>({});
  const markReadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markReadInFlightRef = useRef(false);
  const resyncInFlightRef = useRef(false);
  const forceScrollRef = useRef(false);
  const prevScrollChannelRef = useRef<string | null>(null);
  const prevTypingActiveRef = useRef(false);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const creatingDmRef = useRef(false);
  const editInFlightRef = useRef(false);
  const savingMessageIdRef = useRef<string | null>(null);
  savingMessageIdRef.current = savingMessageId;

  // Typing — own hook so typing events never re-render message rows
  // (rows are memoised; only header/list/bubble consume this state).
  const sendTyping = useCallback(
    (payload: Parameters<typeof sendTypingEvent>[1]) => sendTypingEvent(chatChannelRef.current, payload),
    [],
  );
  const typing = useTypingIndicator({
    channelId: activeChannelId,
    userId: currentUserId,
    userName: myName,
    sendTyping,
  });
  const typingRef = useRef(typing);
  typingRef.current = typing;
  const { typingUsers } = typing;

  /* ── Resync latest 50 (reconnect / tab visible) ── */
  const resyncChannel = useCallback(async (channelId: string) => {
    if (resyncInFlightRef.current) return;
    resyncInFlightRef.current = true;
    try {
      const latest = await fetchLatestMessages(channelId, 50);
      if (activeChannelIdRef.current !== channelId) return;
      latest.forEach((m) => {
        if (m.sender_name) senderNameCacheRef.current.set(m.sender_id, m.sender_name);
      });
      setMessages((prev) => {
        const byId = new Map(prev.map((m) => [m.id, m]));
        for (const serverMsg of latest) {
          const local = byId.get(serverMsg.id);
          if (!local) {
            byId.set(serverMsg.id, serverMsg);
          } else {
            const merged: Message = {
              ...local,
              ...serverMsg,
              sender_name: serverMsg.sender_name || local.sender_name,
            };
            if (local.status === 'sending' || local.status === 'failed') merged.status = local.status;
            // Never overwrite an in-flight optimistic edit with a fetched row.
            if (savingMessageIdRef.current === serverMsg.id) {
              merged.content = local.content;
              merged.edited_at = local.edited_at;
            }
            byId.set(serverMsg.id, merged);
          }
        }
        return sortMessages([...byId.values()]);
      });
    } catch (err) {
      logReceiptError('resync failed:', err);
    } finally {
      resyncInFlightRef.current = false;
    }
  }, []);

  /* ── Read logic: only when open + visible + focused + near bottom ── */
  const canMarkReadNow = useCallback((): boolean => {
    const channelId = activeChannelIdRef.current;
    if (!channelId || !currentUserIdRef.current) return false;
    if (document.visibilityState !== 'visible') return false;
    if (typeof document.hasFocus === 'function' && !document.hasFocus()) return false;
    if (!bottomVisibleRef.current) return false;
    // On mobile the thread only counts as open while it is on screen.
    if (window.innerWidth <= 720 && mobilePaneRef.current !== 'thread') return false;
    return true;
  }, []);

  const attemptRead = useCallback(() => {
    if (!canMarkReadNow()) return;
    const channelId = activeChannelIdRef.current as string;
    const meId = currentUserIdRef.current as string;
    // Tombstones never require a read and never count as unread.
    const msgs = messagesRef.current.filter((m) => m.channel_id === channelId && !m.deleted_at);
    if (msgs.length === 0) return;
    const newest = msgs[msgs.length - 1];
    const latestIncoming = [...msgs].reverse().find((m) => m.sender_id !== meId);
    if (!latestIncoming) return; // my own messages are never marked read by me

    const channelMeta = channelsRef.current.find((c) => c.id === channelId);
    const alreadyMarked = markedReadRef.current[channelId] ?? '';
    const lastReadAt = channelMeta?.last_read_at ?? '';
    const markedMs = Date.parse(alreadyMarked);
    const lastReadMs = Date.parse(lastReadAt);
    const thresholdMs = Math.max(Number.isNaN(markedMs) ? -Infinity : markedMs, Number.isNaN(lastReadMs) ? -Infinity : lastReadMs);
    const threshold = Number.isFinite(thresholdMs) ? new Date(thresholdMs).toISOString() : '';
    if (Date.parse(latestIncoming.created_at) <= thresholdMs) return;

    if (markReadTimerRef.current) clearTimeout(markReadTimerRef.current);
    markReadTimerRef.current = setTimeout(() => {
      markReadTimerRef.current = null;
      if (!canMarkReadNow() || markReadInFlightRef.current) return;
      if (activeChannelIdRef.current !== channelId) return;
      const upTo = newest.created_at;
      markReadInFlightRef.current = true;
      // Optimistic unread badge (remaining = incoming after upTo).
      const remainingNow = messagesRef.current.filter(
        (m) => m.channel_id === channelId && !m.deleted_at && m.sender_id !== meId && Date.parse(m.created_at) > Date.parse(upTo),
      ).length;
      setChannels((prev) => prev.map((c) => (c.id === channelId ? { ...c, unread_count: remainingNow } : c)));
      void (async () => {
        try {
          await markRead(channelId, upTo);
          markedReadRef.current[channelId] = upTo;
        } catch (err) {
          if (isReceiptFunctionMissing(err as { code?: string; message?: string })) {
            console.error('mark_read RPC missing — run the receipt SQL first:', (err as { code?: string }).code);
          } else {
            logReceiptError('mark_read failed:', err);
          }
          // Roll the optimistic badge back to incoming-after-threshold.
          const rollback = messagesRef.current.filter(
            (m) => m.channel_id === channelId && !m.deleted_at && m.sender_id !== meId && Date.parse(m.created_at) > Date.parse(threshold),
          ).length;
          setChannels((prev) => prev.map((c) => (c.id === channelId ? { ...c, unread_count: rollback } : c)));
        } finally {
          markReadInFlightRef.current = false;
        }
      })();
    }, 300);
  }, [canMarkReadNow]);
  const attemptReadRef = useRef(attemptRead);
  attemptReadRef.current = attemptRead;

  useEffect(() => {
    attemptRead();
  }, [messages, activeChannelId, bottomVisible, mobilePane, attemptRead]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        const ch = activeChannelIdRef.current;
        if (ch) {
          scheduleMarkDelivered(ch);
          void resyncChannel(ch);
        }
        attemptReadRef.current();
      }
    };
    const onFocus = () => attemptReadRef.current();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [resyncChannel]);

  /* ── Bottom proximity via IntersectionObserver (80px rootMargin) ── */
  useEffect(() => {
    setBottomVisible(true);
    bottomVisibleRef.current = true;
    const container = messagesContainerRef.current;
    const target = endRef.current;
    if (!container || !target || !activeChannelId) return;
    let observer: IntersectionObserver | null = null;
    try {
      observer = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          bottomVisibleRef.current = visible;
          setBottomVisible(visible);
        },
        { root: container, rootMargin: '0px 0px 80px 0px', threshold: 0 },
      );
      observer.observe(target);
    } catch {
      // Fall back to treating the bottom as visible.
      bottomVisibleRef.current = true;
      setBottomVisible(true);
    }
    return () => observer?.disconnect();
  }, [activeChannelId]);

  /* ── Switching conversations discards an open editor / menu ── */
  useEffect(() => {
    setEditingId(null);
    setMenuOpen(false);
  }, [activeChannelId]);

  /* ── Re-evaluate the 15-minute edit window while the actions menu is open ── */
  useEffect(() => {
    if (!menuOpen) return;
    const timer = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [menuOpen]);

  /* ── Conversation-list previews follow INSERT/UPDATE across all my
     channels (RLS-scoped), merged locally by id/time: no extra queries. ── */
  useEffect(() => {
    if (!currentUserId) return;
    const channel = supabase
      .channel('chat-list-preview')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        (payload) => {
          const row = payload.new as Record<string, unknown> | null;
          if (!row || typeof row.channel_id !== 'string') return;
          const channelId = row.channel_id;
          const createdAt = typeof row.created_at === 'string' ? row.created_at : '';
          const deleted = Boolean(row.deleted_at);
          const content = typeof row.content === 'string' ? row.content : '';
          setChannels((prev) =>
            prev.map((ch) => {
              if (ch.id !== channelId) return ch;
              // Only the latest message drives the preview.
              if (ch.last_message_at && createdAt && Date.parse(createdAt) < Date.parse(ch.last_message_at)) return ch;
              const nextContent = deleted ? '' : content;
              const nextAt = createdAt || ch.last_message_at;
              if (ch.last_message === nextContent && ch.last_message_at === nextAt && ch.last_message_deleted === deleted) {
                return ch;
              }
              return { ...ch, last_message: nextContent, last_message_at: nextAt, last_message_deleted: deleted };
            }),
          );
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [currentUserId]);

  /* ── Init: session, batch channels, channel list, delivered sweep ── */
  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate('/auth'); return; }

      setCurrentUser(session.user);

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (profile) {
        setCurrentProfile(profile);
        senderNameCacheRef.current.set(session.user.id, profile.full_name || 'User');
        await getOrCreateBatchChannels({
          id: session.user.id,
          graduation_year: profile.graduation_year,
          branch: profile.branch,
        });
      }

      let userChannels = await fetchChannelsForUser(session.user.id);
      const seen = new Set<string>();
      userChannels = userChannels.filter((ch) => {
        const duplicate = seen.has(ch.id);
        seen.add(ch.id);
        return !duplicate;
      });
      const nameSeen = new Set<string>();
      userChannels = userChannels.filter((ch) => {
        if (ch.type === 'dm') return true;
        const duplicate = nameSeen.has(ch.name);
        nameSeen.add(ch.name);
        return !duplicate;
      });

      setChannels(userChannels);
      setChannelsLoading(false);
      // App-load delivered sweep (once per page load; the shell does the same).
      markDeliveredOnLoadOnce();

      const dmUserId = searchParams.get('dm');
      if (dmUserId && dmUserId !== session.user.id) {
        // Lazy: reuse an existing DM, otherwise show a local draft thread.
        // No channel is created here, so a double effect/double click cannot
        // produce an empty duplicate channel.
        const existing = userChannels.find((ch) => ch.type === 'dm' && ch.dm_partner_id === dmUserId);
        if (existing) {
          setDraftDm(null);
          setActiveChannelId(existing.id);
        } else {
          const { data: dmProfile } = await supabase
            .from('profiles')
            .select('full_name, avatar_url')
            .eq('id', dmUserId)
            .single();
          setActiveChannelId(null);
          setMessages([]);
          setDraftDm({
            id: dmUserId,
            name: dmProfile?.full_name || 'User',
            avatar: dmProfile?.avatar_url ?? null,
          });
        }
        setMobilePane('thread');
        setLoading(false);
        return;
      }

      if (urlChannelId) {
        setActiveChannelId(urlChannelId);
        setMobilePane('thread');
      } else if (userChannels.length > 0) {
        setActiveChannelId(userChannels[0].id);
      }

      setLoading(false);
    };
    init();
  }, [navigate, urlChannelId, searchParams]);

  /* ── Load messages + ONE realtime subscription for the open channel ── */
  useEffect(() => {
    if (!activeChannelId || !currentUserId) return;
    let cancelled = false;
    let hasSubscribed = false;
    const channelId = activeChannelId;

    const loadMessages = async () => {
      setMessagesLoading(true);
      setLoadError(false);
      try {
        const msgs = await fetchMessages(channelId);
        if (cancelled) return;
        msgs.forEach((m) => {
          if (m.sender_name) senderNameCacheRef.current.set(m.sender_id, m.sender_name);
        });
        setMessages((prev) => {
          // Keep local optimistic/failed messages the fetch doesn't know about
          // yet (e.g. the first send right after a draft DM is created).
          const byId = new Map(msgs.map((m) => [m.id, m]));
          for (const m of prev) {
            if (m.channel_id === channelId && !byId.has(m.id)) byId.set(m.id, m);
          }
          return sortMessages([...byId.values()]);
        });
      } catch (err) {
        if (cancelled) return;
        logReceiptError('load messages failed:', err);
        setLoadError(true);
        setMessages([]);
      } finally {
        if (!cancelled) setMessagesLoading(false);
      }
    };
    loadMessages();

    fetchChannelMemberIds(channelId).then((ids) => {
      if (cancelled) return;
      if (ids.length > 0) setRecipientState({ channelId, ids });
    });

    const upsertIncoming = (incoming: Message) => {
      setMessages((prev) => {
        const existing = prev.find((m) => m.id === incoming.id);
        if (!existing) return sortMessages([...prev, incoming]);
        // Realtime echo of my optimistic send: merge, never duplicate.
        const merged: Message = { ...existing, ...incoming, sender_name: incoming.sender_name || existing.sender_name };
        delete merged.status;
        return sortMessages(prev.map((m) => (m.id === incoming.id ? merged : m)));
      });
    };

    const channel = subscribeToChatChannel(channelId, {
      onInsert: (row) => {
        if (cancelled) return;
        const incoming = normalizeMessageRow(row);
        if (!incoming.id || incoming.channel_id !== channelId) return;
        if (incoming.sender_id !== currentUserId) {
          scheduleMarkDelivered(channelId);
          typingRef.current.clearTypingForUser(incoming.sender_id);
        }
        const cachedName = senderNameCacheRef.current.get(incoming.sender_id);
        upsertIncoming({ ...incoming, sender_name: cachedName || (incoming.sender_id === currentUserId ? myNameRef.current : 'Unknown') });
        if (!cachedName && incoming.sender_id !== currentUserId) {
          void (async () => {
            const { data: senderProfile } = await supabase.from('profiles').select('full_name').eq('id', incoming.sender_id).single();
            if (cancelled || !senderProfile?.full_name) return;
            senderNameCacheRef.current.set(incoming.sender_id, senderProfile.full_name);
            setMessages((prev) => prev.map((m) => (m.id === incoming.id ? { ...m, sender_name: senderProfile.full_name } : m)));
          })();
        }
      },
      onUpdate: (row) => {
        if (cancelled) return;
        const upd = normalizeMessageRow(row);
        if (!upd.id) return;
        setMessages((prev) => {
          let changed = false;
          const next = prev.map((m) => {
            if (m.id !== upd.id) return m;
            changed = true;
            const localEdited = m.edited_at ? Date.parse(m.edited_at) : -Infinity;
            const incomingEdited = upd.edited_at ? Date.parse(upd.edited_at) : -Infinity;
            // Keep an in-flight optimistic edit (or a newer local edit) over a
            // stale receipt update.
            const keepLocalContent = savingMessageIdRef.current === m.id || localEdited > incomingEdited;
            return {
              ...m,
              content: keepLocalContent ? m.content : upd.content,
              edited_at: keepLocalContent ? m.edited_at : (upd.edited_at ?? null),
              // A soft delete is final: never resurrect it from a stale row.
              deleted_at: m.deleted_at ?? upd.deleted_at ?? null,
              delivered_to: upd.delivered_to,
              read_by: upd.read_by,
              created_at: upd.created_at || m.created_at,
              status: m.status === 'sending' || m.status === 'failed' ? m.status : undefined,
            };
          });
          return changed ? next : prev;
        });
      },
      onTyping: (payload) => {
        if (!cancelled) typingRef.current.handleTypingEvent(payload);
      },
      onStatus: (status) => {
        if (cancelled) return;
        if (status === 'SUBSCRIBED') {
          if (hasSubscribed) {
            // Reconnected: resync statuses and re-mark delivered.
            scheduleMarkDelivered(channelId, { immediate: true });
            void resyncChannel(channelId);
          }
          hasSubscribed = true;
        }
      },
    });
    chatChannelRef.current = channel;

    return () => {
      cancelled = true;
      if (chatChannelRef.current === channel) chatChannelRef.current = null;
      void supabase.removeChannel(channel);
      if (markReadTimerRef.current) {
        clearTimeout(markReadTimerRef.current);
        markReadTimerRef.current = null;
      }
    };
  }, [activeChannelId, currentUserId, reloadKey, resyncChannel]);

  /* ── Sending (optimistic, client id, retry-idempotent) ── */
  const deliverMessage = useCallback(
    async (id: string, content: string) => {
      const channelId = activeChannelIdRef.current;
      const senderId = currentUserIdRef.current;
      if (!channelId || !senderId) return;
      try {
        const res = await sendMessage(channelId, senderId, content, id);
        if (res.ok) {
          setMessages((prev) =>
            sortMessages(
              prev.map((m) =>
                m.id === id
                  ? {
                      ...m,
                      status: undefined,
                      created_at: res.message?.created_at || m.created_at,
                      delivered_to: res.message?.delivered_to ?? m.delivered_to,
                      read_by: res.message?.read_by ?? m.read_by,
                    }
                  : m,
              ),
            ),
          );
        } else {
          // Only fail if the realtime echo has not already proven success.
          setMessages((prev) => prev.map((m) => (m.id === id && m.status === 'sending' ? { ...m, status: 'failed' as MessageStatus } : m)));
        }
      } catch (err) {
        logReceiptError('send failed:', err);
        setMessages((prev) => prev.map((m) => (m.id === id && m.status === 'sending' ? { ...m, status: 'failed' as MessageStatus } : m)));
      }
    },
    [],
  );

  const handleSend = useCallback(
    async (text: string) => {
      const channelId = activeChannelIdRef.current;
      const senderId = currentUserIdRef.current;
      if (!channelId || !senderId || !text.trim()) return;
      typingRef.current.stopTyping(); // sending clears my typing immediately

      const content = text.trim();
      const clientId = crypto.randomUUID();
      const optimistic: Message = {
        id: clientId,
        channel_id: channelId,
        content,
        sender_id: senderId,
        sender_name: myNameRef.current,
        created_at: new Date().toISOString(),
        delivered_to: [],
        read_by: [],
        status: 'sending',
      };
      forceScrollRef.current = true;
      setMessages((prev) => sortMessages([...prev, optimistic]));
      await deliverMessage(clientId, content);
    },
    [deliverMessage],
  );

  const retryMessage = useCallback(
    async (msg: Message) => {
      if (!activeChannelIdRef.current || !currentUserIdRef.current) return;
      typingRef.current.stopTyping();
      forceScrollRef.current = true;
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, status: 'sending' as MessageStatus } : m)));
      await deliverMessage(msg.id, msg.content);
    },
    [deliverMessage],
  );

  /* ── Edit / delete handlers (own messages only; the DB enforces the rest) ── */

  const handleOpenActions = useCallback((msg: Message, anchor: DOMRect, trigger: HTMLButtonElement | null) => {
    menuTriggerRef.current = trigger;
    setMenuMessageId(msg.id);
    setMenuAnchor(anchor);
    // Long-press (no trigger element) always uses the touch bottom sheet.
    setMenuForceSheet(trigger === null);
    setNowTick(Date.now());
    setMenuOpen(true);
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingId(null);
  }, []);

  const handleSaveEdit = useCallback(
    async (id: string, content: string) => {
      const me = currentUserIdRef.current;
      // Ignore a second Save while one is in flight.
      if (!me || editInFlightRef.current) return;
      const original = messagesRef.current.find((m) => m.id === id);
      if (!original) return;

      editInFlightRef.current = true;
      setEditingId(null);
      setSavingMessageId(id);
      // Optimistic: show the new text with a subtle "Saving…" state.
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, content } : m)));

      try {
        const result = await editMessage(id, content, me);
        // Server content/edited_at are the final value.
        setMessages((prev) =>
          prev.map((m) =>
            m.id === id ? { ...m, content: result.content, edited_at: result.edited_at ?? new Date().toISOString() } : m,
          ),
        );
      } catch (err) {
        // Roll back and close the editor.
        setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, content: original.content } : m)));
        const kind = err instanceof ChatMessageError ? err.kind : 'unknown';
        if (kind === 'edit-window' || kind === 'not-found') {
          setEditExpiredIds((prev) => new Set(prev).add(id));
        }
        toast.show({
          title: kind === 'edit-window' ? "You can't edit this message anymore" : "Couldn't edit message",
          description: kind === 'edit-window' ? 'The 15-minute edit window has passed.' : 'Please try again.',
          variant: 'danger',
        });
      } finally {
        editInFlightRef.current = false;
        setSavingMessageId(null);
      }
    },
    [toast],
  );

  const handleConfirmDelete = useCallback(async () => {
    const target = deleteTarget;
    const me = currentUserIdRef.current;
    if (!target || !me) return;
    setDeleteTarget(null);
    const optimisticAt = new Date().toISOString();
    setMessages((prev) => prev.map((m) => (m.id === target.id ? { ...m, deleted_at: optimisticAt } : m)));
    try {
      const result = await deleteMessage(target.id, me);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === target.id ? { ...m, deleted_at: result.deleted_at ?? optimisticAt, content: '' } : m,
        ),
      );
    } catch (err) {
      setMessages((prev) => prev.map((m) => (m.id === target.id ? { ...m, deleted_at: null } : m)));
      console.error('Message delete failed:', err instanceof ChatMessageError ? err.kind : 'unknown');
      toast.show({ title: "Couldn't delete message", description: 'Please try again.', variant: 'danger' });
    }
  }, [deleteTarget, toast]);

  /* ── Typing announcement (once, when typing starts) ── */
  useEffect(() => {
    if (typingUsers.length > 0) {
      if (!prevTypingActiveRef.current) setTypingAnnouncement(formatTypingSentence(typingUsers));
      prevTypingActiveRef.current = true;
    } else {
      prevTypingActiveRef.current = false;
      setTypingAnnouncement('');
    }
  }, [typingUsers]);

  /* ── Search users ── */
  useEffect(() => {
    if (!searchQuery.trim() || !currentUserId) {
      setSearchResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      const results = await searchUsers(searchQuery, currentUserId);
      setSearchResults(results);
    }, 300);
    return () => clearTimeout(timeout);
  }, [searchQuery, currentUserId]);

  /* ── Auto-scroll only when near bottom (or channel switch / own send) ──
     Keyed on the last message id + count, so edits/deletes never scroll. */
  const lastMessage = messages[messages.length - 1];
  const scrollKey = `${messages.length}:${lastMessage?.id ?? ''}`;
  useEffect(() => {
    if (!activeChannelId) return;
    const channelChanged = prevScrollChannelRef.current !== activeChannelId;
    prevScrollChannelRef.current = activeChannelId;
    if (messagesLoading) return;
    if (channelChanged) {
      endRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
      bottomVisibleRef.current = true;
      setBottomVisible(true);
      return;
    }
    if (forceScrollRef.current) {
      forceScrollRef.current = false;
      endRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'end' });
      return;
    }
    if (bottomVisibleRef.current) {
      endRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'end' });
    }
  }, [scrollKey, typingUsers, activeChannelId, messagesLoading, reduced]);

  // Auto-grow composer up to 5 lines
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '0px';
    const max = 1.35 * 16 * 5 + 16;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
  }, [draft]);

  const handleStartDM = (otherUser: any) => {
    if (!currentUserId) return;
    setShowSearch(false);
    setSearchQuery('');
    const existing = channelsRef.current.find((ch) => ch.type === 'dm' && ch.dm_partner_id === otherUser.id);
    if (existing) {
      setDraftDm(null);
      setActiveChannelId(existing.id);
    } else {
      // Draft only: the DM channel is created on the first send.
      setActiveChannelId(null);
      setMessages([]);
      setDraftDm({ id: otherUser.id, name: otherUser.full_name, avatar: otherUser.avatar_url ?? null });
    }
    setMobilePane('thread');
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (!value.trim()) typingRef.current.stopTyping();
    else typingRef.current.notifyTyping();
  };

  const activeChannel = channels.find((ch) => ch.id === activeChannelId)
    ?? (draftDm
      ? ({
          id: `draft:${draftDm.id}`,
          name: draftDm.name,
          type: 'dm',
          created_at: '',
          dm_partner_id: draftDm.id,
          dm_partner_name: draftDm.name,
          dm_partner_avatar: draftDm.avatar,
        } as ChannelWithMeta)
      : undefined);
  const isGroupActive = !!activeChannel && activeChannel.type !== 'dm';
  const effectiveRecipientIds = useMemo(() => {
    if (recipientState.channelId === activeChannelId && recipientState.ids.length > 0) return recipientState.ids;
    return activeChannel?.dm_partner_id ? [activeChannel.dm_partner_id] : [];
  }, [recipientState, activeChannelId, activeChannel?.dm_partner_id]);

  const getChannelDisplayName = (ch: ChannelWithMeta) => {
    if (ch.type === 'dm') return ch.dm_partner_name || 'Direct Message';
    return ch.name;
  };

  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m`;
    if (diffHours < 24) return `${diffHours}h`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const groupMessagesByDate = (msgs: Message[]) => {
    const groups: { date: string; messages: Message[] }[] = [];
    let currentDate = '';
    for (const msg of msgs) {
      const d = new Date(msg.created_at).toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric',
      });
      if (d !== currentDate) {
        currentDate = d;
        groups.push({ date: d, messages: [msg] });
      } else {
        groups[groups.length - 1].messages.push(msg);
      }
    }
    return groups;
  };

  const sendDraft = async () => {
    const text = draft.trim();
    if (!text) return;

    // Draft DM: create (or reuse) the channel now, on the first send, via
    // the atomic get_or_create_dm RPC.
    if (draftDm && !activeChannelId) {
      if (!currentUserId || creatingDmRef.current) return;
      creatingDmRef.current = true;
      try {
        const channelId = await getOrCreateDMChannel(draftDm.id);
        activeChannelIdRef.current = channelId;
        setActiveChannelId(channelId);
        setDraftDm(null);
        try {
          setChannels(await fetchChannelsForUser(currentUserId));
        } catch {
          // The thread still opens; the list refreshes on the next load.
        }
      } catch (err) {
        toast.show({
          title: err instanceof DMChannelError ? err.message : 'Could not start the chat',
          description: 'Please try again.',
          variant: 'danger',
        });
        return;
      } finally {
        creatingDmRef.current = false;
      }
    }

    setDraft('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    await handleSend(text);
  };

  if (loading) {
    return (
      <div className={styles.wrap} aria-busy="true" aria-label="Loading messages">
        <div className={styles.panes}>
          <aside className={styles.listPane}>
            <div className={styles.listHeader}>
              <Skeleton width={120} height={24} radius={8} />
              <Skeleton height={40} radius={999} />
            </div>
            <div className={styles.listScroll}>
              {Array.from({ length: 7 }, (_, i) => (
                <div key={i} className={styles.skelRow}>
                  <Skeleton width={44} height={44} radius="circle" />
                  <div className={styles.skelCol}>
                    <Skeleton width="60%" height={14} />
                    <Skeleton width="85%" height={12} />
                  </div>
                </div>
              ))}
            </div>
          </aside>
          <section className={styles.threadPane}>
            <div className={styles.threadHeader}>
              <Skeleton width={40} height={40} radius="circle" />
              <div style={{ flex: 1 }}><Skeleton width={160} height={16} /><div style={{ height: 6 }} /><Skeleton width={100} height={12} /></div>
            </div>
            <div className={styles.skelMsgs}>
              <Skeleton width="55%" height={38} radius={18} className={styles.skelBubbleL} />
              <Skeleton width="40%" height={38} radius={18} className={styles.skelBubbleR} />
              <Skeleton width="48%" height={38} radius={18} className={styles.skelBubbleL} />
            </div>
          </section>
        </div>
      </div>
    );
  }

  const messageGroups = groupMessagesByDate(messages);
  const groupChannels = conversationFilter === 'dm' ? [] : channels.filter((ch) => ch.type !== 'dm');
  const dmChannels = conversationFilter === 'batch' ? [] : channels.filter((ch) => ch.type === 'dm');
  const threadName = activeChannel ? getChannelDisplayName(activeChannel) : draftDm?.name ?? 'Chat';
  const threadAvatar = activeChannel?.type === 'dm' ? activeChannel.dm_partner_avatar : draftDm?.avatar;

  const menuMessage = menuMessageId ? (messages.find((m) => m.id === menuMessageId) ?? null) : null;
  const canEditMenuMessage = Boolean(
    menuMessage &&
      menuMessage.sender_id === currentUserId &&
      !menuMessage.deleted_at &&
      !editExpiredIds.has(menuMessage.id) &&
      nowTick - Date.parse(menuMessage.created_at) < EDIT_WINDOW_MS,
  );

  const renderRows = (items: ChannelWithMeta[]) =>
    items.map((ch) => {
      const active = activeChannelId === ch.id;
      const name = getChannelDisplayName(ch);
      const typingHere = active && typingUsers.length > 0;
      return (
        <button
          key={ch.id}
          type="button"
          className={styles.row}
          aria-current={active ? 'true' : undefined}
          onClick={() => {
            setDraftDm(null);
            setActiveChannelId(ch.id);
            setMobilePane('thread');
            if (window.matchMedia('(max-width: 720px)').matches) {
              requestAnimationFrame(() => threadTitleRef.current?.focus({ preventScroll: true }));
            }
          }}
        >
          {active && (
            <motion.span
              layoutId={reduced ? undefined : 'chat-row-highlight'}
              className={styles.rowHighlight}
              aria-hidden="true"
              transition={reduced ? { duration: 0.12 } : SPRING}
            />
          )}
          <span className={styles.rowInner}>
            <Avatar name={name} src={ch.type === 'dm' ? ch.dm_partner_avatar : undefined} size="sm" alt="" />
            <span className={styles.rowBody}>
              <span className={cx(styles.rowTop, Boolean(ch.unread_count) && styles.rowUnread)}>
                <span className={styles.rowName}>{name}</span>
                {ch.last_message_at && <span className={styles.rowTime}>{formatTime(ch.last_message_at)}</span>}
              </span>
              <span className={styles.rowBottom}>
                {typingHere ? (
                  <span className={styles.listTyping}>
                    typing
                    <span className={styles.previewDots} aria-hidden="true">
                      <span className={styles.previewDot} />
                      <span className={styles.previewDot} />
                      <span className={styles.previewDot} />
                    </span>
                  </span>
                ) : ch.last_message_deleted ? (
                  <span className={cx(styles.rowPreview, styles.rowPreviewDeleted)}>This message was deleted</span>
                ) : (
                  <span className={styles.rowPreview}>
                    {ch.last_message ? (ch.last_message.length > 44 ? ch.last_message.slice(0, 44) + '…' : ch.last_message) : 'No messages yet'}
                  </span>
                )}
                {(ch.unread_count ?? 0) > 0 && (
                  <span className={styles.unread} aria-label={`${ch.unread_count} unread`}>
                    {ch.unread_count}
                  </span>
                )}
              </span>
            </span>
          </span>
        </button>
      );
    });

  return (
    <div className={cx(styles.wrap, mobilePane === 'thread' && styles.mobileThread)}>
      <div className={styles.panes}>
        {/* Conversation list */}
        <aside className={styles.listPane} aria-label="Conversations">
          <div className={styles.listHeader}>
            <div className={styles.listTitleRow}>
              <h1 ref={listTitleRef} tabIndex={-1} className={styles.listTitle}>Messages</h1>
              <Button variant="tinted" size="sm" className={styles.composeAction} aria-label="New message"
                title="New message" onClick={() => listSearchRef.current?.focus()}>
                <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
            <div className={styles.searchBox}>
              <Search size={16} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
              <input
                ref={listSearchRef}
                type="text"
                className={styles.searchInput}
                placeholder="Search or start a message"
                aria-label="Search people to message"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setShowSearch(true); }}
                onFocus={() => setShowSearch(true)}
              />
            </div>
            <div className={styles.listFilters} role="group" aria-label="Filter conversations">
              {([
                ['all', 'All'],
                ['batch', 'Batch groups'],
                ['dm', 'Direct messages'],
              ] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={conversationFilter === value}
                  onClick={() => setConversationFilter(value)}>{label}</button>
              ))}
            </div>
          </div>

          {showSearch && searchQuery.trim() && (
            <div className={styles.searchResults}>
              {searchResults.length === 0 ? (
                <div className={styles.searchEmpty}>No users found</div>
              ) : (
                searchResults.map((user) => (
                  <button key={user.id} type="button" className={styles.searchResultRow} onClick={() => handleStartDM(user)}>
                    <Avatar name={user.full_name} src={user.avatar_url} size="sm" alt="" />
                    <span style={{ minWidth: 0 }}>
                      <span className={styles.rowName} style={{ display: 'block' }}>{user.full_name}</span>
                      <span className={styles.searchMeta}>
                        {user.graduation_year ? `Class of ${user.graduation_year}` : user.user_type}
                        {user.branch ? ` · ${user.branch}` : ''}
                      </span>
                    </span>
                  </button>
                ))
              )}
              <button type="button" className={styles.closeSearch} onClick={() => { setShowSearch(false); setSearchQuery(''); }}>
                Close
              </button>
            </div>
          )}

          <div className={styles.listScroll}>
            {channelsLoading ? (
              Array.from({ length: 6 }, (_, i) => (
                <div key={i} className={styles.skelRow}>
                  <Skeleton width={44} height={44} radius="circle" />
                  <div className={styles.skelCol}>
                    <Skeleton width="55%" height={14} />
                    <Skeleton width="80%" height={12} />
                  </div>
                </div>
              ))
            ) : groupChannels.length === 0 && dmChannels.length === 0 ? (
              <div style={{ padding: '32px 20px', textAlign: 'center' }}>
                <MessageCircle size={28} strokeWidth={1.75} style={{ color: 'var(--text-3)', margin: '0 auto 8px' }} aria-hidden="true" />
                <p style={{ margin: 0, font: 'var(--type-headline)', fontSize: 16, color: 'var(--text)' }}>No conversations</p>
                <p style={{ margin: '4px 0 0', font: 'var(--type-footnote)', color: 'var(--text-2)' }}>
                  {conversationFilter === 'all' ? 'Search for classmates to start chatting.' : 'No conversations in this category.'}
                </p>
              </div>
            ) : (
              <>
                {groupChannels.length > 0 && (
                  <div>
                    <h2 className={styles.sectionLabel}>Batch groups</h2>
                    {renderRows(groupChannels)}
                  </div>
                )}
                {dmChannels.length > 0 && (
                  <div>
                    <h2 className={styles.sectionLabel}>Direct messages</h2>
                    {renderRows(dmChannels)}
                  </div>
                )}
              </>
            )}
          </div>
        </aside>

        {/* Thread */}
        <section className={styles.threadPane} aria-label="Conversation">
          {!activeChannelId && !draftDm ? (
            <div className={styles.emptyThread}>
              <div className={styles.emptyThreadInner}>
                <div className={styles.emptyIcon}><MessageCircle size={28} strokeWidth={1.75} /></div>
                <h2 className={styles.emptyTitle}>Messages</h2>
                <p className={styles.emptyText}>Select a conversation to start chatting.</p>
              </div>
            </div>
          ) : (
            <>
              <header className={styles.threadHeader}>
                <button type="button" className={styles.backBtn} aria-label="Back to conversations" onClick={() => {
                  setMobilePane('list');
                  requestAnimationFrame(() => listTitleRef.current?.focus({ preventScroll: true }));
                }}>
                  <ArrowLeft size={18} strokeWidth={1.75} />
                </button>
                <Avatar
                  name={threadName}
                  src={threadAvatar}
                  size="sm"
                  alt=""
                />
                <div className={styles.threadTitleWrap}>
                  <h2 ref={threadTitleRef} tabIndex={-1} className={styles.threadTitle}>{threadName}</h2>
                  <p className={styles.threadSub}>
                    {typingUsers.length > 0 ? (
                      <span className={styles.typingHeader}>{formatTypingHeaderText(typingUsers, isGroupActive)}</span>
                    ) : activeChannel && activeChannel.type !== 'dm' ? (
                      activeChannel.type === 'batch_year' ? 'Batch year group' : 'Branch group'
                    ) : (
                      'Direct message'
                    )}
                  </p>
                </div>
                <button type="button" className={styles.threadSearch} aria-label="Search people to message"
                  onClick={() => listSearchRef.current?.focus()}>
                  <Search size={17} strokeWidth={1.75} aria-hidden="true" />
                </button>
                {activeChannel?.type === 'dm' && activeChannel.dm_partner_id && (
                  <button type="button" className={styles.headerAction} onClick={() => navigate(`/profile/${activeChannel.dm_partner_id}`)}>
                    <UserRound size={15} strokeWidth={1.75} aria-hidden="true" />
                    View profile
                  </button>
                )}
              </header>

              <span className={styles.visuallyHidden} role="status" aria-live="polite">
                {typingAnnouncement}
              </span>

              <div className={styles.messages} ref={messagesContainerRef} role="log" aria-label="Message history">
                {loadError ? (
                  <div className={styles.emptyThread}>
                    <div className={styles.emptyThreadInner}>
                      <h2 className={styles.emptyTitle}>Couldn't load messages</h2>
                      <button
                        type="button"
                        className={styles.headerAction}
                        onClick={() => {
                          setLoadError(false);
                          setReloadKey((k) => k + 1);
                        }}
                      >
                        Try again
                      </button>
                    </div>
                  </div>
                ) : messagesLoading ? (
                  <div className={styles.skelMsgs} aria-busy="true">
                    <Skeleton width="52%" height={40} radius={18} className={styles.skelBubbleL} />
                    <Skeleton width="38%" height={40} radius={18} className={styles.skelBubbleR} />
                    <Skeleton width="46%" height={40} radius={18} className={styles.skelBubbleL} />
                    <Skeleton width="34%" height={40} radius={18} className={styles.skelBubbleR} />
                  </div>
                ) : messages.length === 0 ? (
                  <div className={styles.emptyThread}>
                    <div className={styles.emptyThreadInner}>
                      <div className={styles.emptyIcon}><MessageCircle size={28} strokeWidth={1.75} /></div>
                      <h2 className={styles.emptyTitle}>No messages yet</h2>
                      <p className={styles.emptyText}>Send a message to say hello.</p>
                    </div>
                  </div>
                ) : (
                  messageGroups.map((group) => (
                    <React.Fragment key={group.date}>
                      <div className={styles.dateSep}><span className={styles.datePill}>{group.date}</span></div>
                      {group.messages.map((msg, idx) => {
                        const isMine = msg.sender_id === currentUserId;
                        const prev = group.messages[idx - 1];
                        const next = group.messages[idx + 1];
                        const sameAsPrev = !!prev && prev.sender_id === msg.sender_id;
                        const sameAsNext = !!next && next.sender_id === msg.sender_id;
                        const isFirstInGroup = !sameAsPrev;
                        const isLastInGroup = !sameAsNext;
                        const tailClass = isMine
                          ? isFirstInGroup && isLastInGroup ? '' : isLastInGroup ? styles.tailMineLast : isFirstInGroup ? styles.tailMineFirst : styles.tailMineMid
                          : isFirstInGroup && isLastInGroup ? '' : isLastInGroup ? styles.tailTheirsLast : isFirstInGroup ? styles.tailTheirsFirst : styles.tailTheirsMid;

                        const status = isMine && currentUserId
                          ? getMessageStatus(msg, { meId: currentUserId, recipientIds: effectiveRecipientIds, isGroup: isGroupActive })
                          : null;
                        const counts = isMine && currentUserId
                          ? getMessageStatusCounts(msg, { meId: currentUserId, recipientIds: effectiveRecipientIds })
                          : { read: 0, total: 0 };

                        return (
                          <MessageRow
                            key={msg.id}
                            msg={msg}
                            isMine={isMine}
                            isFirstInGroup={isFirstInGroup}
                            isLastInGroup={isLastInGroup}
                            showSenderName={isFirstInGroup && !isMine && isGroupActive}
                            tailClass={tailClass}
                            status={status}
                            readCount={counts.read}
                            recipientCount={counts.total}
                            isGroup={isGroupActive}
                            reduced={reduced}
                            isEditing={editingId === msg.id}
                            isSaving={savingMessageId === msg.id}
                            actionsOpen={menuOpen && menuMessageId === msg.id}
                            onRetry={retryMessage}
                            onOpenActions={handleOpenActions}
                            onSaveEdit={handleSaveEdit}
                            onCancelEdit={handleCancelEdit}
                          />
                        );
                      })}
                    </React.Fragment>
                  ))
                )}
                <AnimatePresence>
                  {typingUsers.length > 0 && !messagesLoading && !loadError && (
                    <TypingBubble key="typing" users={typingUsers} isGroup={isGroupActive} reduced={reduced} />
                  )}
                </AnimatePresence>
                <div ref={endRef} />
              </div>

              {/* Composer */}
              <div className={styles.composer}>
                <div className={styles.composerInner}>
                  <textarea
                    ref={textareaRef}
                    className={styles.composerInput}
                    placeholder="Message"
                    aria-label="Type a message"
                    rows={1}
                    value={draft}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    onBlur={() => typingRef.current.stopTyping()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void sendDraft();
                      }
                    }}
                  />
                  <AnimatePresence initial={false}>
                    {draft.trim().length > 0 && (
                      <motion.button
                        type="button"
                        className={styles.sendBtn}
                        aria-label="Send message"
                        onClick={() => void sendDraft()}
                        initial={reduced ? { opacity: 1 } : { scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={reduced ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
                        transition={reduced ? { duration: 0.1 } : SPRING}
                      >
                        <Send size={16} strokeWidth={2} style={{ transform: 'translateX(1px)' }} aria-hidden="true" />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Message actions: dropdown on desktop, bottom sheet on touch/mobile */}
      <Menu
        open={menuOpen}
        anchor={menuAnchor}
        triggerRef={menuTriggerRef}
        forceSheet={menuForceSheet}
        sheetItemClassName={styles.sheetRow}
        onClose={() => setMenuOpen(false)}
        items={[
          {
            label: canEditMenuMessage ? 'Edit' : 'Edit (time is over)',
            icon: <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />,
            disabled: !canEditMenuMessage,
            onSelect: () => {
              if (menuMessage) setEditingId(menuMessage.id);
            },
          },
          {
            label: 'Delete',
            icon: <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />,
            destructive: true,
            disabled: !menuMessage || Boolean(menuMessage.deleted_at),
            onSelect: () => {
              if (menuMessage) setDeleteTarget(menuMessage);
            },
          },
          { label: 'Cancel', onSelect: () => {} },
        ]}
      />

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this message?"
        subtitle="It will be removed for everyone in this chat."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => void handleConfirmDelete()}>Delete</Button>
          </>
        }
      >
        <p style={{ margin: 0, font: 'var(--type-subhead)', color: 'var(--text-2)' }}>
          The message text is erased and cannot be restored.
        </p>
      </Modal>
    </div>
  );
};

export default Chat;
