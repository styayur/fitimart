import test from "node:test";
import assert from "node:assert/strict";
import { crossSourceRelatedGroups, normalizedOriginalUrl, relatedSourceCounts } from "../lib/feed/dedupe.ts";

const item = (id, subscriptionId, productId, originalUrl) => ({
  id,
  stableKey: `${subscriptionId}::${id}`,
  sourceId: `source-${subscriptionId}`,
  subscriptionId,
  itemIdentifier: id,
  originalUrl,
  publishedAt: undefined,
  title: `Title ${id}`,
  description: "d",
  contentType: "ARTICLE",
  fetchedAt: "2026-11-07T06:00:00.000Z",
  importStatus: "IMPORTED",
  productId,
});

test("normalizedOriginalUrl strips fragments, ports, and tracking parameters", () => {
  assert.equal(normalizedOriginalUrl("https://Example.org:443/a?utm_source=x&b=2#frag"), "https://example.org/a?b=2");
  assert.equal(normalizedOriginalUrl(undefined), undefined);
  assert.equal(normalizedOriginalUrl("not a url"), undefined);
});

test("cross-source groups associate the same article across subscriptions without merging items", () => {
  const items = [
    item("a1", "sub-1", "p1", "https://news.example.org/story?utm_medium=email"),
    item("a2", "sub-2", "p2", "https://news.example.org/story#comments"),
    item("b1", "sub-1", "p3", "https://news.example.org/other"),
    item("b2", "sub-1", "p4", "https://news.example.org/other"),
    item("c1", "sub-3", "p5", undefined),
  ];
  const groups = crossSourceRelatedGroups(items);
  assert.equal(groups.size, 1);
  const group = groups.get("https://news.example.org/story");
  assert.equal(group.length, 2);
  assert.deepEqual(group.map((entry) => entry.subscriptionId), ["sub-1", "sub-2"]);
  const counts = relatedSourceCounts(items);
  assert.equal(counts.get("p1"), 1);
  assert.equal(counts.get("p2"), 1);
  assert.equal(counts.has("p3"), false);
  assert.equal(counts.has("p5"), false);
});