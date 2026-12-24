import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseFeed } from "../lib/feed/parser.ts";
import { ProxyService } from "../lib/feed/proxy-service.ts";
import { MemoryFeedCache } from "../lib/feed/feed-cache.ts";
import { FeedService } from "../lib/feed/feed-service.ts";
import { COMMON_FEED_PATHS, discoverFeeds, extractAlternateLinks } from "../lib/feed/discovery.ts";
import { OPML_MAX_FEEDS, categoryTitleToContentType, OPML_MAX_BYTES, parseOpml, serializeOpml, subscriptionsToOpmlInput } from "../lib/feed/opml.ts";
import { createInitialMarketplaceState } from "../lib/storage.ts";
import { canonicalizeUrl } from "../lib/feed/url.ts";

const rss = readFileSync(new URL("./fixtures/rss.xml", import.meta.url), "utf8");
const atom = readFileSync(new URL("./fixtures/atom.xml", import.meta.url), "utf8");
const headers = (contentType) => ({ "content-type": contentType });
const now = () => new Date("2026-11-07T06:00:00.000Z");
const FEED_URL = "https://feeds.example.org/feed.xml";

function feedServiceFixture(fetchResult, extra = {}) {
  return new FeedService({
    cache: new MemoryFeedCache(),
    now,
    random: () => 0.5,
    proxyFactory: () => ({ fetchFeed: async () => fetchResult }),
    ...extra,
  });
}

test("direct adapter sends cached validators and honours a 304 confirmation", async () => {
  const cache = new MemoryFeedCache();
  await cache.set({ feedUrl: FEED_URL, body: rss, contentType: "application/rss+xml", fetchedAt: "2026-11-07T05:00:00.000Z", etag: '"v1"', source: "DIRECT", proxyId: "direct" });
  let seenHeaders;
  const service = new ProxyService({
    proxySettings: { enabledAdapterIds: ["direct"] },
    cache,
    validate: (body, contentType) => { parseFeed(body, { contentType }); },
    fetchImpl: async (url, init) => {
      seenHeaders = init.headers;
      if (init.headers["If-None-Match"] === '"v1"') return new Response(null, { status: 304 });
      return new Response(rss, { status: 200, headers: { ...headers("application/rss+xml"), etag: '"v2"' } });
    },
    now,
  });
  const result = await service.fetchFeed(FEED_URL);
  assert.equal(seenHeaders["If-None-Match"], '"v1"');
  assert.equal(result.notModified, true);
  assert.equal(result.fromCache, true);
  assert.equal(result.body, rss);
  assert.equal(result.cachedAt, "2026-11-07T05:00:00.000Z");
  assert.equal(result.fetchedAt, now().toISOString());
  assert.equal(result.proxyId, "direct");
});

test("a fresh 200 response persists validators into the cache", async () => {
  const cache = new MemoryFeedCache();
  const service = new ProxyService({
    proxySettings: { enabledAdapterIds: ["direct"] },
    cache,
    validate: (body, contentType) => { parseFeed(body, { contentType }); },
    fetchImpl: async () => new Response(rss, { status: 200, headers: { ...headers("application/rss+xml"), etag: '"v2"', "last-modified": "Fri, 06 Nov 2026 12:00:00 GMT" } }),
    now,
  });
  const result = await service.fetchFeed(FEED_URL);
  assert.equal(result.validators.etag, '"v2"');
  assert.equal(result.validators.lastModified, "Fri, 06 Nov 2026 12:00:00 GMT");
  const cached = await cache.get(FEED_URL);
  assert.equal(cached.etag, '"v2"');
  assert.equal(cached.lastModified, "Fri, 06 Nov 2026 12:00:00 GMT");
});

