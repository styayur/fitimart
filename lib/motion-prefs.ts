export const MOTION_PREFS_STORAGE_KEY = "fitimart-motion-prefs-v1";

export interface MotionPrefs {
  celebrationAnimations: boolean;
}

export const DEFAULT_MOTION_PREFS: MotionPrefs = { celebrationAnimations: true };

export type MotionPrefsStorage = Pick<Storage, "getItem" | "setItem">;

function windowStorage(): MotionPrefsStorage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/** Sidecar motion-preference store. Kept outside the persisted marketplace schema so v2 exports stay valid. */
export function loadMotionPrefs(storage: MotionPrefsStorage | undefined = windowStorage()): MotionPrefs {
  if (!storage) return DEFAULT_MOTION_PREFS;
  try {
    const raw = storage.getItem(MOTION_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_MOTION_PREFS;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return DEFAULT_MOTION_PREFS;
    const value = (parsed as Record<string, unknown>).celebrationAnimations;
    return {
      celebrationAnimations: typeof value === "boolean" ? value : DEFAULT_MOTION_PREFS.celebrationAnimations,
    };
  } catch {
    return DEFAULT_MOTION_PREFS;
  }
}

export function saveMotionPrefs(prefs: MotionPrefs, storage: MotionPrefsStorage | undefined = windowStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(MOTION_PREFS_STORAGE_KEY, JSON.stringify({ celebrationAnimations: Boolean(prefs.celebrationAnimations) }));
  } catch {
    // Quota or privacy mode: motion preference is best-effort sidecar data and must never surface as an error.
  }
}