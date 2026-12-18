import { NextResponse } from "next/server";
import { head, BlobNotFoundError } from "@vercel/blob";
import { createClient } from "@/app/lib/supabase/server";
import { EDITOR_LEVEL, getHierarchyLevel } from "@/app/lib/auth/hierarchy";
import { isUserUploadPathname } from "@/lib/upload/paths";
import { designBlobToken } from "@/lib/upload/store";
import { getFileExtension, PDF_CONTENT_TYPE } from "@/lib/upload/validation";
import { FILE_TYPES, type UploadCompleteRequest, type PersistedFile } from "@/types/upload";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const supabase = await createClient();

    // Verify user is authenticated
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Design files belong to sheets, which only editors and above may create
    // or edit. Without this, any signed-in account, including a self-signup
    // with no role, could get Blob upload tokens.
    if ((await getHierarchyLevel(supabase)) < EDITOR_LEVEL) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body: UploadCompleteRequest = await request.json();

    // Validate required fields
    if (!body.blob_pathname || !body.filename || !body.file_type) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Validate file_type
    if (!FILE_TYPES.includes(body.file_type)) {
      return NextResponse.json(
        { error: "Invalid file type" },
        { status: 400 }
      );
    }

    // Only blobs this user uploaded: /api/upload issues tokens for the
    // caller's own prefix only, so the prefix proves who uploaded the blob.
    if (!isUserUploadPathname(body.blob_pathname, user.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // URL, pathname, size and type come from the Blob store, not the client:
    // the row must describe a blob that exists in this store.
    let blob;
    try {
      blob = await head(body.blob_pathname, { token: designBlobToken() });
    } catch (error) {
      if (error instanceof BlobNotFoundError) {
        return NextResponse.json({ error: "File not found" }, { status: 400 });
      }
      throw error;
    }

    const isPdf = blob.contentType === PDF_CONTENT_TYPE;
    if (isPdf !== (body.file_type === "pdf") ||
        (isPdf && getFileExtension(body.filename) !== ".pdf")) {
      return NextResponse.json({ error: "Invalid PDF file metadata" }, { status: 400 });
    }

    // Insert file metadata into Supabase
    const { data, error } = await supabase
      .from("diseno_files")
      .insert({
        user_id: user.id,
        blob_url: blob.url,
        blob_pathname: blob.pathname,
        filename: body.filename,
        file_size: blob.size,
        content_type: blob.contentType,
        file_type: body.file_type,
      })
      .select()
      .single();

    if (error) {
      console.error("Supabase insert error:", error);
      return NextResponse.json(
        { error: "Failed to save file metadata" },
        { status: 500 }
      );
    }

    const persistedFile: PersistedFile = {
      id: data.id,
      blob_url: data.blob_url,
      blob_pathname: data.blob_pathname,
      filename: data.filename,
      file_size: data.file_size,
      content_type: data.content_type,
      file_type: data.file_type,
      created_at: data.created_at,
    };

    return NextResponse.json({
      success: true,
      id: data.id,
      file: persistedFile,
    });
  } catch (error) {
    console.error("Complete upload error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
