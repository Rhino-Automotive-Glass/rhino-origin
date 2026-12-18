import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import { ADMIN_LEVEL, EDITOR_LEVEL, getHierarchyLevel } from "@/app/lib/auth/hierarchy";
import { sweepAbandonedUploads } from "@/lib/upload/cleanup";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Most file ids one draft can name; more than this is not a real draft. */
const MAX_KEEP = 500;

/** The caller's draft file ids, from { keep: string[] }; anything else is none. */
function keepIds(body: unknown): Set<string> {
  const keep = (body as { keep?: unknown } | null)?.keep;
  if (!Array.isArray(keep)) return new Set();
  return new Set(
    keep
      .slice(0, MAX_KEEP)
      .filter((id): id is string => typeof id === "string" && UUID_PATTERN.test(id))
  );
}

/**
 * Deletes the caller's abandoned uploads (admins: everyone's): files older
 * than 30 days that no saved sheet links to and the caller's draft does not
 * use, and blobs whose upload never got a row. See src/lib/upload/cleanup.ts.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Same level as uploading and deleting design files.
    const level = await getHierarchyLevel(supabase);
    if (level < EDITOR_LEVEL) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const keep = keepIds(await request.json().catch(() => null));
    const result = await sweepAbandonedUploads(supabase, {
      userId: user.id,
      admin: level >= ADMIN_LEVEL,
      keep,
    });

    if (result.files > 0 || result.blobs > 0) {
      console.info("Upload sweep:", user.id, result);
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error("Upload sweep error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
