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

const SWEEP_AT_KEY = "rhino-origin-upload-sweep-at";
const SWEEP_EVERY_MS = 24 * 60 * 60 * 1000;

/**
 * Asks the server to delete abandoned uploads (POST /api/upload/cleanup), at
 * most once a day per browser. `keep` is this browser's unsaved draft, which
 * the server cannot see. Fire and forget, like discardFiles.
 */
export function requestUploadSweep(keep: string[]): void {
  try {
    const last = Number(localStorage.getItem(SWEEP_AT_KEY));
    if (last && Date.now() - last < SWEEP_EVERY_MS) return;
    localStorage.setItem(SWEEP_AT_KEY, String(Date.now()));
  } catch {
    return; // no localStorage, no throttle: skip rather than sweep every load
  }
  void fetch("/api/upload/cleanup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ keep }),
    keepalive: true,
  }).catch(() => {});
}
