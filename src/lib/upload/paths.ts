// Every design file lives under its uploader's prefix in the Blob store:
// diseno/<user id>/<file name>-<random suffix>. /api/upload only issues
// tokens for the caller's own prefix, /api/upload/complete only records blobs
// under it, and the diseno_files_blob_pathname_owner_prefix check enforces it
// in the database, so DELETE /api/upload/[id] can trust a row's pathname.

/** The design store is private: files open only through GET /api/upload/[id]. */
export const DESIGN_BLOB_ACCESS = "private" as const;

/** Where the app serves a design file (thumbnails, downloads). */
export function designFileUrl(id: string): string {
  return `/api/upload/${encodeURIComponent(id)}`;
}

export function userUploadPrefix(userId: string): string {
  return `diseno/${userId}/`;
}

/** A pathname directly under the user's prefix, with a non-empty file name. */
export function isUserUploadPathname(pathname: string, userId: string): boolean {
  const prefix = userUploadPrefix(userId);
  if (!pathname.startsWith(prefix)) return false;
  const name = pathname.slice(prefix.length);
  return name.length > 0 && !name.includes("/");
}
