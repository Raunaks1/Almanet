import { describe, expect, it } from 'vitest';
import { dedupeChannelList } from './chat';
import type { ChannelWithMeta } from './chat';

const channel = (partial: Partial<ChannelWithMeta> & { id: string }): ChannelWithMeta => ({
  name: 'DM',
  type: 'dm',
  created_at: '2026-01-01T00:00:00.000Z',
  ...partial,
});

describe('dedupeChannelList', () => {
  it('drops duplicate channel ids', () => {
    const list = dedupeChannelList([
      channel({ id: 'c1', dm_partner_id: 'u1' }),
      channel({ id: 'c1', dm_partner_id: 'u1' }),
    ]);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('c1');
  });

  it('keeps one DM per other participant', () => {
    const list = dedupeChannelList([
      channel({ id: 'a', dm_partner_id: 'prathmesh' }),
      channel({ id: 'b', dm_partner_id: 'prathmesh' }),
      channel({ id: 'c', dm_partner_id: 'meera' }),
    ]);
    expect(list.map((c) => c.id).sort()).toEqual(['a', 'c'].sort());
  });

  it('keeps the duplicate with the latest message', () => {
    const list = dedupeChannelList([
      channel({ id: 'old', dm_partner_id: 'u1', last_message_at: '2026-01-01T10:00:00.000Z' }),
      channel({ id: 'new', dm_partner_id: 'u1', last_message_at: '2026-01-02T10:00:00.000Z' }),
    ]);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('new');
  });

  it('prefers a channel with a message over an empty one', () => {
    const list = dedupeChannelList([
      channel({ id: 'empty', dm_partner_id: 'u1' }),
      channel({ id: 'has-msg', dm_partner_id: 'u1', last_message_at: '2026-01-01T10:00:00.000Z' }),
    ]);
    expect(list[0].id).toBe('has-msg');
  });

  it('keeps the oldest channel when neither has messages', () => {
    const list = dedupeChannelList([
      channel({ id: 'newer', dm_partner_id: 'u1', created_at: '2026-02-01T00:00:00.000Z' }),
      channel({ id: 'older', dm_partner_id: 'u1', created_at: '2026-01-01T00:00:00.000Z' }),
    ]);
    expect(list[0].id).toBe('older');
  });

  it('keeps group channels as-is and orphan DMs separate', () => {
    const list = dedupeChannelList([
      channel({ id: 'g1', type: 'batch_year', name: 'Class of 2024' }),
      channel({ id: 'g2', type: 'batch_year', name: 'Class of 2024' }),
      channel({ id: 'orphan1', dm_partner_id: undefined }),
      channel({ id: 'orphan2', dm_partner_id: undefined }),
    ]);
    expect(list.map((c) => c.id).sort()).toEqual(['g1', 'g2', 'orphan1', 'orphan2']);
  });
});
