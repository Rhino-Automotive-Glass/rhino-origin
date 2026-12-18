"use client";

import { useEffect } from "react";
import { useRole } from "@/contexts/RoleContext";
import { draftFileIds } from "@/components/wizard/drafts";
import { requestUploadSweep } from "@/lib/upload/discard";

/**
 * Once a day per browser, for people who upload design files (editors and
 * above), asks the server to remove abandoned uploads: see
 * src/lib/upload/cleanup.ts. Renders nothing.
 */
export default function UploadSweep() {
  const { user, permissions } = useRole();
  const canUpload = permissions?.canCreateSheets === true;

  useEffect(() => {
    if (!canUpload || !user) return;
    const keep = draftFileIds(user.id);
    if (keep) requestUploadSweep(keep);
  }, [canUpload, user]);

  return null;
}
