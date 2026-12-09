/**
 * Avatar helpers.
 *
 * Uploads and deletions go through the server route `/api/avatar` (POST and
 * DELETE), which owns authentication, size/MIME/magic-byte validation and the
 * database write. This module owns the one thing the browser still needs:
 * turning a stored `profiles.avatar_path` into a public URL. Both the sidebar
 * and the profile screen call `avatarUrl`, so the bucket path is written once.
 */

const PUBLIC_PATH = '/storage/v1/object/public/avatars/';

/**
 * The public URL for a stored avatar path, or null when there is no path.
 *
 * The URL shape lives here rather than in two components: the sidebar used to
 * concatenate the string and the profile screen called `getPublicUrl`, so a
 * bucket or URL change only ever reached one of them. `version` is the optional
 * cache-buster those callers append after an upload or a re-read — the object
 * keeps its path, so a bare `src` would keep showing the previous image.
 */
export function avatarUrl(path, version = 0) {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const url = `${base}${PUBLIC_PATH}${encodeURI(path)}`;
  return version ? `${url}?v=${version}` : url;
}
