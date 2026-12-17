/**
 * Message status model — WhatsApp-style ticks for own messages.
 *
 * Pure function, no React/Supabase dependencies.
 *
 * Rules:
 * - 'sending' / 'failed' come from optimistic local state (`message.status`).
 * - Recipients are channel members except me; null arrays count as empty,
 *   my own id inside the arrays is ignored, unknown ids are ignored.
 * - Read implies delivered.
 * - DM: read if the other person is in read_by; delivered if they are in
 *   delivered_to or read_by.
 * - Group: delivered if at least one recipient received it; read only if
 *   every recipient is in read_by AND there are at most 50 recipients.
 *   Bigger groups never show blue.
 * - Everything else is 'sent'. Ticks are never shown for other people's
 *   messages, so a non-own message resolves to the neutral 'sent'.
 */

export type MessageStatus = 'sending' | 'failed' | 'sent' | 'delivered' | 'read';

/** Structural minimum the status model needs (arrays may be null pre-normalisation). */
export interface MessageStatusInput {
  sender_id?: string | null;
  delivered_to?: string[] | null;
  read_by?: string[] | null;
  status?: MessageStatus | string | null;
}

export interface MessageStatusContext {
  meId: string;
  recipientIds: string[];
  isGroup: boolean;
}

export const MAX_RECIPIENTS_FOR_READ_TICKS = 50;

function recipientSet(meId: string, recipientIds: readonly string[] | null | undefined): Set<string> {
  const set = new Set<string>();
  for (const id of recipientIds ?? []) {
    if (id && id !== meId) set.add(id);
  }
  return set;
}

function idSetExcluding(ids: readonly string[] | null | undefined, meId: string): Set<string> {
  const set = new Set<string>();
  for (const id of ids ?? []) {
    if (id && id !== meId) set.add(id);
  }
  return set;
}

/** How many recipients (excluding me) have read / received this message. */
export function getMessageStatusCounts(
  message: MessageStatusInput,
  { meId, recipientIds }: { meId: string; recipientIds: string[] },
): { read: number; delivered: number; total: number } {
  const recipients = recipientSet(meId, recipientIds);
  const deliveredSet = idSetExcluding(message.delivered_to, meId);
  const readSet = idSetExcluding(message.read_by, meId);

  let read = 0;
  let delivered = 0;
  for (const id of recipients) {
    const isRead = readSet.has(id);
    if (isRead) read += 1;
    // read implies delivered
    if (isRead || deliveredSet.has(id)) delivered += 1;
  }
  return { read, delivered, total: recipients.size };
}

export function getMessageStatus(
  message: MessageStatusInput,
  { meId, recipientIds, isGroup }: MessageStatusContext,
): MessageStatus {
  // Ticks only ever render under my own bubbles.
  if (message.sender_id && message.sender_id !== meId) return 'sent';

  // Optimistic local states win over whatever the arrays say.
  if (message.status === 'sending' || message.status === 'failed') {
    return message.status;
  }

  const recipients = recipientSet(meId, recipientIds);
  if (recipients.size === 0) return 'sent';

  const { read, delivered, total } = getMessageStatusCounts(message, { meId, recipientIds });

  const allRead = read === total;
  if (isGroup) {
    if (allRead && total <= MAX_RECIPIENTS_FOR_READ_TICKS) return 'read';
    if (delivered > 0) return 'delivered';
    return 'sent';
  }

  // Direct message: a single recipient in the normal case. The same
  // all/any logic applies if more ids are passed defensively.
  if (allRead && total <= MAX_RECIPIENTS_FOR_READ_TICKS) return 'read';
  if (delivered > 0) return 'delivered';
  return 'sent';
}
