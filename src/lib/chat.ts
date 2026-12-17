import { supabase } from './supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { MessageStatus } from './messageStatus';

// ─── Types ───
export interface Channel {
  id: string;
  name: string;
  type: 'batch_year' | 'batch_branch' | 'dm';
  graduation_year?: number;
  branch?: string;
  created_at: string;
  /** Canonical sorted user pair for DMs (unique in the database). Never displayed. */
  dm_key?: string | null;
}

export interface ChannelMember {
  id: string;
  channel_id: string;
  user_id: string;
  joined_at: string;
  last_read_at: string;
}

export interface Message {
  id: string;
  channel_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  read_by: string[];
  delivered_to: string[];
  /** When the sender last edited the text (null/undefined = never edited). */
  edited_at?: string | null;
  /** Soft delete marker; the database erases the text at the same time. */
  deleted_at?: string | null;
  /** Local optimistic state only ('sending' | 'failed'); server rows leave this unset. */
  status?: MessageStatus;
  // Joined from profiles
  sender_name?: string;
  sender_avatar?: string;
}

export interface ChannelWithMeta extends Channel {
  last_message?: string;
  last_message_at?: string;
  last_read_at?: string;
  unread_count?: number;
  /** The latest message is a soft-deleted tombstone. */
  last_message_deleted?: boolean;
  dm_partner_name?: string;
  dm_partner_id?: string;
  /** Avatar of the other person in a DM (from their profiles row). */
  dm_partner_avatar?: string | null;
}

// ─── Batch Group Channels ───

/**
 * Auto-create and join batch year + batch+branch group channels for a user.
 * Returns the channels the user now belongs to.
 */
export async function getOrCreateBatchChannels(profile: {
  id: string;
  graduation_year?: number;
  branch?: string;
}): Promise<Channel[]> {
  const channels: Channel[] = [];
  if (!profile.graduation_year) return channels;

  // 1. Batch year channel (e.g. "Class of 2024")
  const yearName = `Class of ${profile.graduation_year}`;
  const yearChannel = await findOrCreateChannel({
    name: yearName,
    type: 'batch_year',
    graduation_year: profile.graduation_year,
  });
  if (yearChannel) {
    await joinChannel(yearChannel.id, profile.id);
    channels.push(yearChannel);
  }

  // 2. Batch + branch channel (e.g. "Class of 2024 — Computer Science")
  if (profile.branch) {
    const branchName = `Class of ${profile.graduation_year} — ${profile.branch}`;
    const branchChannel = await findOrCreateChannel({
      name: branchName,
      type: 'batch_branch',
      graduation_year: profile.graduation_year,
      branch: profile.branch,
    });
    if (branchChannel) {
      await joinChannel(branchChannel.id, profile.id);
      channels.push(branchChannel);
    }
  }

  return channels;
}

async function findOrCreateChannel(params: {
  name: string;
  type: string;
  graduation_year?: number;
  branch?: string;
}): Promise<Channel | null> {
  // Try to find existing
  let query = supabase
    .from('channels')
    .select('*')
    .eq('type', params.type)
    .eq('name', params.name)
    .order('created_at', { ascending: true })
    .limit(1);

  const { data: existing, error: selectError } = await query.maybeSingle();
  
  if (selectError) {
    console.error("Error finding existing channel:", selectError);
  }

  if (existing) return existing as Channel;

  // Create new
  const { data: created, error } = await supabase
    .from('channels')
    .insert({
      name: params.name,
      type: params.type,
      graduation_year: params.graduation_year || null,
      branch: params.branch || null,
    })
    .select()
    .single();

  if (error) {
    console.error('Error in findOrCreateChannel:', error);
    if (error.code !== '23505') { // If not a unique constraint violation, it's likely an RLS error
      alert(`Failed to create group channel: ${error.message}`);
    }
    // Race condition — another user created it first. Try to fetch again.
    const { data: retry } = await supabase
      .from('channels')
      .select('*')
      .eq('type', params.type)
      .eq('name', params.name)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    return retry as Channel | null;
  }
  return created as Channel;
}

async function joinChannel(channelId: string, userId: string) {
  const { error } = await supabase
    .from('channel_members')
    .upsert({ channel_id: channelId, user_id: userId }, { onConflict: 'channel_id,user_id' });
  if (error) {
    console.error('Error joining channel:', error);
    alert(`Failed to join group channel: ${error.message}`);
  }
}