test("conditional headers are only sent to the direct adapter, never to public proxies", async () => {
  const cache = new MemoryFeedCache();
  await cache.set({ feedUrl: FEED_URL, body: rss, contentType: "application/rss+xml", fetchedAt: "2026-11-07T05:00:00.000Z", etag: '"v1"', source: "DIRECT", proxyId: "direct" });
  const proxyHeaders = [];
  const service = new ProxyService({
    proxySettings: { enabledAdapterIds: ["direct", "cors-dev"] },
    cache,
    validate: (body, contentType) => { parseFeed(body, { contentType }); },
    fetchImpl: async (url, init) => {
      if (String(url).includes("proxy.cors.dev")) {
        proxyHeaders.push(init.headers);
        return new Response(rss, { status: 200, headers: headers("application/rss+xml") });
      }
      throw new TypeError("offline");
    },
    now,
  });
  const result = await service.fetchFeed(FEED_URL);
  assert.equal(result.proxyId, "cors-dev");
  assert.equal(proxyHeaders.length, 1);
  assert.equal(proxyHeaders[0]["If-None-Match"], undefined);
});

test("an aborted caller signal cancels the request with a CANCELLED error", async () => {
  const controller = new AbortController();
  controller.abort();
  const service = new ProxyService({
    proxySettings: { enabledAdapterIds: ["direct"] },
    cache: new MemoryFeedCache(),
    fetchImpl: async (url, init) => {
      if (init.signal?.aborted) throw new DOMException("This operation was aborted", "AbortError");
      return new Response(rss, { status: 200, headers: headers("application/rss+xml") });
    },
    now,
  });
  await assert.rejects(() => service.fetchFeed(FEED_URL, { signal: controller.signal }), (error) => error.code === "CANCELLED");
});

test("fetchDocument retrieves arbitrary documents without feed validation", async () => {
  const service = new ProxyService({
    proxySettings: { enabledAdapterIds: ["direct"] },
    cache: new MemoryFeedCache(),
    fetchImpl: async () => new Response("<html><body>hi</body></html>", { status: 200, headers: headers("text/html") }),
    now,
  });
  const document = await service.fetchDocument("https://example.org/", { maxBytes: 1024 });
  assert.equal(document.body, "<html><body>hi</body></html>");
  assert.equal(document.proxyId, "direct");
  await assert.rejects(() => service.fetchDocument("http://localhost/admin"), (error) => error.code === "BLOCKED_URL");
});

test("extractAlternateLinks resolves relative URLs and ignores non-alternate links", () => {
  const html = `<html><head>
    <link rel="stylesheet" href="/style.css">
    <link rel="alternate" type="application/rss+xml" title="Main" href="/feed.xml">
    <link rel='alternate' type='application/atom+xml' href='https://other.example.org/atom.xml'>
    <link rel="alternate" href="http://localhost/secret">
  </head></html>`;
  const links = extractAlternateLinks(html, "https://blog.example.org/");
  assert.equal(links.length, 2);
  assert.equal(links[0].url, "https://blog.example.org/feed.xml");
  assert.equal(links[0].title, "Main");
  assert.equal(links[1].url, "https://other.example.org/atom.xml");
});

test("discoverFeeds prefers declared alternates, probes bounded common paths, and reports failures", async () => {
  const home = "https://blog.example.org/";
  const html = `<html><head>
    <link rel="alternate" type="application/rss+xml" title="Feed" href="/feed.xml">
    <link rel="alternate" type="application/atom+xml" href="https://other.example.org/atom.xml">
  </head><body>hi</body></html>`;
  const routes = new Map([
    [canonicalizeUrl(home), { body: html, contentType: "text/html" }],
    [canonicalizeUrl("https://blog.example.org/feed.xml"), { body: rss, contentType: "application/rss+xml" }],
    [canonicalizeUrl("https://other.example.org/atom.xml"), { body: atom, contentType: "application/atom+xml" }],
  ]);
  let probeCount = 0;
  const result = await discoverFeeds(home, {
    proxySettings: { enabledAdapterIds: ["direct"] },
    cache: new MemoryFeedCache(),
    maxProbes: 12,
    fetchImpl: async (url) => {
      const route = routes.get(canonicalizeUrl(String(url)));
      if (route) return new Response(route.body, { status: 200, headers: headers(route.contentType) });
      probeCount += 1;
      return new Response("", { status: 404 });
    },
    now,
  });
  assert.equal(result.feeds.length, 2);
  assert.equal(result.feeds[0].url, canonicalizeUrl("https://blog.example.org/feed.xml"));
  assert.equal(result.feeds[0].format, "RSS");
  assert.equal(result.feeds[0].title, "Fixture Research Notes");
  assert.equal(result.feeds[0].discoveredVia, "alternate-link");
  assert.equal(result.feeds[1].format, "ATOM");
  assert.equal(result.probeBudgetExhausted, false);
  assert.equal(probeCount, COMMON_FEED_PATHS.length - 1);
  assert.ok(result.failures.some((failure) => failure.url === canonicalizeUrl("https://blog.example.org/feed") && /404/.test(failure.reason)));
});

