/**
 * Deletes design files that a form or a sheet no longer uses: after "Limpiar",
 * when a pending edit is dropped, when a sheet is deleted, and when an edit is
 * saved without some of its files.
 *
 * Safe to call with any file id: DELETE /api/upload/[id] keeps every file a
 * saved sheet still links to, and RLS only lets the uploader (or an admin)
 * delete. Runs in the background and survives navigation (keepalive); a
 * failure only leaves unused storage behind.
 */
export function discardFiles(fileIds: Iterable<string>): void {
  for (const id of new Set(fileIds)) {
    void fetch(`/api/upload/${encodeURIComponent(id)}`, {
      method: "DELETE",
      keepalive: true,
    }).catch(() => {});
  }
}

/** File ids a sheet's data links to (Diseno.archivos). */
export function sheetFileIds(data: unknown): string[] {
  const archivos = (data as { Diseno?: { archivos?: unknown } } | null)?.Diseno
    ?.archivos;
  if (!Array.isArray(archivos)) return [];
  return archivos
    .map((a) => (a as { id?: unknown })?.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
}