// ─── DM Channels ───

/** In-flight DM lookups keyed by the other user's id (survives StrictMode). */
const dmChannelPromises = new Map<string, Promise<string>>();

/** Typed, user-facing failure for starting a DM. */
export class DMChannelError extends Error {
  constructor(message = "You can't message this person right now") {
    super(message);
    this.name = 'DMChannelError';
  }
}

/**
 * Atomically get or create the DM channel with another user through the
 * `get_or_create_dm` RPC. The database enforces pair uniqueness (dm_key) and
 * membership, so the client never inserts channels or members for DMs.
 * Concurrent calls for the same person in this tab share one promise.
 */
export function getOrCreateDMChannel(otherUserId: string): Promise<string> {
  const inFlight = dmChannelPromises.get(otherUserId);
  if (inFlight) return inFlight;

  const promise = (async () => {
    const { data, error } = await supabase.rpc('get_or_create_dm', { other_user: otherUserId });
    if (error || !data) {
      // Codes only: never anything derived from message content.
      console.error('get_or_create_dm failed:', error?.code ?? error?.message ?? 'no channel id');
      throw new DMChannelError();
    }
    return data as string;
  })().finally(() => {
    dmChannelPromises.delete(otherUserId);
  });

  dmChannelPromises.set(otherUserId, promise);
  return promise;
}

// ─── Fetch Channels ───

/**
 * One row per conversation: unique channel ids, and a single DM row per other
 * participant (the channel with the latest message, or the oldest channel
 * when none has messages). Render-time safety net for historical duplicates.
 */
export function dedupeChannelList(list: ChannelWithMeta[]): ChannelWithMeta[] {
  const byId = new Map<string, ChannelWithMeta>();
  for (const ch of list) {
    if (!byId.has(ch.id)) byId.set(ch.id, ch);
  }

  const kept: ChannelWithMeta[] = [];
  const dms = new Map<string, ChannelWithMeta>();
  for (const ch of byId.values()) {
    if (ch.type !== 'dm') {
      kept.push(ch);
      continue;
    }
    // Key by the OTHER participant, not by channel id.
    const key = ch.dm_partner_id ? `dm:${ch.dm_partner_id}` : `channel:${ch.id}`;
    const current = dms.get(key);
    if (!current) {
      dms.set(key, ch);
      continue;
    }
    const currentAt = current.last_message_at ? Date.parse(current.last_message_at) : -Infinity;
    const nextAt = ch.last_message_at ? Date.parse(ch.last_message_at) : -Infinity;
    if (nextAt > currentAt) {
      dms.set(key, ch);
    } else if (nextAt === currentAt && Date.parse(ch.created_at) < Date.parse(current.created_at)) {
      dms.set(key, ch);
    }
  }
  return [...kept, ...dms.values()];
}

/**
 * Fetch all channels a user belongs to, with metadata (last message, unread count, DM partner).
 */
