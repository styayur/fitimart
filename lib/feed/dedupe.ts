import type { FeedItem } from "@/types/feed";
import { canonicalizeUrl } from "./url.ts";

/** Strips fragments and tracking parameters so the same article URL groups across sources. */
export function normalizedOriginalUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return canonicalizeUrl(url);
  } catch {
    return undefined;
  }
}

/**
 * Groups feed items that share one normalized original URL across different subscriptions.
 * Items are never merged, deleted, or re-attributed; this only records associations so the
 * UI can surface duplicates while every item keeps its own publisher provenance.
 */
export function crossSourceRelatedGroups(items: FeedItem[]): Map<string, FeedItem[]> {
  const groups = new Map<string, FeedItem[]>();
  for (const item of items) {
    const key = normalizedOriginalUrl(item.originalUrl);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  for (const [key, group] of [...groups]) {
    if (new Set(group.map((item) => item.subscriptionId)).size < 2) groups.delete(key);
  }
  return groups;
}

/** Maps each affected productId to the number of other subscriptions carrying the same article. */
export function relatedSourceCounts(items: FeedItem[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const group of crossSourceRelatedGroups(items).values()) {
    const distinctSubscriptions = new Set(group.map((item) => item.subscriptionId)).size;
    for (const item of group) counts.set(item.productId, distinctSubscriptions - 1);
  }
  return counts;
}