import type { TranslationProviderId } from "@/types/marketplace";
import { stableHash } from "../feed/url.ts";

export interface TranslationRequest {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
}

export interface TranslationResult {
  text: string;
  translated: boolean;
  provider: TranslationProviderId;
  cached?: boolean;
  error?: string;
  retryAt?: number;
}

export interface TranslationProvider {
  id: Exclude<TranslationProviderId, "none">;
  label: string;
  documentationUrl: string;
  limits: string;
  translate(request: TranslationRequest): Promise<TranslationResult>;
}

export function normalizeLanguageCode(value: string | undefined): string {
  if (!value) return "en";
  const normalized = value.trim().replace("_", "-").toLowerCase();
  if (normalized.startsWith("zh")) return normalized.includes("tw") || normalized.includes("hk") ? "zh-TW" : "zh-CN";
  return normalized.split("-")[0] || "en";
}

/** Hard length ceiling: 10 chunks of 450 characters, matching the anonymous daily character quota. */
export const TRANSLATION_MAX_CHARS = 4_500;

const PAUSE_KEY = "fitimart-mymemory-retry-at";
const DAY = 86_400_000;

function retryTime(value: string | null, now: number, fallback: number) {
  const raw = value?.trim() ?? "";
  const deadline = /^\d+$/.test(raw) ? now + Number(raw) * 1000 : Date.parse(raw);
  // Cross-origin responses may hide Retry-After from browser scripts.
  return Number.isSafeInteger(deadline) && deadline >= now && deadline <= 8.64e15
    ? Math.max(now + 1000, deadline)
    : now + fallback;
}

export class MyMemoryTranslationProvider implements TranslationProvider {
  id = "mymemory" as const;
  label = "MyMemory";
  documentationUrl = "https://mymemory.translated.net/doc/spec.php";
  limits = "Anonymous: 5,000 characters/day; no API key; public machine translation";
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private pauseUntil = 0;

  private paused(text: string): TranslationResult | undefined {
    try {
      const saved = Number(globalThis.localStorage?.getItem(PAUSE_KEY));
      if (Number.isSafeInteger(saved) && saved <= 8.64e15) this.pauseUntil = Math.max(this.pauseUntil, saved);
    } catch { /* Private browsing can deny storage. Keep the in-memory deadline. */ }
    if (this.pauseUntil > Date.now()) {
      return { text, translated: false, provider: this.id, retryAt: this.pauseUntil, error: "Translation is temporarily paused." };
    }
  }

  private pause(response: Response, text: string, quota: boolean): TranslationResult {
    this.paused(text);
    const retryAt = retryTime(response.headers?.get("Retry-After") ?? null, Date.now(), quota ? DAY : 60_000);
    this.pauseUntil = Math.max(this.pauseUntil, retryAt);
    try { globalThis.localStorage?.setItem(PAUSE_KEY, String(this.pauseUntil)); } catch { /* Memory fallback. */ }
    return { text, translated: false, provider: this.id, retryAt: this.pauseUntil, error: "Translation is temporarily paused." };
  }

  constructor(options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch.bind(globalThis);
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  async translate(request: TranslationRequest): Promise<TranslationResult> {
    const source = normalizeLanguageCode(request.sourceLanguage);
    const target = normalizeLanguageCode(request.targetLanguage);
    if (!request.text.trim() || source === target) {
      return { text: request.text, translated: false, provider: this.id, cached: false };
    }
    if (request.text.length > TRANSLATION_MAX_CHARS) {
      return {
        text: request.text,
        translated: false,
        provider: this.id,
        cached: false,
        error: `Text exceeds the ${TRANSLATION_MAX_CHARS}-character translation limit; the original is kept.`,
      };
    }
    const chunks: string[] = [];
    let remaining = request.text;
    while (remaining && chunks.length < 10) {
      if (remaining.length <= 450) {
        chunks.push(remaining);
        remaining = "";
        break;
      }
      let splitAt = remaining.lastIndexOf(" ", 450);
      if (splitAt < 200 || remaining.length - splitAt > (9 - chunks.length) * 450) splitAt = 450;
      if (/[\uD800-\uDBFF]/.test(remaining[splitAt - 1])) splitAt--;
      chunks.push(remaining.slice(0, splitAt).trim());
      remaining = remaining.slice(splitAt).trim();
    }
    if (remaining) return { text: request.text, translated: false, provider: this.id, error: "Too many translation chunks." };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const translatedChunks: string[] = [];
      for (const text of chunks) {
        const paused = this.paused(request.text);
        if (paused) return paused;
        const url = new URL("https://api.mymemory.translated.net/get");
        url.searchParams.set("q", text);
        url.searchParams.set("langpair", `${source}|${target}`);
        const response = await this.fetchImpl(url, {
          signal: controller.signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        if (response.status === 429 || response.status === 503) {
          return this.pause(response, request.text, response.status === 429);
        }
        if (!response.ok) throw new Error(`Translation service returned HTTP ${response.status}.`);
        const payload = await response.json() as {
          responseStatus?: number | string;
          responseDetails?: string;
          responseData?: { translatedText?: string };
        };
        if (Number(payload.responseStatus) === 429 || Number(payload.responseStatus) === 503) {
          return this.pause(response, request.text, Number(payload.responseStatus) === 429);
        }
        const translatedText = payload.responseData?.translatedText?.trim();
        if ((payload.responseStatus !== undefined && Number(payload.responseStatus) !== 200) || !translatedText) {
          throw new Error(payload.responseDetails || "Translation service returned no translation.");
        }
        translatedChunks.push(translatedText);
      }
      return { text: translatedChunks.join(" "), translated: true, provider: this.id, cached: false };
    } catch (error) {
      return {
        text: request.text,
        translated: false,
        provider: this.id,
        cached: false,
        error: error instanceof Error ? error.message : "Translation failed.",
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

export interface TranslationCache {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
  clear(): Promise<void>;
}

export class MemoryTranslationCache implements TranslationCache {
  private values = new Map<string, string>();
  async get(key: string) { return this.values.get(key); }
  async set(key: string, value: string) { this.values.set(key, value); }
  async clear() { this.values.clear(); }
}

function openTranslationDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB is unavailable."));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("fitimart-translation-cache", 1);
    request.onerror = () => reject(request.error ?? new Error("Could not open translation cache."));
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("translations")) request.result.createObjectStore("translations");
    };
    request.onsuccess = () => resolve(request.result);
  });
}

export class IndexedDbTranslationCache implements TranslationCache {
  async get(key: string): Promise<string | undefined> {
    try {
      const database = await openTranslationDatabase();
      return await new Promise((resolve, reject) => {
        const request = database.transaction("translations", "readonly").objectStore("translations").get(key);
        request.onsuccess = () => resolve(typeof request.result === "string" ? request.result : undefined);
        request.onerror = () => reject(request.error);
        request.transaction?.addEventListener("complete", () => database.close());
      });
    } catch {
      return undefined;
    }
  }

