/** Test accounts from supabase/e2e/seed.sql (local only). */
export const PASSWORD = "e2e-local-password";

export const USERS = {
  editor: { email: "e2e-editor@example.test", id: "00000000-0000-4000-8000-0000000000e1" },
  editor2: { email: "e2e-editor2@example.test", id: "00000000-0000-4000-8000-0000000000e2" },
  qa: { email: "e2e-qa@example.test", id: "00000000-0000-4000-8000-0000000000e3" },
  admin: { email: "e2e-admin@example.test", id: "00000000-0000-4000-8000-0000000000e4" },
  viewer: { email: "e2e-viewer@example.test", id: "00000000-0000-4000-8000-0000000000e5" },
} as const;

export type Role = keyof typeof USERS;

export const authFile = (role: Role) => `playwright/.auth/${role}.json`;

/** The sheet the seed creates for editor2, with one design file. */
export const SEEDED_SHEET = { id: "HO-E2E-OTRO", rhinoCode: "E2E-OTRO" } as const;

/** localStorage key of the app's last abandoned-upload sweep (src/lib/upload/discard.ts). */
export const SWEEP_AT_KEY = "rhino-origin-upload-sweep-at";