export async function fetchChannelsForUser(userId: string): Promise<ChannelWithMeta[]> {
  // Get channel IDs user is a member of
  const { data: memberships } = await supabase
    .from('channel_members')
    .select('channel_id, last_read_at')
    .eq('user_id', userId);

  if (!memberships || memberships.length === 0) return [];

  const channelIds = memberships.map((m) => m.channel_id);
  const lastReadMap = new Map(memberships.map((m) => [m.channel_id, m.last_read_at]));

  // Fetch channels
  const { data: channels } = await supabase
    .from('channels')
    .select('*')
    .in('id', channelIds);

  if (!channels) return [];

  // Build enriched channel list in parallel to solve N+1 sequential query overhead
  const enriched: ChannelWithMeta[] = await Promise.all(
    channels.map(async (ch) => {
      const meta: ChannelWithMeta = { ...ch };

      // Prepare parallel metadata fetching tasks for this channel
      const lastMsgPromise = supabase
        .from('messages')
        .select('content, created_at, edited_at, deleted_at')
        .eq('channel_id', ch.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const lastRead = lastReadMap.get(ch.id);
      meta.last_read_at = lastRead;
      // Unread = other people's live messages after last_read_at. My own
      // messages never count (the RPC also advances last_read_at for me),
      // and soft-deleted messages never count.
      const unreadCountPromise = lastRead
        ? supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .eq('channel_id', ch.id)
            .gt('created_at', lastRead)
            .neq('sender_id', userId)
            .is('deleted_at', null)
        : Promise.resolve({ count: 0 });

      // Run last message and unread count queries in parallel
      const [lastMsgResult, unreadCountResult] = await Promise.all([
        lastMsgPromise,
        unreadCountPromise,
      ]);

      if (lastMsgResult.data) {
        meta.last_message = lastMsgResult.data.content;
        meta.last_message_at = lastMsgResult.data.created_at;
        meta.last_message_deleted = Boolean(lastMsgResult.data.deleted_at);
      }
      meta.unread_count = unreadCountResult.count || 0;

      // Handle DM partner details
      if (ch.type === 'dm') {
        const { data: members } = await supabase
          .from('channel_members')
          .select('user_id')
          .eq('channel_id', ch.id)
          .neq('user_id', userId);

        if (members && members.length > 0) {
          const partnerId = members[0].user_id;
          meta.dm_partner_id = partnerId;
          const { data: profile } = await supabase
            .from('profiles')
            .select('full_name, avatar_url')
            .eq('id', partnerId)
            .single();
          meta.dm_partner_name = profile?.full_name || 'Unknown';
          meta.dm_partner_avatar = profile?.avatar_url ?? null;
        }
      }

      return meta;
    })
  );

  // Collapse duplicate channels (same DM partner) before sorting.
  const deduped = dedupeChannelList(enriched);

  // Sort: most recent message first
  deduped.sort((a, b) => {
    const aTime = a.last_message_at || a.created_at;
    const bTime = b.last_message_at || b.created_at;
    return new Date(bTime).getTime() - new Date(aTime).getTime();
  });

  return deduped;
}

// ─── Messages ───

/** Normalises a raw messages row (arrays may be null on old rows). Never logs content. */
export function normalizeMessageRow(row: Record<string, unknown>): Message {
  return {
    id: String(row.id ?? ''),
    channel_id: String(row.channel_id ?? ''),
    sender_id: String(row.sender_id ?? ''),
    content: typeof row.content === 'string' ? row.content : '',
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    read_by: Array.isArray(row.read_by) ? (row.read_by as string[]) : [],
    delivered_to: Array.isArray(row.delivered_to) ? (row.delivered_to as string[]) : [],
    edited_at: typeof row.edited_at === 'string' ? row.edited_at : null,
    deleted_at: typeof row.deleted_at === 'string' ? row.deleted_at : null,
  };
}

async function enrichMessages(rows: Record<string, unknown>[]): Promise<Message[]> {
  if (rows.length === 0) return [];
  const messages = rows.map(normalizeMessageRow);
  const senderIds = [...new Set(messages.map((m) => m.sender_id).filter(Boolean))];
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, full_name')
    .in('id', senderIds);
  const nameMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  return messages.map((m) => ({ ...m, sender_name: nameMap.get(m.sender_id) || 'Unknown' }));
}

export async function fetchMessages(channelId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('channel_id', channelId)
    .order('created_at', { ascending: true })
    .limit(200);

  if (error) throw error;
  return enrichMessages((data ?? []) as Record<string, unknown>[]);
}

/** Latest N messages (ascending) — used to resync after reconnect/visibility. */
export async function fetchLatestMessages(channelId: string, limit = 50): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('channel_id', channelId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  const rows = [...((data ?? []) as Record<string, unknown>[])].reverse();
  return enrichMessages(rows);
}

/** All member user ids of a channel (used as tick recipients). */
export async function fetchChannelMemberIds(channelId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('channel_members')
    .select('user_id')
    .eq('channel_id', channelId);
  if (error || !data) return [];
  return data.map((m) => m.user_id as string).filter(Boolean);
}

export interface SendMessageResult {
  ok: boolean;
  /** Server row when available (authoritative created_at / receipt arrays). */
  message?: Message;
}

/**
 * Inserts with a client-generated id when provided, so optimistic sends and
 * retries are idempotent: a duplicate-key outcome means the first attempt
 * actually landed, and we fetch that row instead of failing the retry.
 */
export async function sendMessage(
  channelId: string,
  senderId: string,
  content: string,
  messageId?: string,
): Promise<SendMessageResult> {
  const row: Record<string, string> = { channel_id: channelId, sender_id: senderId, content };
  if (messageId) row.id = messageId;

  const { data, error } = await supabase.from('messages').insert(row).select().single();
  if (!error && data) {
    return { ok: true, message: normalizeMessageRow(data as Record<string, unknown>) };
  }
  if (error?.code === '23505' && messageId) {
    const { data: existing } = await supabase
      .from('messages')
      .select('*')
      .eq('id', messageId)
      .maybeSingle();
    if (existing) {
      return { ok: true, message: normalizeMessageRow(existing as Record<string, unknown>) };
    }
  }
  return { ok: false };
}

// ─── Edit / delete (sender only; the database trigger enforces the rules) ───

/** Mirrors the database rule: edits are only allowed in this window. */
export const EDIT_WINDOW_MS = 15 * 60 * 1000;
export const MAX_MESSAGE_LENGTH = 4000;

export type ChatMessageErrorKind = 'edit-window' | 'invalid-text' | 'not-found' | 'unknown';

/** Typed, user-facing error for message edits/deletes (never carries content). */
export class ChatMessageError extends Error {
  kind: ChatMessageErrorKind;

  constructor(kind: ChatMessageErrorKind, message: string) {
    super(message);
    this.name = 'ChatMessageError';
    this.kind = kind;
  }
}

function mapMessageMutationError(action: 'edit' | 'delete', error: { code?: string; message?: string } | null): ChatMessageError {
  const text = error?.message ?? '';
  if (action === 'edit' && /15-minute edit window/i.test(text)) {
    return new ChatMessageError('edit-window', "You can't edit this message anymore");
  }
  if (action === 'edit' && /Invalid message text/i.test(text)) {
    return new ChatMessageError('invalid-text', 'Invalid message text');
  }
  if (error?.code === 'PGRST116') {
    // .single() with zero rows: RLS filtered it out or the row is gone.
    return new ChatMessageError('not-found', action === 'edit' ? "Couldn't edit message" : "Couldn't delete message");
  }
  return new ChatMessageError('unknown', action === 'edit' ? "Couldn't edit message" : "Couldn't delete message");
}

export interface EditMessageResult {
  id: string;
  content: string;
  edited_at: string | null;
}

export interface DeleteMessageResult {
  id: string;
  deleted_at: string | null;
}

/**
 * Updates ONLY the content column of the sender's own message and returns the
 * server row. Throws ChatMessageError when validation, RLS (0 rows) or the
 * database trigger rejects it.
 */
export async function editMessage(id: string, newContent: string, senderId: string): Promise<EditMessageResult> {
  const content = newContent.trim();
  if (content.length < 1 || content.length > MAX_MESSAGE_LENGTH) {
    throw new ChatMessageError('invalid-text', 'Invalid message text');
  }

  const { data, error } = await supabase
    .from('messages')
    .update({ content })
    .eq('id', id)
    .eq('sender_id', senderId)
    .select('id, content, edited_at')
    .single();

  if (error) throw mapMessageMutationError('edit', error);
  if (!data) throw new ChatMessageError('not-found', "Couldn't edit message");
  return { id: data.id, content: data.content, edited_at: data.edited_at ?? null };
}

/**
 * Soft-deletes the sender's own message (sets deleted_at; the database erases
 * the text). Never touches read_by/delivered_to. Throws ChatMessageError on
 * error or when 0 rows come back.
 */
export async function deleteMessage(id: string, senderId: string): Promise<DeleteMessageResult> {
  const { data, error } = await supabase
    .from('messages')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
    .eq('sender_id', senderId)
    .select('id, deleted_at')
    .single();

  if (error) throw mapMessageMutationError('delete', error);
  if (!data) throw new ChatMessageError('not-found', "Couldn't delete message");
  return { id: data.id, deleted_at: data.deleted_at ?? null };
}

// ─── Read Receipts (RPC only — the client never updates the arrays directly) ───

/** True when the deployed DB is missing the receipt RPCs (SQL not run yet). */
export function isReceiptFunctionMissing(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === '42883' || /function .*mark_(read|delivered).* does not exist/i.test(error.message ?? '');
}

/**
 * Marks messages in a channel (or all the user's channels when p_channel_id is null,
 * last 30 days) as delivered to the current user via the mark_delivered RPC.
 */
export async function markDelivered(channelId?: string | null): Promise<boolean> {
  const { error } = await supabase.rpc('mark_delivered', {
    p_channel_id: channelId || null,
  });
  if (error) {
    // Log the code only — never anything derived from message content.
    console.error('mark_delivered failed:', error.code ?? error.message);
    return false;
  }
  return true;
}

const deliveredTimers = new Map<string, ReturnType<typeof setTimeout>>();
const deliveredInFlight = new Set<string>();
let loadDeliveredRequested = false;

/**
 * Batched, debounced mark_delivered: 500ms debounce, one in-flight call per
 * channel, shared across the shell inbox listener and the open-channel
 * listener so a burst of inserts collapses into a single RPC per channel.
 */
export function scheduleMarkDelivered(channelId?: string | null, opts?: { immediate?: boolean }): void {
  const key = channelId || '';
  const existing = deliveredTimers.get(key);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    deliveredTimers.delete(key);
    if (deliveredInFlight.has(key)) {
      // A call for this channel is already running; retry shortly after.
      scheduleMarkDelivered(key || null);
      return;
    }
    deliveredInFlight.add(key);
    void markDelivered(key || null).finally(() => deliveredInFlight.delete(key));
  }, opts?.immediate ? 0 : 500);
  deliveredTimers.set(key, timer);
}