  async set(key: string, value: string): Promise<void> {
    try {
      const database = await openTranslationDatabase();
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction("translations", "readwrite");
        transaction.objectStore("translations").put(value, key);
        transaction.oncomplete = () => { database.close(); resolve(); };
        transaction.onerror = () => reject(transaction.error);
      });
    } catch {
      // Translation remains available without caching.
    }
  }

  async clear(): Promise<void> {
    try {
      const database = await openTranslationDatabase();
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction("translations", "readwrite");
        transaction.objectStore("translations").clear();
        transaction.oncomplete = () => { database.close(); resolve(); };
        transaction.onerror = () => reject(transaction.error);
      });
    } catch {
      // Best effort.
    }
  }
}

export class TranslationService {
  private readonly provider: TranslationProvider | null;
  private readonly cache: TranslationCache;
  private readonly maxConcurrent: number;
  private readonly inFlight = new Map<string, Promise<TranslationResult>>();
  private activeRequests = 0;
  private readonly recentFailures = new Map<string, number>();
  private readonly waiters: Array<() => void> = [];

  constructor(
    provider: TranslationProvider | null,
    cache: TranslationCache = new IndexedDbTranslationCache(),
    options: { maxConcurrent?: number } = {},
  ) {
    this.provider = provider;
    this.cache = cache;
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? 2);
  }

  /** Identical in-flight requests share one promise; distinct requests wait for a concurrency slot. */
  translate(text: string, sourceLanguage: string, targetLanguage: string): Promise<TranslationResult> {
    if (!this.provider) return Promise.resolve({ text, translated: false, provider: "none" });
    const source = normalizeLanguageCode(sourceLanguage);
    const target = normalizeLanguageCode(targetLanguage);
    if (source === target) return Promise.resolve({ text, translated: false, provider: this.provider.id });
    const key = `${this.provider.id}:${source}:${target}:${stableHash(text)}:${text.length}`;
    const existing = this.inFlight.get(key);
    if (existing) return existing;
    const pending = this.run(this.provider, key, text, source, target);
    this.inFlight.set(key, pending);
    pending.finally(() => this.inFlight.delete(key));
    return pending;
  }

  private async run(provider: TranslationProvider, key: string, text: string, source: string, target: string): Promise<TranslationResult> {
    const cached = await this.cache.get(key).catch(() => undefined);
    if (cached) {
      return { text: cached, translated: true, provider: provider.id, cached: true };
    }
    const retryAt = this.recentFailures.get(key);
    if (retryAt && retryAt > Date.now()) {
      return { text, translated: false, provider: provider.id, retryAt, error: "Translation failed. Try again shortly." };
    }
    this.recentFailures.delete(key);
    await this.acquireSlot();
    try {
      const result = await provider.translate({ text, sourceLanguage: source, targetLanguage: target });
      if (result.translated) await this.cache.set(key, result.text).catch(() => undefined);
      if (result.error && !result.retryAt && text.length <= TRANSLATION_MAX_CHARS) {
        return { ...result, retryAt: this.delayRetry(key) };
      }
      return result;
    } catch (error) {
      return {
        text,
        translated: false,
        provider: provider.id,
        retryAt: this.delayRetry(key),
        cached: false,
        error: error instanceof Error ? error.message : "Translation failed.",
      };
    } finally {
      this.releaseSlot();
    }
  }

  private delayRetry(key: string) {
    const until = Date.now() + 30_000;
    for (const [id, time] of this.recentFailures) {
      if (time <= Date.now()) this.recentFailures.delete(id);
    }
    this.recentFailures.set(key, until);
    return until;
  }

  private acquireSlot(): Promise<void> {
    if (this.activeRequests < this.maxConcurrent) {
      this.activeRequests += 1;
      return Promise.resolve();
    }
    // releaseSlot transfers its existing slot directly to the next waiter.
    return new Promise(resolve => this.waiters.push(resolve));
  }

  private releaseSlot(): void {
    const next = this.waiters.shift();
    if (next) next();
    else this.activeRequests -= 1;
  }

  async clearCache() {
    await this.cache.clear();
  }
}

export const translationService = new TranslationService(new MyMemoryTranslationProvider());
