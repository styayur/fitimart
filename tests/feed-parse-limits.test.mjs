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

test("Atom reports raw totals, malformed limits cannot bypass the cap and UTF-8 bytes count", () => {
  const entries = Array.from({length:600}, (_,i) => '<entry><id>'+i+'</id><title>News '+i+'</title></entry>').join("");
  const atom = '<feed><title>Daily</title><link rel="next" href="/older"/>'+entries+'</feed>';
  for (const [count,maxItems] of [[200,undefined],[500,600]]) {
    const parsed = parseFeed(atom, {maxItems});
    assert.equal(parsed.items.length,count);
    assert.equal(parsed.totalParsed,600);
    assert.equal(parsed.sourceHasMore,true);
    assert.equal(parsed.truncated,true);
  }
  for (const maxItems of [NaN,-1,0,0.5,Infinity]) assert.throws(() => parseFeed(atom,{maxItems}));
  assert.throws(() => parseFeed("文".repeat(2100000)), error => error.code === "OVERSIZED");
  assert.throws(() => parseFeed(bigJson(0)), error => error.code === "INVALID_FEED");
});

test("unordered updates, duplicates and missing dates do not displace new items or erase purchases", async () => {
  let data = JSON.parse(bigJson(200));
  const service = new FeedService({now,proxyFactory:()=>({fetchFeed:async()=>({
    body:JSON.stringify(data),proxyId:"direct",fromCache:false,fetchedAt:now().toISOString()
  })})});
  const first = await service.addSubscription(createInitialMarketplaceState(), {feedUrl:"https://example.org/feed"});
  const id = first.subscriptionId;
  const bought = first.state.feedItems[199];
  const state = {...first.state, libraryProductIds:[bought.productId], orders:[{id:"kept",items:[{name:bought.title}]}]};
  data.items.push({title:"No date",id:"nodate"},{title:"Newest",id:"new",date_published:"2026-12-01"});
  data.items.unshift({title:"Old duplicate",id:"new",date_published:"2026-01-01"});
  const next = await service.refresh(state,id,{force:true});
  assert.equal(next.status.importedCount,2);
  assert.equal(next.status.truncated,true);
  assert.equal(next.status.sourceHasMore,false);
  assert.equal(next.state.feedItems[0].title,"Newest");
  assert.equal(new Set(next.state.feedItems.map(row=>row.productId)).size,202);
  assert.equal(next.state.feedItems.length,202);
  data.next_url = "https://example.org/older";
  data.items = [{title:"Updated",id:"new"}, {title:"Updated",id:"new"}];
  const last = await service.refresh(next.state,id,{force:true});
  assert.equal(last.status.updatedCount,1);
  assert.equal(last.status.truncated,false);
  assert.equal(last.status.sourceHasMore,true);
  assert.equal(last.state.feedItems.length,202);
  assert.ok(last.state.feedItems.some(item=>item.productId === bought.productId));
  assert.deepEqual(last.state.orders,state.orders);
  assert.deepEqual(last.state.libraryProductIds,state.libraryProductIds);
});
