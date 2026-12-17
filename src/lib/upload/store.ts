// Server only. Design files live in a private Vercel Blob store
// (rhino-origin-design): no blob opens from its URL. The app reaches it with
// this token, which Vercel sets on the project (store connection, prefix
// DESIGN), and GET /api/upload/[id] serves each file to the people RLS lets
// read its diseno_files row.

export class BlobStoreNotConfigured extends Error {
  constructor() {
    super("DESIGN_READ_WRITE_TOKEN is not set");
  }
}

export function designBlobToken(): string {
  const token = process.env.DESIGN_READ_WRITE_TOKEN;
  if (!token) throw new BlobStoreNotConfigured();
  return token;
}
