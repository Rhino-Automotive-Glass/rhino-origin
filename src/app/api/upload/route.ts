import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import { EDITOR_LEVEL, getHierarchyLevel } from "@/app/lib/auth/hierarchy";
import { isUserUploadPathname } from "@/lib/upload/paths";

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
      onBeforeGenerateToken: async (pathname) => {
        // Tokens only for the caller's own diseno/<user id>/ prefix, so a
        // blob's pathname always names its uploader.
        if (!isUserUploadPathname(pathname, user.id)) {
          throw new Error("Invalid upload path");
        }

        // Validate file extension
        const extension = pathname.toLowerCase().slice(pathname.lastIndexOf("."));
        const allowedExtensions = [
          ".jpg",
          ".jpeg",
          ".png",
          ".gif",
          ".webp",
          ".svg",
          ".txt",
          ".dxf",
          ".dwg",
        ];

        if (!allowedExtensions.includes(extension)) {
          throw new Error("File type not allowed");
        }

        return {
          allowedContentTypes: [
            // Images
            "image/jpeg",
            "image/png",
            "image/gif",
            "image/webp",
            "image/svg+xml",
            // Text
            "text/plain",
            // CAD
            "application/dxf",
            "application/acad",
            "application/x-acad",
            "application/x-autocad",
            "image/vnd.dxf",
            "image/x-dxf",
            "image/vnd.dwg",
            "image/x-dwg",
            "application/dwg",
            "application/x-dwg",
            "application/octet-stream",
          ],
          maximumSizeInBytes: 100 * 1024 * 1024, // 100MB
          // Unguessable URLs, and two files with the same name no longer
          // collide ("blob already exists").
          addRandomSuffix: true,
        };
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed" },
      { status: 400 }
    );
  }
}
