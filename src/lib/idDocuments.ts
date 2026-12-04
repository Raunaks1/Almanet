import { supabase } from './supabase';

/**
 * ID document storage for verification.
 *
 * Supabase dashboard requirements (no migrations live in this repo):
 *  - Private storage bucket named `id-documents`.
 *  - `profiles.id_document_url` text column. Despite the name, it stores the
 *    storage object path (e.g. `<uid>/1712-id.pdf`), never a public URL.
 *  - Storage RLS: members insert/read only inside their own `<uid>/` folder;
 *    admins may SELECT every object in the bucket.
 * Full setup instructions live in `SUPABASE_SETUP.md`.
 */
export const ID_DOCUMENTS_BUCKET = 'id-documents';
/** Column on `profiles` that stores the storage object path (not a public URL). */
export const ID_DOCUMENT_COLUMN = 'id_document_url';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

/** Returns a plain-language problem, or null when the file is acceptable. */
export function validateIdDocument(file: File): string | null {
  if (file.size === 0) return 'That file is empty. Choose another file.';
  if (file.size > MAX_BYTES) return 'File is larger than 10 MB.';
  const type = file.type.toLowerCase();
  if (type && !ALLOWED_TYPES.includes(type)) {
    return 'Use a PDF, JPG, PNG, or WebP file.';
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Storage path scoped to the member's folder so RLS can stay per-user.
 * Timestamp + random token guarantee a unique object per upload.
 */
export function idDocumentPath(userId: string, file: File): string {
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const token = Math.random().toString(36).slice(2, 8);
  return `${userId}/${Date.now()}-${token}-id.${ext || 'bin'}`;
}

/** Uploads the file to the private bucket and returns its storage path. */
export async function uploadIdDocument(file: File, userId: string): Promise<string> {
  const path = idDocumentPath(userId, file);
  // Each upload gets a unique timestamped path, so a plain insert is enough.
  // (upsert: true would also require an UPDATE policy on storage.objects.)
  const { error } = await supabase.storage
    .from(ID_DOCUMENTS_BUCKET)
    .upload(path, file, { upsert: false, contentType: file.type || undefined });
  if (error) throw error;
  return path;
}

/**
 * Persists the storage path on the member's profile row.
 * `.select()` makes a zero-row update (profile row not created yet) fail loudly
 * instead of silently dropping the path.
 */
export async function saveIdDocumentPath(userId: string, path: string): Promise<void> {
  const { data, error } = await supabase
    .from('profiles')
    .update({ [ID_DOCUMENT_COLUMN]: path })
    .eq('id', userId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Profile row not found for this account.');
}

/** Short-lived signed URL for a private object. */
export async function createIdDocumentSignedUrl(path: string, expiresInSeconds = 60): Promise<string> {
  const { data, error } = await supabase.storage
    .from(ID_DOCUMENTS_BUCKET)
    .createSignedUrl(path, expiresInSeconds);
  if (error) throw error;
  if (!data?.signedUrl) throw new Error('No signed URL returned.');
  return data.signedUrl;
}

/** Maps Supabase/network failures to plain words for the UI. */
export function describeIdDocumentError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const lower = message.toLowerCase();

  if (lower.includes('bucket not found')) {
    return 'The ID documents bucket is not set up yet. Ask an admin to configure it.';
  }
  if (lower.includes('profile row not found')) {
    return 'Your profile is not ready yet. Refresh the page and try again.';
  }
  if (
    (lower.includes('column') && (lower.includes('does not exist') || lower.includes('could not find'))) ||
    lower.includes('schema cache')
  ) {
    return 'The database is missing the ID document column. Run the setup SQL in SUPABASE_SETUP.md.';
  }
  if (lower.includes('object not found') || lower.includes('not found')) {
    return 'Document not found. It may have been removed.';
  }
  if (
    lower.includes('permission') ||
    lower.includes('denied') ||
    lower.includes('policy') ||
    lower.includes('row-level') ||
    lower.includes('unauthorized')
  ) {
    return 'No permission to view this document.';
  }
  if (lower.includes('jwt') || lower.includes('expired') || lower.includes('session')) {
    return 'Your session expired. Refresh the page and try again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network error. Check your connection and retry.';
  }
  return 'Could not open the document. Please retry.';
}
