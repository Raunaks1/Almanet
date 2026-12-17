import { describe, expect, it } from 'vitest';
import {
  AVATAR_MAX_BYTES,
  avatarStoragePath,
  storagePathFromAvatarUrl,
  validateAvatarFile,
} from './profileAvatar';

describe('validateAvatarFile', () => {
  const good = { name: 'photo.jpg', type: 'image/jpeg', size: 1024 };

  it('accepts JPEG, PNG and WebP', () => {
    expect(validateAvatarFile(good)).toBeNull();
    expect(validateAvatarFile({ name: 'p.PNG', type: 'image/png', size: 10 })).toBeNull();
    expect(validateAvatarFile({ name: 'p.webp', type: 'image/webp', size: 10 })).toBeNull();
  });

  it('rejects files over 5 MB', () => {
    expect(validateAvatarFile({ ...good, size: AVATAR_MAX_BYTES + 1 })).toMatch(/5 MB/);
    expect(validateAvatarFile({ ...good, size: AVATAR_MAX_BYTES })).toBeNull();
  });

  it('rejects a PDF renamed to .png (MIME mismatch)', () => {
    expect(validateAvatarFile({ name: 'doc.png', type: 'application/pdf', size: 10 })).toMatch(/JPEG, PNG or WebP/);
  });

  it('rejects an image with a wrong extension', () => {
    expect(validateAvatarFile({ name: 'photo.gif', type: 'image/jpeg', size: 10 })).toMatch(/JPEG, PNG or WebP/);
  });

  it('rejects an unknown MIME type', () => {
    expect(validateAvatarFile({ name: 'photo.jpg', type: 'text/plain', size: 10 })).not.toBeNull();
  });
});

describe('avatarStoragePath', () => {
  it('scopes the object to the user folder with a fresh timestamped name', () => {
    expect(avatarStoragePath('user-1', { type: 'image/webp' }, 1234)).toBe('user-1/avatar-1234.webp');
    expect(avatarStoragePath('user-1', { type: 'image/jpeg' }, 99)).toBe('user-1/avatar-99.jpg');
  });

  it('generates a different path for every upload', () => {
    const a = avatarStoragePath('u', { type: 'image/webp' }, 1);
    const b = avatarStoragePath('u', { type: 'image/webp' }, 2);
    expect(a).not.toBe(b);
  });
});

describe('storagePathFromAvatarUrl', () => {
  it('extracts the object path from public URLs', () => {
    expect(
      storagePathFromAvatarUrl('https://x.supabase.co/storage/v1/object/public/avatars/user-1/avatar-1.webp'),
    ).toBe('user-1/avatar-1.webp');
  });

  it('handles encoded paths, query strings and signed URLs', () => {
    expect(
      storagePathFromAvatarUrl('https://x.supabase.co/storage/v1/object/public/avatars/user%201/a%20b.webp?t=1'),
    ).toBe('user 1/a b.webp');
    expect(
      storagePathFromAvatarUrl('https://x.supabase.co/storage/v1/object/sign/avatars/u/a.webp?token=abc'),
    ).toBe('u/a.webp');
  });

  it('returns null for foreign or empty URLs', () => {
    expect(storagePathFromAvatarUrl(null)).toBeNull();
    expect(storagePathFromAvatarUrl('')).toBeNull();
    expect(storagePathFromAvatarUrl('https://example.com/photo.jpg')).toBeNull();
  });
});
