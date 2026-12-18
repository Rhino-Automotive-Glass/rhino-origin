import { upload } from "@vercel/blob/client";
import { createClient } from "@/app/lib/supabase/client";
import { DESIGN_BLOB_ACCESS, userUploadPrefix } from "@/lib/upload/paths";
import { PDF_CONTENT_TYPE } from "@/lib/upload/validation";
import type {
  FileType,
  UploadCompleteRequest,
  UploadCompleteResponse,
  PersistedFile,
} from "@/types/upload";

const MAX_RETRIES = 3;
const INITIAL_RETRY_DELAY = 1000; // 1 second

interface UploadOptions {
  file: File;
  userId: string;
  signal: AbortSignal;
  fileType: FileType;
  onProgress: (progress: number) => void;
}

interface UploadResult {
  success: boolean;
  persistedFile?: PersistedFile;
  error?: string;
}

async function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function uploadFile(options: UploadOptions): Promise<UploadResult> {
  const { file, fileType, onProgress, signal, userId } = options;

  // /api/upload only issues tokens for the signed-in user's own prefix.
  const {
    data: { user },
  } = await createClient().auth.getUser();
  if (user?.id !== userId) {
    return { success: false, error: "Sesión expirada. Inicia sesión de nuevo." };
  }
  const pathname = `${userUploadPrefix(user.id)}${file.name}`;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      if (signal.aborted) break;
      // Step 1: Upload to Vercel Blob
      onProgress(0);

      const blob = await upload(pathname, file, {
        access: DESIGN_BLOB_ACCESS,
        contentType: fileType === "pdf" ? PDF_CONTENT_TYPE : undefined,
        handleUploadUrl: "/api/upload",
        abortSignal: signal,
        onUploadProgress: (progressEvent) => {
          const progress = Math.round(
            (progressEvent.loaded / progressEvent.total) * 90
          );
          onProgress(progress);
        },
      });

      onProgress(95);

      // Step 2: Save metadata to Supabase
      const completeRequest: UploadCompleteRequest = {
        blob_url: blob.url,
        blob_pathname: blob.pathname,
        filename: file.name,
        file_size: file.size,
        content_type: fileType === "pdf" ? PDF_CONTENT_TYPE : file.type || "application/octet-stream",
        file_type: fileType,
      };

      const response = await fetch("/api/upload/complete", {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(completeRequest),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to save file metadata");
      }

      const result: UploadCompleteResponse & { file?: PersistedFile } =
        await response.json();

      onProgress(100);

      return {
        success: true,
        persistedFile: result.file,
      };
    } catch (error) {
      if (signal.aborted) break;
      lastError = error instanceof Error ? error : new Error(String(error));

      // Don't retry on the last attempt
      if (attempt < MAX_RETRIES - 1) {
        const delayMs = INITIAL_RETRY_DELAY * Math.pow(2, attempt);
        await delay(delayMs);
      }
    }
  }

  return {
    success: false,
    error: lastError?.message || "Upload failed after retries",
  };
}

export async function deleteFile(fileId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetch(`/api/upload/${fileId}`, {
      method: "DELETE",
    });

    // 404: no file of the user's to delete (already gone, or uploaded by
    // someone else for the sheet being edited). Removing it from the form is
    // still right.
    if (!response.ok && response.status !== 404) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || "Failed to delete file");
    }

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Delete failed",
    };
  }
}