/** App-load sweep (all channels), once per page load across shell + chat. */
export function markDeliveredOnLoadOnce(): void {
  if (loadDeliveredRequested) return;
  loadDeliveredRequested = true;
  scheduleMarkDelivered(null, { immediate: true });
}

/**
 * Marks messages up to p_up_to as read by the current user in p_channel_id.
 * Also counts them as delivered and updates channel_members.last_read_at.
 * Calls the Supabase RPC mark_read.
 * Use p_up_to = createdAtOfNewestVisibleMessage for read logic.
 */
export async function markRead(channelId: string, p_up_to?: string): Promise<void> {
  const upTo = p_up_to || new Date().toISOString();
  const { error } = await supabase.rpc('mark_read', {
    p_channel_id: channelId,
    p_up_to: upTo,
  });
  if (error) throw error;
}

// ─── Realtime: one channel per open conversation ───
// INSERT + UPDATE on messages (filtered by channel) and broadcast typing
// all share this single subscription. UPDATEs carry fresh
// delivered_to/read_by arrays so the sender's ticks change live.

export interface TypingEventPayload {
  channelId: string;
  userId: string;
  name: string;
  isTyping: boolean;
}

export interface ChatChannelHandlers {
  onInsert: (row: Record<string, unknown>) => void;
  onUpdate: (row: Record<string, unknown>) => void;
  onTyping: (payload: TypingEventPayload) => void;
  onStatus?: (status: string) => void;
}

