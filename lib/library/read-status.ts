export const READ_STATUS_STORAGE_KEY = "fitimart-read-status-v1";

export type ReadStatusMap = Record<string, boolean>;

export type ReadStatusStorage = Pick<Storage, "getItem" | "setItem">;

function windowStorage(): ReadStatusStorage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/** Sidecar read-status store. Kept outside the persisted marketplace schema so v2 exports stay valid. */
export function loadReadStatus(storage: ReadStatusStorage | undefined = windowStorage(), world = "default"): ReadStatusMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(world==="default"?READ_STATUS_STORAGE_KEY:READ_STATUS_STORAGE_KEY+"."+world);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const map: ReadStatusMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (value === true) map[key] = true;
    }
    return map;
  } catch {
    return {};
  }
}

export function saveReadStatus(map: ReadStatusMap, storage: ReadStatusStorage | undefined = windowStorage(), world = "default"): void {
  if (!storage) return;
  try {
    storage.setItem(world==="default"?READ_STATUS_STORAGE_KEY:READ_STATUS_STORAGE_KEY+"."+world, JSON.stringify(map));
  } catch {
    // Quota or privacy mode: read status is best-effort sidecar data and must never surface as an error.
  }
}