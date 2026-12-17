import { describe, expect, it } from 'vitest';
import { getMessageStatus, getMessageStatusCounts } from './messageStatus';
import type { MessageStatusInput } from './messageStatus';

const ME = 'me';
const OTHER = 'other';
const THIRD = 'third';

function msg(partial: Partial<MessageStatusInput> = {}): MessageStatusInput {
  return {
    sender_id: ME,
    delivered_to: [],
    read_by: [],
    ...partial,
  };
}

const dm = { meId: ME, recipientIds: [OTHER], isGroup: false };
const groupOf = (...ids: string[]) => ({ meId: ME, recipientIds: ids, isGroup: true });

describe('getMessageStatus — direct messages', () => {
  it('is sent when nobody has received it', () => {
    expect(getMessageStatus(msg(), dm)).toBe('sent');
  });

  it('is delivered when the other person is in delivered_to', () => {
    expect(getMessageStatus(msg({ delivered_to: [OTHER] }), dm)).toBe('delivered');
  });

  it('is read when the other person is in read_by', () => {
    expect(getMessageStatus(msg({ read_by: [OTHER] }), dm)).toBe('read');
  });

  it('treats read as implying delivered (read without delivered)', () => {
    expect(
      getMessageStatus(msg({ delivered_to: [], read_by: [OTHER] }), dm),
    ).toBe('read');
  });

  it('treats null arrays as empty', () => {
    expect(
      getMessageStatus(msg({ delivered_to: null, read_by: null }), dm),
    ).toBe('sent');
    expect(
      getMessageStatus({ sender_id: ME }, dm),
    ).toBe('sent');
  });

  it('ignores my own id in the arrays', () => {
    expect(
      getMessageStatus(msg({ delivered_to: [ME], read_by: [ME] }), dm),
    ).toBe('sent');
  });

  it('ignores unknown recipients in the arrays', () => {
    expect(
      getMessageStatus(msg({ delivered_to: ['stranger'], read_by: ['stranger'] }), dm),
    ).toBe('sent');
  });

  it('is sent when the DM has no recipients', () => {
    expect(
      getMessageStatus(msg({ read_by: [OTHER] }), { meId: ME, recipientIds: [], isGroup: false }),
    ).toBe('sent');
  });
});

describe('getMessageStatus — groups', () => {
  it('is delivered when at least one recipient received it', () => {
    expect(
      getMessageStatus(msg({ delivered_to: [OTHER] }), groupOf(OTHER, THIRD)),
    ).toBe('delivered');
    expect(
      getMessageStatus(msg({ read_by: [OTHER] }), groupOf(OTHER, THIRD)),
    ).toBe('delivered');
  });

  it('is read only when every recipient has read it', () => {
    expect(
      getMessageStatus(msg({ read_by: [OTHER, THIRD] }), groupOf(OTHER, THIRD)),
    ).toBe('read');
    expect(
      getMessageStatus(
        msg({ delivered_to: [OTHER, THIRD], read_by: [OTHER] }),
        groupOf(OTHER, THIRD),
      ),
    ).toBe('delivered');
  });

  it('ignores my own id and unknown ids when counting reads', () => {
    expect(
      getMessageStatus(
        msg({ read_by: [OTHER, THIRD, ME, 'stranger'] }),
        groupOf(ME, OTHER, THIRD),
      ),
    ).toBe('read');
  });

  it('still shows read at exactly 50 recipients when all have read', () => {
    const ids = Array.from({ length: 50 }, (_, i) => `u${i}`);
    expect(getMessageStatus(msg({ read_by: ids }), groupOf(...ids))).toBe('read');
  });

  it('never shows read above 50 recipients, even when all have read', () => {
    const ids = Array.from({ length: 51 }, (_, i) => `u${i}`);
    expect(getMessageStatus(msg({ read_by: ids }), groupOf(...ids))).toBe('delivered');
    expect(getMessageStatusCounts(msg({ read_by: ids }), { meId: ME, recipientIds: ids }))
      .toEqual({ read: 51, delivered: 51, total: 51 });
  });

  it('is sent for a group with no recipients', () => {
    expect(getMessageStatus(msg({ read_by: [OTHER] }), groupOf())).toBe('sent');
  });

  it('treats null arrays as empty in groups', () => {
    expect(
      getMessageStatus(msg({ delivered_to: null, read_by: null }), groupOf(OTHER, THIRD)),
    ).toBe('sent');
  });
});

describe('getMessageStatus — local optimistic states & non-own messages', () => {
  it('returns sending/failed from local state regardless of arrays', () => {
    expect(getMessageStatus(msg({ status: 'sending' }), dm)).toBe('sending');
    expect(
      getMessageStatus(msg({ status: 'failed', read_by: [OTHER] }), dm),
    ).toBe('failed');
  });

  it('never upgrades other people’s messages (ticks do not render for them)', () => {
    expect(
      getMessageStatus(
        msg({ sender_id: OTHER, read_by: [ME, OTHER] }),
        dm,
      ),
    ).toBe('sent');
  });

  it('recomputes from arrays for server statuses instead of trusting local status', () => {
    expect(
      getMessageStatus(msg({ status: 'sent', read_by: [OTHER] }), dm),
    ).toBe('read');
  });
});

describe('getMessageStatusCounts', () => {
  it('counts read implies delivered and excludes me/unknowns', () => {
    expect(
      getMessageStatusCounts(
        msg({ delivered_to: [THIRD, ME], read_by: [OTHER, 'stranger'] }),
        { meId: ME, recipientIds: [ME, OTHER, THIRD] },
      ),
    ).toEqual({ read: 1, delivered: 2, total: 2 });
  });
});