export function subscribeToChatChannel(channelId: string, handlers: ChatChannelHandlers): RealtimeChannel {
  const channel = supabase.channel(`chat:${channelId}`, {
    config: { broadcast: { self: false } },
  });

  channel
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `channel_id=eq.${channelId}` },
      (payload) => handlers.onInsert(payload.new as Record<string, unknown>),
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'messages', filter: `channel_id=eq.${channelId}` },
      (payload) => handlers.onUpdate(payload.new as Record<string, unknown>),
    )
    .on('broadcast', { event: 'typing' }, (payload) => {
      handlers.onTyping(payload.payload as TypingEventPayload);
    })
    .subscribe((status) => handlers.onStatus?.(status));

  return channel;
}

/** Fire-and-forget typing broadcast on the open channel. Resolves false if not joined. */
export async function sendTypingEvent(
  channel: RealtimeChannel | null | undefined,
  payload: TypingEventPayload,
): Promise<boolean> {
  if (!channel) return false;
  try {
    const result = await channel.send({ type: 'broadcast', event: 'typing', payload });
    return result === 'ok';
  } catch {
    return false;
  }
}

/**
 * Inbox listener for delivered marking on any page: one INSERT subscription
 * across all my channels (RLS-scoped). Calls are batched per channel via
 * scheduleMarkDelivered (500ms debounce, one in flight per channel).
 */
export function subscribeToInboxDelivered(
  onInsert: (row: Record<string, unknown>) => void,
  onStatus?: (status: string) => void,
): RealtimeChannel {
  const channel = supabase.channel('chat-inbox-delivered');
  channel
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages' },
      (payload) => onInsert(payload.new as Record<string, unknown>),
    )
    .subscribe((status) => onStatus?.(status));
  return channel;
}

// ─── Search Users ───

export async function searchUsers(query: string, currentUserId: string) {
  const { data } = await supabase
    .from('profiles')
    .select('id, full_name, avatar_url, graduation_year, branch, user_type')
    .neq('id', currentUserId)
    .ilike('full_name', `%${query}%`)
    .limit(10);

  return data || [];
}