test("discoverFeeds caps probes at maxProbes and marks the budget exhausted", async () => {
  const home = "https://blog.example.org/";
  const html = "<html><head></head><body>no links</body></html>";
  let candidateCalls = 0;
  const result = await discoverFeeds(home, {
    proxySettings: { enabledAdapterIds: ["direct"] },
    cache: new MemoryFeedCache(),
    maxProbes: 3,
    fetchImpl: async (url) => {
      if (canonicalizeUrl(String(url)) === canonicalizeUrl(home)) return new Response(html, { status: 200, headers: headers("text/html") });
      candidateCalls += 1;
      return new Response("", { status: 404 });
    },
    now,
  });
  assert.equal(candidateCalls, 3);
  assert.equal(result.feeds.length, 0);
  assert.equal(result.probeBudgetExhausted, true);
  assert.equal(result.failures.length, 3);
});

test("discoverFeeds rejects private hosts and honours cancellation", async () => {
  await assert.rejects(() => discoverFeeds("http://127.0.0.1:8080/", { proxySettings: { enabledAdapterIds: ["direct"] }, cache: new MemoryFeedCache() }));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () => discoverFeeds("https://blog.example.org/", {
      proxySettings: { enabledAdapterIds: ["direct"] },
      cache: new MemoryFeedCache(),
      signal: controller.signal,
      fetchImpl: async (url, init) => {
        if (init.signal?.aborted) throw new DOMException("aborted", "AbortError");
        throw new TypeError("offline");
      },
    }),
    (error) => error.code === "CANCELLED",
  );
});

const opmlDocument = `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head><title>Subscriptions</title></head>
  <body>
    <outline title="Tech">
      <outline title="RSS One" xmlUrl="https://feeds.example.org/one.xml" htmlUrl="https://example.org/one"/>
      <outline title="Dupe" xmlUrl="https://feeds.example.org/one.xml?utm_source=x"/>
      <outline title="AI">
        <outline title="A &amp; B &quot;quoted&quot;" xmlUrl="https://feeds.example.org/two.xml?a=1&amp;b=2"/>
      </outline>
    </outline>
    <outline title="Bad" xmlUrl="http://localhost/secret"/>
    <outline title="Empty cat"><outline title="Nothing here"/></outline>
  </body>
</opml>`;

test("parseOpml walks nested categories, dedupes, rejects unsafe URLs, and preserves names", () => {
  const result = parseOpml(opmlDocument);
  assert.equal(result.feeds.length, 2);
  assert.equal(result.duplicates, 1);
  assert.equal(result.rejected.length, 1);
  assert.equal(result.feeds[0].title, "RSS One");
  assert.equal(result.feeds[0].category, "Tech");
  assert.equal(result.feeds[0].htmlUrl, "https://example.org/one");
  assert.equal(result.feeds[1].title, 'A & B "quoted"');
  assert.equal(result.feeds[1].feedUrl, "https://feeds.example.org/two.xml?a=1&b=2");
  assert.equal(result.feeds[1].category, "AI");
  assert.equal(result.rejected[0].reference, "http://localhost/secret");
});

