import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import { EDITOR_LEVEL, getHierarchyLevel } from "@/app/lib/auth/hierarchy";
import { isUserUploadPathname } from "@/lib/upload/paths";
import { BlobStoreNotConfigured, designBlobToken } from "@/lib/upload/store";
import { ACCEPTED_EXTENSIONS, ACCEPTED_TYPES, getFileExtension, MAX_FILE_SIZE, PDF_CONTENT_TYPE } from "@/lib/upload/validation";

const allowedExtensions = ACCEPTED_EXTENSIONS.split(",");

// A reason the caller may see. Any other error (Blob service, bugs) is logged
// and answered with a generic message, never its own text.
class UploadRejected extends Error {}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = (await request.json()) as HandleUploadBody;

    // Verify user is authenticated
    const supabase = await createClient();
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

    const jsonResponse = await handleUpload({
      body,
      request,
      token: designBlobToken(),
      onBeforeGenerateToken: async (pathname) => {
        // Tokens only for the caller's own diseno/<user id>/ prefix, so a
        // blob's pathname always names its uploader.
        if (!isUserUploadPathname(pathname, user.id)) {
          throw new UploadRejected("Invalid upload path");
        }

        // Validate file extension
        const extension = getFileExtension(pathname);

        if (!allowedExtensions.includes(extension)) {
          throw new UploadRejected("File type not allowed");
        }

        return {
          allowedContentTypes: extension === ".pdf" ? [PDF_CONTENT_TYPE] : Object.values(ACCEPTED_TYPES).flat(),
          maximumSizeInBytes: MAX_FILE_SIZE,
          // Unguessable URLs, and two files with the same name no longer
          // collide ("blob already exists").
          addRandomSuffix: true,
        };
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    if (error instanceof UploadRejected) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof SyntaxError) {
      // request.json() on a body that is not JSON
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }
    if (error instanceof BlobStoreNotConfigured) {
      console.error(error.message);
      return NextResponse.json({ error: "File storage is not configured" }, { status: 503 });
    }
    console.error("Upload error:", error);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
