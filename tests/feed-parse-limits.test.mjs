import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PARSE_LIMIT, MAX_PARSE_LIMIT, parseFeed } from "../lib/feed/parser.ts";
import { MemoryFeedCache } from "../lib/feed/feed-cache.ts";
import { FeedService } from "../lib/feed/feed-service.ts";
import { createInitialMarketplaceState } from "../lib/storage.ts";

const now = () => new Date("2026-11-07T06:00:00.000Z");

const bigRss = (count) => {
  const items = Array.from(
    { length: count },
    (_, index) =>
      `<item><title>Item ${index}</title><link>https://news.example.org/item/${index}</link><guid>guid-${index}</guid><pubDate>Sun, 01 Nov 2026 06:00:00 GMT</pubDate><description>Description ${index}</description></item>`,
  ).join("");
  return `<rss version="2.0"><channel><title>Big feed</title><link>https://news.example.org</link><description>d</description>${items}</channel></rss>`;
};

const bigJson = (count) =>
  JSON.stringify({
    version: "https://jsonfeed.org/version/1.1",
    title: "Big JSON feed",
    items: Array.from({ length: count }, (_, index) => ({
      id: `json-${index}`,
      url: `https://news.example.org/json/${index}`,
      title: `Item ${index}`,
      content_text: `Description ${index}`,
      date_published: "2026-11-01T06:00:00.000Z",
    })),
  });

test("parse limit defaults to 200 and truncation is reported honestly", () => {
  assert.equal(DEFAULT_PARSE_LIMIT, 200);
  assert.equal(MAX_PARSE_LIMIT, 500);
  const parsed = parseFeed(bigRss(250), { contentType: "application/rss+xml" });
  assert.equal(parsed.items.length, 200);
  assert.equal(parsed.truncated, true);
  assert.equal(parsed.totalParsed, 250);
  const exact = parseFeed(bigRss(200), { contentType: "application/rss+xml" });
  assert.equal(exact.items.length, 200);
  assert.equal(exact.truncated, false);
});

test("caller maxItems is capped at the 500 ceiling", () => {
  const parsed = parseFeed(bigRss(600), { contentType: "application/rss+xml", maxItems: 999 });
  assert.equal(parsed.items.length, MAX_PARSE_LIMIT);
  assert.equal(parsed.truncated, true);
  assert.equal(parsed.totalParsed, 600);
  const smaller = parseFeed(bigRss(250), { contentType: "application/rss+xml", maxItems: 50 });
  assert.equal(smaller.items.length, 50);
  assert.equal(smaller.truncated, true);
});

test("JSON Feed responses truncate at the same limits", () => {
  const parsed = parseFeed(bigJson(250), { contentType: "application/feed+json" });
  assert.equal(parsed.items.length, 200);
  assert.equal(parsed.truncated, true);
  assert.equal(parsed.totalParsed, 250);
});

test("JSON Feed above the 500 ceiling reports the true total and truncation like RSS", () => {
  // Regression: the JSON path previously sliced to 500 before parseFeed computed the counts,
  // so a >500-item feed under-reported totalParsed and could mark truncated=false at the ceiling.
  const atCeiling = parseFeed(bigJson(600), { contentType: "application/feed+json", maxItems: 999 });
  assert.equal(atCeiling.items.length, MAX_PARSE_LIMIT);
  assert.equal(atCeiling.totalParsed, 600);
  assert.equal(atCeiling.truncated, true);
  const atDefault = parseFeed(bigJson(600), { contentType: "application/feed+json" });
  assert.equal(atDefault.items.length, DEFAULT_PARSE_LIMIT);
  assert.equal(atDefault.totalParsed, 600);
  assert.equal(atDefault.truncated, true);
});

test("a truncated refresh is DEGRADED and imports the allowed first items", async () => {
  const service = new FeedService({
    cache: new MemoryFeedCache(),
    now,
    random: () => 0.5,
    proxyFactory: () => ({
      fetchFeed: async () => ({
        body: bigRss(250),
        contentType: "application/rss+xml",
        proxyId: "direct",
        fromCache: false,
        fetchedAt: now().toISOString(),
        attempts: [],
      }),
    }),
  });
  const added = await service.addSubscription(createInitialMarketplaceState(), {
    feedUrl: "https://feeds.example.org/big.xml",
    category: "ARTICLE",
  });
  assert.equal(added.status.status, "DEGRADED");
  assert.equal(added.status.truncated, true);
  assert.equal(added.status.importedCount, 200);
  assert.equal(added.status.deliveryPath, "direct");
});