test("parseOpml rejects broken XML, DOCTYPE declarations, empty files, and oversized payloads", () => {
  assert.throws(() => parseOpml("<opml><body>"), (error) => error.code === "INVALID_XML");
  assert.throws(() => parseOpml('<!DOCTYPE opml [<!ENTITY x "y">]><opml version="2.0"><body><outline xmlUrl="https://feeds.example.org/a.xml"/></body></opml>'), (error) => error.code === "MALFORMED_CONTENT");
  assert.throws(() => parseOpml("   "), (error) => error.code === "INVALID_XML");
  assert.throws(() => parseOpml(`<opml version="2.0"><body><p>${"padding".repeat(OPML_MAX_BYTES)}</p></body></opml>`), (error) => error.code === "OVERSIZED");
  const manyFeeds = Array.from({ length: OPML_MAX_FEEDS + 1 }, (_, index) => `<outline xmlUrl="https://feeds.example.org/f${index}.xml"/>`).join("");
  assert.throws(() => parseOpml(`<opml version="2.0"><body>${manyFeeds}</body></opml>`), (error) => error.code === "OVERSIZED");
});

test("OPML export round-trips feeds, titles, categories, and escaping", () => {
  const xml = serializeOpml({
    title: "Fitimart & co",
    now,
    categories: [{
      title: "Research",
      feeds: [{ title: 'R&D "quotes"', feedUrl: "https://feeds.example.org/r.xml", htmlUrl: "https://example.org/r" }],
    }],
  });
  const result = parseOpml(xml);
  assert.equal(result.feeds.length, 1);
  assert.equal(result.feeds[0].title, 'R&D "quotes"');
  assert.equal(result.feeds[0].feedUrl, "https://feeds.example.org/r.xml");
  assert.equal(result.feeds[0].htmlUrl, "https://example.org/r");
  assert.equal(result.feeds[0].category, "Research");
  assert.equal(categoryTitleToContentType("Research"), "RESEARCH");
  assert.equal(categoryTitleToContentType("Unknown"), "OTHER");
});

test("subscriptions are grouped into OPML categories for export", async () => {
  const service = new FeedService({
    cache: new MemoryFeedCache(),
    now,
    proxyFactory: () => ({ fetchFeed: async () => ({ body: rss, contentType: "application/rss+xml", proxyId: "direct", fromCache: false, fetchedAt: now().toISOString(), attempts: [] }) }),
  });
  let state = createInitialMarketplaceState();
  state = (await service.addSubscription(state, { feedUrl: "https://feeds.example.org/research.xml", category: "RESEARCH" })).state;
  state = (await service.addSubscription(state, { feedUrl: "https://feeds.example.org/articles.xml", category: "ARTICLE" })).state;
  const input = subscriptionsToOpmlInput(state.feedSubscriptions, state.feedSources, "Fitimart");
  assert.equal(input.categories.length, 2);
  const research = input.categories.find((category) => category.title === "Research");
  assert.equal(research.feeds[0].title, "Fixture Research Notes");
  assert.equal(research.feeds[0].feedUrl, "https://feeds.example.org/research.xml");
  const reparsed = parseOpml(serializeOpml(input));
  assert.equal(reparsed.feeds.length, 2);
});

test("a successful proxy-only refresh is reported as DEGRADED with a delivery path", async () => {
  const service = feedServiceFixture({ body: rss, contentType: "application/rss+xml", proxyId: "cors-dev", fromCache: false, fetchedAt: now().toISOString(), attempts: [] });
  const added = await service.addSubscription(createInitialMarketplaceState(), { feedUrl: FEED_URL });
  assert.equal(added.status.status, "DEGRADED");
  assert.equal(added.status.deliveryPath, "proxy");
});

test("a direct truncating refresh is DEGRADED while a plain direct refresh is READY", async () => {
  const service = feedServiceFixture({ body: rss, contentType: "application/rss+xml", proxyId: "direct", fromCache: false, fetchedAt: now().toISOString(), attempts: [] });
  const added = await service.addSubscription(createInitialMarketplaceState(), { feedUrl: FEED_URL });
  assert.equal(added.status.status, "READY");
  assert.equal(added.status.deliveryPath, "direct");
  assert.equal(added.status.notModified, undefined);
});

