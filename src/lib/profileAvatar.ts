/* ═══════════════════════════════════════════════════════════════
   Profile avatar helpers: client validation, canvas resize/compress
   (metadata stripped by re-encoding), storage path utilities and the
   app-wide "profile updated" event used by the shell.
   No dependencies, no message/user content is ever logged.
   ══════════════════════════════════════════════════════════════ */

export const AVATAR_BUCKET = 'avatars';
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_SIZE = 512;
export const AVATAR_WEBP_QUALITY = 0.85;

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;

export interface AvatarFileLike {
  name: string;
  type: string;
  size: number;
}

/**
 * Client-side gate before any processing: MIME + extension must both be
 * JPEG/PNG/WebP and the file must be at most 5 MB. Returns a user-facing
 * message, or null when the file is acceptable.
 */
export function validateAvatarFile(file: AvatarFileLike): string | null {
  if (file.size > AVATAR_MAX_BYTES) {
    return 'That image is larger than 5 MB. Choose a smaller photo.';
  }
  if (!ALLOWED_MIME.has(file.type.toLowerCase())) {
    return 'Use a JPEG, PNG or WebP image.';
  }
  if (!ALLOWED_EXT.test(file.name)) {
    return 'Use a JPEG, PNG or WebP image.';
  }
  return null;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('unreadable-image'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), type, quality);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Center-crops to a square, draws it at 512x512 and re-encodes to WebP
 * (quality 0.85), falling back to JPEG when WebP encoding is unavailable.
 * Re-encoding also strips EXIF/GPS metadata.
 */
export async function processAvatarImage(file: File): Promise<File> {
  const img = await loadImage(file);
  const sourceWidth = img.naturalWidth || img.width;
  const sourceHeight = img.naturalHeight || img.height;
  const side = Math.min(sourceWidth, sourceHeight);
  if (!side) throw new Error('empty-image');

  const sx = (sourceWidth - side) / 2;
  const sy = (sourceHeight - side) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas-unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

  let blob = await canvasToBlob(canvas, 'image/webp', AVATAR_WEBP_QUALITY);
  let type = 'image/webp';
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', AVATAR_WEBP_QUALITY);
    type = 'image/jpeg';
  }
  if (!blob) throw new Error('encode-failed');

  const ext = type === 'image/jpeg' ? 'jpg' : 'webp';
  return new File([blob], `avatar.${ext}`, { type: blob.type || type });
}

/** Unique, user-scoped object path: `${userId}/avatar-${timestamp}.${ext}`. */
export function avatarStoragePath(userId: string, file: { type: string }, now = Date.now()): string {
  const ext = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp';
  return `${userId}/avatar-${now}.${ext}`;
}

/** Extracts the object path from a public/signed URL in the avatars bucket. */
export function storagePathFromAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const markers = ['/storage/v1/object/public/avatars/', '/storage/v1/object/sign/avatars/'];
  for (const marker of markers) {
    const index = url.indexOf(marker);
    if (index === -1) continue;
    const rest = url.slice(index + marker.length).split(/[?#]/)[0];
    if (!rest) return null;
    try {
      return decodeURIComponent(rest);
    } catch {
      return rest;
    }
  }
  return null;
}

/* ─── App-wide profile update event ───
   useAuth exposes refreshProfile() per hook instance; there is no shared
   store, so the Profile page announces a successful save and the shell
   (AppShell) re-fetches its own profile to update every consumer. */

export const PROFILE_UPDATED_EVENT = 'almanet:profile-updated';

export interface ProfileUpdatedDetail {
  avatar_url?: string | null;
}

export function notifyProfileUpdated(detail: ProfileUpdatedDetail = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ProfileUpdatedDetail>(PROFILE_UPDATED_EVENT, { detail }));
}

export function onProfileUpdated(handler: (detail: ProfileUpdatedDetail) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    handler((event as CustomEvent<ProfileUpdatedDetail>).detail ?? {});
  };
  window.addEventListener(PROFILE_UPDATED_EVENT, listener);
  return () => window.removeEventListener(PROFILE_UPDATED_EVENT, listener);
}
