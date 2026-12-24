import type { FeedCache, ProxyFetchResult } from "./proxy-service.ts";
import { ProxyService } from "./proxy-service.ts";
import { parseFeed } from "./parser.ts";
import { assertSafeFeedUrl, canonicalizeUrl, safeHttpUrl } from "./url.ts";
import type { FeedFormat, ProxyAdapterId, ProxySettings } from "@/types/feed";

/** Bounded list of conventional feed paths probed when a homepage declares no alternate links. */
export const COMMON_FEED_PATHS = [
  "/feed",
  "/feed.xml",
  "/rss",
  "/rss.xml",
  "/atom.xml",
  "/index.xml",
  "/feed/json",
  "/feeds/posts/default",
  "/feeds/feed.xml",
  "/blog/feed",
  "/?feed=rss2",
] as const;

export interface AlternateLink {
  url: string;
  type?: string;
  title?: string;
}

function attribute(tag: string, name: string): string | undefined {
  const match = tag.match(new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i"));
  if (!match) return undefined;
  return (match[1] ?? match[2] ?? match[3] ?? "").trim();
}

/** Extracts <link rel="alternate"> declarations from an HTML document, resolving relative URLs against the homepage. */
export function extractAlternateLinks(html: string, homePageUrl: string): AlternateLink[] {
  const links: AlternateLink[] = [];
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0];
    const rel = attribute(tag, "rel");
    if (!rel || !/(?:^|\s)alternate(?:\s|$)/i.test(rel)) continue;
    const href = attribute(tag, "href");
    const url = safeHttpUrl(href, homePageUrl);
    if (!url) continue;
    links.push({ url, type: attribute(tag, "type"), title: attribute(tag, "title") });
  }
  return links;
}

export function classifyFeedBody(body: string, contentType?: string): { format: FeedFormat; title: string } | undefined {
  try {
    const parsed = parseFeed(body, { contentType, maxItems: 3 });
    return { format: parsed.format, title: parsed.title };
  } catch {
    return undefined;
  }
}

export interface DiscoveredFeed {
  url: string;
  format: Exclude<FeedFormat, "UNKNOWN">;
  title?: string;
  discoveredVia: "alternate-link" | "common-path";
  via?: ProxyAdapterId;
}

export interface DiscoveryFailure {
  url: string;
  reason: string;
}

export interface DiscoveryResult {
  homePageUrl: string;
  feeds: DiscoveredFeed[];
  failures: DiscoveryFailure[];
  /** True when more candidates existed than the probe budget allowed. */
  probeBudgetExhausted: boolean;
}

export interface DiscoveryOptions {
  proxySettings: ProxySettings;
  cache: FeedCache;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
  maxBytes?: number;
  /** Upper bound on probed candidates; defaults to 8. */
  maxProbes?: number;
  /** Maximum simultaneous probes; defaults to 3. */
  concurrency?: number;
  now?: () => Date;
}

function buildCandidates(homePageUrl: string, alternates: AlternateLink[], maxProbes: number): { candidates: Array<{ url: string; discoveredVia: "alternate-link" | "common-path" }>; probeBudgetExhausted: boolean } {
  const seen = new Set<string>();
  const candidates: Array<{ url: string; discoveredVia: "alternate-link" | "common-path" }> = [];
  const add = (url: string, discoveredVia: "alternate-link" | "common-path") => {
    let canonical: string;
    try {
      canonical = canonicalizeUrl(url);
    } catch {
      return;
    }
    if (seen.has(canonical)) return;
    seen.add(canonical);
    candidates.push({ url: canonical, discoveredVia });
  };

  for (const link of alternates) add(link.url, "alternate-link");
  let home: URL;
  try {
    home = new URL(homePageUrl);
  } catch {
    return { candidates, probeBudgetExhausted: false };
  }
  for (const path of COMMON_FEED_PATHS) {
    add(new URL(path, `${home.origin}/`).toString(), "common-path");
  }
  const exhausted = candidates.length > maxProbes;
  return { candidates: candidates.slice(0, maxProbes), probeBudgetExhausted: exhausted };
}

/**
 * Discovers candidate feeds from a homepage: declared alternate links first, then bounded
 * common-path probing. All network access goes through the same safe-URL and proxy chain as
 * feed fetching, is bounded by maxProbes/concurrency/timeout, and honours cancellation.
 */
export async function discoverFeeds(homepageUrl: string, options: DiscoveryOptions): Promise<DiscoveryResult> {
  const home = assertSafeFeedUrl(homepageUrl);
  const canonicalHome = home.toString();
  const maxProbes = Math.max(1, Math.min(options.maxProbes ?? 8, 20));
  const concurrency = Math.max(1, Math.min(options.concurrency ?? 3, maxProbes));
  const probe = new ProxyService({
    proxySettings: options.proxySettings,
    cache: options.cache,
    fetchImpl: options.fetchImpl,
    now: options.now,
  });

  let homeDocument: ProxyFetchResult;
  try {
    homeDocument = await probe.fetchDocument(canonicalHome, {
      signal: options.signal,
      timeoutMs: options.timeoutMs,
      maxBytes: options.maxBytes ?? 3 * 1024 * 1024,
    });
  } catch (error) {
    throw error instanceof Error ? error : new Error("The homepage could not be retrieved.");
  }

  const alternates = extractAlternateLinks(homeDocument.body, canonicalHome);
  const { candidates, probeBudgetExhausted } = buildCandidates(canonicalHome, alternates, maxProbes);
  if (options.signal?.aborted) {
    throw Object.assign(new Error("The feed discovery was cancelled."), { code: "CANCELLED" });
  }

  const feeds: DiscoveredFeed[] = [];
  const failures: DiscoveryFailure[] = [];
  let cursor = 0;
  const worker = async () => {
    while (cursor < candidates.length) {
      if (options.signal?.aborted) return;
      const index = cursor++;
      const candidate = candidates[index];
      try {
        const document = await probe.fetchDocument(candidate.url, {
          signal: options.signal,
          timeoutMs: options.timeoutMs,
          maxBytes: options.maxBytes,
        });
        const classified = classifyFeedBody(document.body, document.contentType);
        if (!classified || classified.format === "UNKNOWN") {
          failures.push({ url: candidate.url, reason: "The response was not a recognized RSS, Atom, or JSON Feed document." });
          continue;
        }
        feeds.push({
          url: candidate.url,
          format: classified.format,
          title: classified.title,
          discoveredVia: candidate.discoveredVia,
          via: document.proxyId,
        });
      } catch (error) {
        if ((error as { code?: string }).code === "CANCELLED" || options.signal?.aborted) return;
        failures.push({ url: candidate.url, reason: error instanceof Error ? error.message : "The candidate could not be probed." });
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  feeds.sort((a, b) => {
    const rank = (feed: DiscoveredFeed) => (feed.discoveredVia === "alternate-link" ? 0 : 1);
    return rank(a) - rank(b);
  });
  return { homePageUrl: canonicalHome, feeds, failures, probeBudgetExhausted };
}