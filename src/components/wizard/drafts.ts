import type { OriginSheetMetadata } from "@/types/originSheet";
import type { WizardData } from "./FormDataContext";
import { discardFiles } from "@/lib/upload/discard";

export interface EditTarget {
  id: string;
  revision: string;
  metadata: OriginSheetMetadata;
  fileIds: string[];
}

export interface Draft {
  edit: EditTarget | null;
  form: WizardData;
  step: number;
  interrupted: string[];
  savedAt: number;
}

const prefix = (userId: string) => `rhino-origin-draft:${userId}:`;
const pointer = (userId: string) => `rhino-origin-active:${userId}`;
const newKey = (userId: string) => prefix(userId) + crypto.randomUUID();

function read(key: string): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(draft?.form?.diseno?.persistedFiles) &&
      Array.isArray(draft.interrupted) && (draft.edit === null || draft.edit?.revision)
      ? draft : null;
  } catch {
    return null;
  }
}

function drafts(userId: string) {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix(userId)))
    .map((key) => ({ key, draft: read(key) }))
    .filter((entry): entry is { key: string; draft: Draft } => !!entry.draft)
    .sort((a, b) => b.draft.savedAt - a.draft.savedAt);
}

export function draftFileIds(userId: string) {
  try {
    return drafts(userId).flatMap(({ draft }) => draft.form.diseno.persistedFiles.map((f) => f.id));
  } catch {
    return null; // Skip this sweep if the browser blocked storage.
  }
}

export function clearDraft(userId: string, key: string) {
  localStorage.removeItem(key);
  if (sessionStorage.getItem(pointer(userId)) === key) sessionStorage.removeItem(pointer(userId));
}

// Explicit list actions only replace this tab's draft. A new sheet keeps
// an unfinished new sheet, but never resumes an edit.
export function startDraft(userId: string, next: Draft | null) {
  const active = sessionStorage.getItem(pointer(userId));
  const previous = active?.startsWith(prefix(userId)) ? read(active) : null;
  if (!next && previous && !previous.edit) return;
  const key = newKey(userId);
  if (next) localStorage.setItem(key, JSON.stringify(next));
  sessionStorage.setItem(pointer(userId), key);
  if (active && previous) {
    // A duplicated tab can inherit a pointer to a draft still being edited.
    const discard = () => {
      localStorage.removeItem(active);
      discardFiles(previous.form.diseno.persistedFiles.map((file) => file.id));
    };
    if (navigator.locks) {
      void navigator.locks.request(active, { ifAvailable: true }, (lock) => {
        if (lock) discard();
      });
    } else {
      discard();
    }
  }
}

// Keep the active id tab-local and the data durable across browser restarts.
// A duplicate tab can inherit sessionStorage. An exclusive browser lock stops
// it from resuming a draft that is still open in the original tab.
export function openDraft(
  userId: string,
  ready: (value: { key: string; draft: Draft | null } | "unavailable") => void
) {
  let stopped = false;
  let release: () => void;
  const closed = new Promise<void>((resolve) => { release = resolve; });

  async function open() {
    const active = sessionStorage.getItem(pointer(userId));
    const candidates = active?.startsWith(prefix(userId)) ? [active] : drafts(userId).map((d) => d.key);
    for (const key of [...candidates, newKey(userId)]) {
      if (stopped) return;
      const activate = async () => {
        if (stopped) return;
        sessionStorage.setItem(pointer(userId), key);
        ready({ key, draft: read(key) });
        await closed;
      };
      if (!navigator.locks) {
        await activate();
        return;
      }
      await navigator.locks.request(key, { ifAvailable: true }, async (lock) => {
        if (lock) await activate();
      });
    }
  }
  void open().catch(() => {
    if (!stopped) ready("unavailable");
  });
  return () => {
    stopped = true;
    release();
  };
}
