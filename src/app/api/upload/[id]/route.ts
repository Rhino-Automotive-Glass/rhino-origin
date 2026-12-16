import { NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { createClient } from "@/app/lib/supabase/server";
import { EDITOR_LEVEL, getHierarchyLevel } from "@/app/lib/auth/hierarchy";
import { isUserUploadPathname } from "@/lib/upload/paths";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    // Delete the row first (RLS: the uploader, or an admin for an orphaned
    // file) and read back what was deleted. No row means no permission or no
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
        await del(file.blob_pathname);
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
