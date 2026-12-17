import { describe, expect, it } from 'vitest';
import { ChatMessageError, MAX_MESSAGE_LENGTH, editMessage } from './chat';

// Validation runs before any network call, so these are safe offline.
describe('editMessage validation', () => {
  it('rejects empty or whitespace-only text with a typed error', async () => {
    await expect(editMessage('message-id', '   ', 'user-id')).rejects.toMatchObject({
      name: 'ChatMessageError',
      kind: 'invalid-text',
    });
  });

  it('rejects text longer than the 4000 character limit', async () => {
    const tooLong = 'x'.repeat(MAX_MESSAGE_LENGTH + 1);
    await expect(editMessage('message-id', tooLong, 'user-id')).rejects.toBeInstanceOf(ChatMessageError);
  });
});