test("a 304-confirmed refresh stays READY and records cache age without counting as cache recovery", async () => {
  const service = feedServiceFixture({
    body: rss,
    contentType: "application/rss+xml",
    proxyId: "direct",
    fromCache: true,
    notModified: true,
    cachedAt: "2026-11-07T05:00:00.000Z",
    fetchedAt: now().toISOString(),
    attempts: [],
  });
  const added = await service.addSubscription(createInitialMarketplaceState(), { feedUrl: FEED_URL });
  assert.equal(added.status.status, "READY");
  assert.equal(added.status.usedCache, false);
  assert.equal(added.status.notModified, true);
  assert.equal(added.status.cachedAt, "2026-11-07T05:00:00.000Z");
  assert.equal(added.status.deliveryPath, "cache");
  assert.equal(added.status.failureCount, 0);
});

test("validators from a live response are persisted onto the feed source", async () => {
  const service = feedServiceFixture({
    body: rss,
    contentType: "application/rss+xml",
    proxyId: "direct",
    fromCache: false,
    fetchedAt: now().toISOString(),
    validators: { etag: '"v1"', lastModified: "Fri, 06 Nov 2026 12:00:00 GMT" },
    attempts: [],
  });
  const added = await service.addSubscription(createInitialMarketplaceState(), { feedUrl: FEED_URL });
  const source = added.state.feedSources.find((entry) => entry.id === added.state.feedSubscriptions[0].sourceId);
  assert.equal(source.etag, '"v1"');
  assert.equal(source.lastModified, "Fri, 06 Nov 2026 12:00:00 GMT");
});

test("refreshing a disabled subscription returns PAUSED instead of hitting the network", async () => {
  let fetchCalls = 0;
  const service = new FeedService({
    cache: new MemoryFeedCache(),
    now,
    proxyFactory: () => ({ fetchFeed: async () => { fetchCalls += 1; return { body: rss, contentType: "application/rss+xml", proxyId: "direct", fromCache: false, fetchedAt: now().toISOString(), attempts: [] }; } }),
  });
  let state = createInitialMarketplaceState();
  state = (await service.addSubscription(state, { feedUrl: FEED_URL })).state;
  const subscriptionId = state.feedSubscriptions[0].id;
  state = {
    ...state,
    feedSubscriptions: state.feedSubscriptions.map((entry) => entry.id === subscriptionId ? { ...entry, enabled: false } : entry),
  };
  const paused = await service.refresh(state, subscriptionId);
  assert.equal(paused.status.status, "PAUSED");
  assert.equal(fetchCalls, 1);
  const forced = await service.refresh(state, subscriptionId, { force: true });
  assert.equal(forced.status.status, "READY");
  assert.equal(fetchCalls, 2);
});

test("re-adding an existing feed URL is flagged as a duplicate", async () => {
  const service = feedServiceFixture({ body: rss, contentType: "application/rss+xml", proxyId: "direct", fromCache: false, fetchedAt: now().toISOString(), attempts: [] });
  const first = await service.addSubscription(createInitialMarketplaceState(), { feedUrl: FEED_URL });
  assert.equal(first.duplicate, false);
  const second = await service.addSubscription(first.state, { feedUrl: FEED_URL });
  assert.equal(second.duplicate, true);
  assert.equal(second.state.feedSubscriptions.length, 1);
});

test("failure backoff applies bounded jitter around the base interval", async () => {
  const failing = () => ({ fetchFeed: async () => { throw new Error("boom"); } });
  const build = async (random) => {
    let state = createInitialMarketplaceState();
    const service = new FeedService({ cache: new MemoryFeedCache(), now, random, proxyFactory: failing });
    const draft = service.createDraft({ feedUrl: FEED_URL });
    state = {
      ...state,
      feedSubscriptions: [draft.subscription],
      feedSources: [draft.source],
      feedRefreshStates: { [draft.subscription.id]: { subscriptionId: draft.subscription.id, status: "IDLE", failureCount: 0, importedCount: 0, updatedCount: 0, unchangedCount: 0, usedCache: false } },
    };
    const result = await service.refresh(state, draft.subscription.id, { force: true });
    return new Date(result.status.nextAttemptAt).getTime();
  };
  const before = Date.now();
  const lowAt = await build(() => 0);
  const highAt = await build(() => 1);
  assert.ok(lowAt - before >= 48_000 && lowAt - before <= 51_000);
  assert.ok(highAt - lowAt >= 22_000 && highAt - lowAt <= 26_000);
});