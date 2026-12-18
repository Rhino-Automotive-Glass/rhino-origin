import { NextResponse } from "next/server";
import { del, get } from "@vercel/blob";
import { createClient } from "@/app/lib/supabase/server";
import { EDITOR_LEVEL, getHierarchyLevel } from "@/app/lib/auth/hierarchy";
import { DESIGN_BLOB_ACCESS, isUserUploadPathname } from "@/lib/upload/paths";
import { BlobStoreNotConfigured, designBlobToken } from "@/lib/upload/store";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** RFC 6266 filename* value: UTF-8, percent-encoded. */
function encodeFilename(name: string): string {
  return encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

/**
 * Streams a design file from the private store. Who may read it is decided by
 * RLS on diseno_files: the uploader or an admin, the people who see it in the
 * design step. Files are served from this origin, so the response may never
 * run anything (an SVG can hold scripts): sandboxed (next.config.ts), no
 * sniffing, and only images open inline.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: file, error: selectError } = await supabase
      .from("diseno_files")
      .select("user_id, storage_owner_id, blob_pathname, filename")
      .eq("id", id)
      .maybeSingle();

    if (selectError) {
      console.error("Supabase select error:", selectError);
      return NextResponse.json({ error: "Failed to read file" }, { status: 500 });
    }

    // Account deletion clears user_id. Only admins can still see the row
    // under RLS. Validate the path against the original, DB-stamped UUID.
    const owner = file?.user_id ?? file?.storage_owner_id;
    if (!file || !owner || !isUserUploadPathname(file.blob_pathname, owner)) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const result = await get(file.blob_pathname, {
      access: DESIGN_BLOB_ACCESS,
      token: designBlobToken(),
      ifNoneMatch: request.headers.get("if-none-match") ?? undefined,
    });

    if (!result) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const headers = new Headers({
      // Per user, and checked again on every request.
      "Cache-Control": "private, no-cache",
      ETag: result.blob.etag,
      // The sandbox Content-Security-Policy comes from next.config.ts.
      "X-Content-Type-Options": "nosniff",
    });

    if (result.statusCode === 304) {
      return new Response(null, { status: 304, headers });
    }

    const contentType = result.blob.contentType || "application/octet-stream";
    const disposition = contentType.startsWith("image/") ? "inline" : "attachment";
    headers.set("Content-Type", contentType);
    headers.set(
      "Content-Disposition",
      `${disposition}; filename*=UTF-8''${encodeFilename(file.filename)}`
    );

    return new Response(result.stream, { headers });
  } catch (error) {
    if (error instanceof BlobStoreNotConfigured) {
      console.error(error.message);
      return NextResponse.json({ error: "File storage is not configured" }, { status: 503 });
    }
    console.error("Read file error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const supabase = await createClient();

    // Verify user is authenticated
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Same level as uploading: removing design files is part of editing
    // sheets. RLS applies the same rule.
    if ((await getHierarchyLevel(supabase)) < EDITOR_LEVEL) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // A file that a saved sheet links to stays, row and blob: removing it
    // from the sheet being edited must not break that sheet, or any other
    // sheet that got the same file attached. Editors and above can read
    // every sheet, so this sees them all. Any error keeps the file.
    const { data: linkedSheets, error: linkError } = await supabase
      .from("origin_sheets")
      .select("id")
      .contains("data", { Diseno: { archivos: [{ id }] } })
      .limit(1);

    if (linkError) {
      console.error("Sheet link check error:", linkError);
      return NextResponse.json(
        { error: "Failed to check file usage" },
        { status: 500 }
      );
    }

    if (linkedSheets.length > 0) {
      return NextResponse.json({ success: true, kept: true });
    }

    // Delete the row first (RLS: the uploader if editor or above, or an
    // admin) and read back what was deleted. No row means no permission or no
    // such file; the blob is not touched.
    const { data: file, error: deleteError } = await supabase
      .from("diseno_files")
      .delete()
      .eq("id", id)
      .select("user_id, blob_pathname")
      .maybeSingle();

    if (deleteError) {
      console.error("Supabase delete error:", deleteError);
      return NextResponse.json(
        { error: "Failed to delete file metadata" },
        { status: 500 }
      );
    }

    if (!file) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    // Delete the blob only when its pathname sits under the uploader's own
    // prefix, by pathname, never by a URL taken from the row. Rows from before
    // the prefix existed (blob at the store root), and orphaned rows whose
    // uploader is gone, keep their blob: nothing proves whose it is, and saved
    // sheets may still link to it.
    if (file.user_id && isUserUploadPathname(file.blob_pathname, file.user_id)) {
      try {
        await del(file.blob_pathname, { token: designBlobToken() });
      } catch (blobError) {
        // The row is gone; a leftover blob is only unused storage.
        console.error("Blob deletion error:", blobError);
      }
    } else {
      console.warn("Kept blob of deleted diseno_files row:", id, file.blob_pathname);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete file error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
