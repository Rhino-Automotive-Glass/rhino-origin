// Server only. Removes design files that were uploaded but never ended up in a
// saved sheet: uploads in drafts that were never saved or reopened, and blobs
// whose upload never got a diseno_files row (the tab closed mid-upload).
//
// Runs with the caller's own session, so RLS sets the scope: editors sweep
// their own files, admins sweep everyone's (diseno_files policies from
// 20261217193329). No service key is involved. POST /api/upload/cleanup calls
// it; the app's UploadSweep component calls that once a day per browser.
//
// Unsaved drafts live in each browser's localStorage, which the server cannot
// see. The caller sends its own draft's file ids (keep), and the age limit
// protects drafts in other browsers: a draft untouched for that long is
// treated as abandoned.

import { del, list } from "@vercel/blob";
import type { createClient } from "@/app/lib/supabase/server";
import { sheetFileIds } from "@/lib/upload/discard";
import { isUserUploadPathname, userUploadPrefix } from "@/lib/upload/paths";
import { BlobStoreNotConfigured, designBlobToken } from "@/lib/upload/store";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** A file that no saved sheet links to is abandoned this long after upload. */
export const ABANDONED_FILE_DAYS = 30;

/** A blob with no diseno_files row this long after upload never finished. */
export const ROWLESS_BLOB_HOURS = 24;

// Bounds per sweep; whatever is left goes in the next one.
const MAX_FILES = 200;
const MAX_BLOBS = 500;

// Page and chunk sizes for reads. Every read checks its exact count, so a
// PostgREST row limit smaller than these stops the sweep instead of hiding
// rows (a hidden link or row would get a file deleted).
const SHEET_PAGE = 500;
const PATHNAME_CHUNK = 50;

export interface SweepOptions {
  userId: string;
  /** Hierarchy level 80+: RLS shows and lets them delete every file. */
  admin: boolean;
  /** File ids the caller's own unsaved draft still uses. */
  keep: ReadonlySet<string>;
  now?: Date;
}

export interface SweepResult {
  /** diseno_files rows deleted (with their blobs). */
  files: number;
  /** Blobs deleted that had no row. */
  blobs: number;
  /** False when the Blob store is not configured: only rows were swept. */
  blobsChecked: boolean;
}

export async function sweepAbandonedUploads(
  supabase: Supabase,
  options: SweepOptions
): Promise<SweepResult> {
  const now = options.now ?? new Date();
  const files = await deleteAbandonedFiles(supabase, options, now);
  const blobs = await deleteRowlessBlobs(supabase, options, now);
  return { files, blobs: blobs ?? 0, blobsChecked: blobs !== null };
}

/**
 * Rows older than ABANDONED_FILE_DAYS that no saved sheet links to and the
 * caller's draft does not use. Same rules as DELETE /api/upload/[id]: the row
 * goes first, then the blob, and only a blob under its uploader's prefix.
 */
async function deleteAbandonedFiles(
  supabase: Supabase,
  { userId, admin, keep }: SweepOptions,
  now: Date
): Promise<number> {
  const cutoff = new Date(now.getTime() - ABANDONED_FILE_DAYS * DAY_MS).toISOString();

  let query = supabase
    .from("diseno_files")
    .select("id")
    .lt("created_at", cutoff)
    .order("created_at")
    .limit(MAX_FILES);
  // Editors: their own files (RLS shows no others). Admins: every file.
  if (!admin) query = query.eq("user_id", userId);

  const { data: oldFiles, error } = await query;
  if (error) throw new Error(`Old file query failed: ${error.message}`);

  const candidates = oldFiles.map((f) => f.id as string).filter((id) => !keep.has(id));
  if (candidates.length === 0) return 0;

  const linked = await linkedFileIds(supabase);
  let deleted = 0;

  for (const id of candidates) {
    if (linked.has(id)) continue;

    const { data: file, error: deleteError } = await supabase
      .from("diseno_files")
      .delete()
      .eq("id", id)
      .select("user_id, blob_pathname")
      .maybeSingle();

    if (deleteError) {
      console.error("Upload sweep: row delete failed:", id, deleteError.message);
      continue;
    }
    if (!file) continue; // gone already, or RLS refused
    deleted++;

    if (file.user_id && isUserUploadPathname(file.blob_pathname, file.user_id)) {
      try {
        await del(file.blob_pathname, { token: designBlobToken() });
      } catch (blobError) {
        // The row is gone; the blob has no row now and a later sweep with a
        // configured store removes it.
        console.error("Upload sweep: blob delete failed:", file.blob_pathname, blobError);
      }
    }
  }

  return deleted;
}

/**
 * Every file id that a saved sheet links to (Diseno.archivos). Editors and
 * above read every sheet. Throws rather than return a partial set.
 */
async function linkedFileIds(supabase: Supabase): Promise<Set<string>> {
  const ids = new Set<string>();
  let from = 0;

  for (;;) {
    const { data, count, error } = await supabase
      .from("origin_sheets")
      .select("id, archivos:data->Diseno->archivos", { count: "exact" })
      .order("id")
      .range(from, from + SHEET_PAGE - 1);

    if (error) throw new Error(`Sheet link query failed: ${error.message}`);
    if (count === null) throw new Error("Sheet link query returned no count");

    for (const row of data) {
      for (const id of sheetFileIds({ Diseno: { archivos: row.archivos } })) ids.add(id);
    }

    from += data.length;
    if (from >= count) return ids;
    if (data.length === 0) throw new Error("Sheet link query ended before its count");
  }
}

/**
 * Blobs older than ROWLESS_BLOB_HOURS under the caller's prefix (admins: all
 * of diseno/) that have no diseno_files row. Returns null when the store is
 * not configured.
 */
async function deleteRowlessBlobs(
  supabase: Supabase,
  { userId, admin }: SweepOptions,
  now: Date
): Promise<number | null> {
  let token: string;
  try {
    token = designBlobToken();
  } catch (error) {
    if (error instanceof BlobStoreNotConfigured) return null;
    throw error;
  }

  const cutoff = now.getTime() - ROWLESS_BLOB_HOURS * HOUR_MS;
  const prefix = admin ? "diseno/" : userUploadPrefix(userId);
  let cursor: string | undefined;
  let deleted = 0;

  do {
    const page = await list({ prefix, cursor, token });
    const old = page.blobs
      .filter((b) => b.uploadedAt.getTime() < cutoff)
      .map((b) => b.pathname);

    for (let i = 0; i < old.length; i += PATHNAME_CHUNK) {
      const chunk = old.slice(i, i + PATHNAME_CHUNK);
      const { data, count, error } = await supabase
        .from("diseno_files")
        .select("blob_pathname", { count: "exact" })
        .in("blob_pathname", chunk);

      if (error) throw new Error(`Row check failed: ${error.message}`);
      if (count === null || count !== data.length) {
        throw new Error("Row check returned a partial result");
      }

      const known = new Set(data.map((r) => r.blob_pathname as string));
      const rowless = chunk.filter((p) => !known.has(p)).slice(0, MAX_BLOBS - deleted);
      if (rowless.length > 0) {
        await del(rowless, { token });
        deleted += rowless.length;
      }
      if (deleted >= MAX_BLOBS) return deleted;
    }

    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  return deleted;
}
