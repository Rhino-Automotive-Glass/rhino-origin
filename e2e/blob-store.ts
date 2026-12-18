import { BlobNotFoundError, del, head, put } from "@vercel/blob";

/**
 * The CI-only private Blob store rhino-origin-e2e (store_rRN1pCmEMfpiptxY).
 * Its read-write token comes from E2E_BLOB_READ_WRITE_TOKEN (a GitHub Actions
 * secret in CI). Without it, the specs run with no store, as before: uploads
 * and file reads stop at 503 and store-backed tests are skipped.
 *
 * The token must be this store's: a production token in the shell (for example
 * DESIGN_READ_WRITE_TOKEN) never reaches the tests or the app under test.
 */
const E2E_STORE_ID = "rRN1pCmEMfpiptxY";

/** Store ids are not secret; the part after them is, and is never shown. */
const KNOWN_STORES: Record<string, string> = {
  rrn1pcmemfpiptxy: "rhino-origin-e2e",
  smdzfon5u0qaczjx: "rhino-origin-design (production)",
};

export function e2eBlobToken(): string | undefined {
  const token = process.env.E2E_BLOB_READ_WRITE_TOKEN;
  if (!token) return undefined;

  const problem = (why: string) =>
    new Error(`E2E_BLOB_READ_WRITE_TOKEN ${why}. It must be only the rhino-origin-e2e store's token: vercel_blob_rw_${E2E_STORE_ID}_…`);

  // vercel_blob_rw_<store id>_<secret>, the format @vercel/blob parses.
  if (!token.startsWith("vercel_blob_rw_")) {
    throw problem(
      /[="'\s]/.test(token)
        ? "is not a bare token (it has =, quotes or spaces: was the whole KEY=\"value\" line copied?)"
        : "does not start with vercel_blob_rw_",
    );
  }
  const storeId = token.split("_")[3] ?? "";
  if (storeId.toLowerCase() !== E2E_STORE_ID.toLowerCase()) {
    const store = KNOWN_STORES[storeId.toLowerCase()] ?? "another store";
    throw problem(`belongs to ${store}`);
  }
  return token;
}

/** True when the specs run against the real (CI) Blob store. */
export const HAS_STORE = e2eBlobToken() !== undefined;

/** Tells concurrent CI runs' files apart in the shared CI store. */
export const RUN_TAG = process.env.GITHUB_RUN_ID ?? `local-${process.pid}`;

/** A 1x1 transparent PNG. */
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==",
  "base64",
);

function token(): string {
  const value = e2eBlobToken();
  if (!value) throw new Error("No E2E Blob store token");
  return value;
}

export async function putTestBlob(pathname: string) {
  await put(pathname, PNG, {
    access: "private",
    token: token(),
    contentType: "image/png",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

export async function blobExists(pathname: string): Promise<boolean> {
  try {
    await head(pathname, { token: token() });
    return true;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return false;
    throw error;
  }
}

export async function deleteTestBlobs(pathnames: string[]) {
  if (pathnames.length > 0) await del(pathnames, { token: token() }).catch(() => {});
}
