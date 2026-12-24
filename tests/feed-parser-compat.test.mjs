import test from "node:test";
import assert from "node:assert/strict";
import { parseFeed } from "../lib/feed/parser.ts";
import { FeedService } from "../lib/feed/feed-service.ts";
import { MemoryFeedCache } from "../lib/feed/feed-cache.ts";
import { stableHash } from "../lib/feed/url.ts";
import { createInitialMarketplaceState } from "../lib/storage.ts";

const now = () => new Date("2026-11-07T06:00:00.000Z");

const compatRss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>兼容测试</title>
    <link>https://compat.example.org/</link>
    <language>zh-cn</language>
    <item>
      <title>CDATA 与实体</title>
      <link>https://compat.example.org/cdata</link>
      <guid isPermaLink="false">g-cdata</guid>
      <description><![CDATA[Plain & simple CDATA text]]></description>
      <pubDate>Wed, 02 Oct 2026 10:00:00 GMT</pubDate>
    </item>
    <item>
      <title>Encoded content wins</title>
      <link>https://compat.example.org/encoded</link>
      <guid>g-encoded</guid>
      <content:encoded><![CDATA[<p>From content:encoded tagged</p>]]></content:encoded>
      <description>Plain fallback</description>
      <dc:date>2026-10-03T08:00:00Z</dc:date>
      <dc:creator>作者甲</dc:creator>
    </item>
    <item>
      <title>No guid, has link</title>
      <link>https://compat.example.org/noguid</link>
      <description>d</description>
    </item>
    <item>
      <title>No guid no link</title>
      <description>x</description>
      <pubDate>2026-10-04T08:00:00Z</pubDate>
    </item>
    <item>
      <title>Bad date</title>
      <link>https://compat.example.org/baddate</link>
      <guid>g-bad</guid>
      <pubDate>not a date</pubDate>
    </item>
    <item><title></title><link>https://compat.example.org/empty</link></item>
  </channel>
</rss>`;

const compatAtom = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ja">
  <title>Atom 互換</title>
  <link href="https://atom.example.org/" rel="alternate"/>
  <link href="https://atom.example.org/hub" rel="hub"/>
  <entry>
    <title>更新エントリ</title>
    <id>tag:atom.example.org,2026:entry-1</id>
    <link href="https://atom.example.org/e1" rel="alternate"/>
    <published>2026-10-01T00:00:00Z</published>
    <updated>2026-10-05T00:00:00Z</updated>
    <summary>要約</summary>
  </entry>
  <entry>
    <title>No id</title>
    <link href="https://atom.example.org/e2"/>
  </entry>
</feed>`;

const compatJson = JSON.stringify({
  version: "https://jsonfeed.org/version/1.1",
  title: "JSON 互換",
  language: "en",
  home_page_url: "https://json.example.org/",
  items: [
    { title: "A", url: "https://json.example.org/a", date_modified: "2026-10-06T00:00:00Z", content_text: "hi", authors: [{ name: "作者乙" }] },
    { id: "j-b", title: "Research B", url: "https://json.example.org/b", tags: ["research"] },
  ],
});

test("RSS compatibility: CDATA, entities, content:encoded precedence, and language", () => {
  const parsed = parseFeed(compatRss, { contentType: "application/rss+xml" });
  assert.equal(parsed.format, "RSS");
  assert.equal(parsed.title, "兼容测试");
  assert.equal(parsed.language, "zh-cn");
  assert.equal(parsed.homePageUrl, "https://compat.example.org/");
  assert.equal(parsed.items.length, 5);
  const [cdata, encoded, noGuid, noGuidNoLink, badDate] = parsed.items;
  assert.equal(cdata.itemIdentifier, "g-cdata");
  assert.equal(cdata.description, "Plain & simple CDATA text");
  assert.equal(cdata.publishedAt, "2026-10-02T10:00:00.000Z");
  assert.equal(encoded.itemIdentifier, "g-encoded");
  assert.match(encoded.description, /From content:encoded tagged/);
  assert.doesNotMatch(encoded.description, /Plain fallback/);
  assert.equal(encoded.publishedAt, "2026-10-03T08:00:00.000Z");
  assert.equal(encoded.author, "作者甲");
  assert.equal(noGuid.itemIdentifier, "https://compat.example.org/noguid");
  assert.equal(noGuid.publishedAt, undefined);
  assert.equal(noGuidNoLink.itemIdentifier, stableHash(`No guid no link:2026-10-04T08:00:00.000Z`));
  assert.equal(badDate.itemIdentifier, "g-bad");
  assert.equal(badDate.publishedAt, undefined);
});

test("Atom compatibility: alternate link selection, xml:lang, published precedence, id fallback", () => {
  const parsed = parseFeed(compatAtom, { contentType: "application/atom+xml" });
  assert.equal(parsed.format, "ATOM");
  assert.equal(parsed.title, "Atom 互換");
  assert.equal(parsed.homePageUrl, "https://atom.example.org/");
  assert.equal(parsed.language, "ja");
  const [updated, noId] = parsed.items;
  assert.equal(updated.itemIdentifier, "tag:atom.example.org,2026:entry-1");
  assert.equal(updated.originalUrl, "https://atom.example.org/e1");
  assert.equal(updated.publishedAt, "2026-10-01T00:00:00.000Z");
  assert.equal(updated.sourceLanguage, "ja");
  assert.equal(noId.itemIdentifier, "https://atom.example.org/e2");
});

test("JSON Feed compatibility: missing id falls back to URL, date_modified, authors, tags", () => {
  const parsed = parseFeed(compatJson, { contentType: "application/feed+json" });
  assert.equal(parsed.format, "JSON_FEED");
  assert.equal(parsed.title, "JSON 互換");
  assert.equal(parsed.language, "en");
  assert.equal(parsed.items.length, 2);
  const [a, b] = parsed.items;
  assert.equal(a.itemIdentifier, "https://json.example.org/a");
  assert.equal(a.publishedAt, "2026-10-06T00:00:00.000Z");
  assert.equal(a.author, "作者乙");
  assert.equal(b.itemIdentifier, "j-b");
  assert.equal(b.contentType, "RESEARCH");
});

test("an updated entry under the same identifier is imported once and marked UPDATED", async () => {
  const bodies = [];
  const service = new FeedService({
    cache: new MemoryFeedCache(),
    now,
    proxyFactory: () => ({
      fetchFeed: async () => ({ body: bodies.shift(), contentType: "application/rss+xml", proxyId: "direct", fromCache: false, fetchedAt: now().toISOString(), attempts: [] }),
    }),
  });
  const build = (title) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Updates</title><link>https://upd.example.org/</link><item><title>${title}</title><link>https://upd.example.org/one</link><guid>g-update</guid><pubDate>Wed, 02 Oct 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  bodies.push(build("Original title"));
  let state = (await service.addSubscription(createInitialMarketplaceState(), { feedUrl: "https://upd.example.org/feed.xml" })).state;
  assert.equal(state.feedItems.length, 1);
  assert.equal(state.feedItems[0].title, "Original title");
  bodies.push(build("Revised title"));
  const second = await service.refresh(state, state.feedSubscriptions[0].id, { force: true });
  assert.equal(second.status.importedCount, 0);
  assert.equal(second.status.updatedCount, 1);
  assert.equal(second.state.feedItems.length, 1);
  assert.equal(second.state.feedItems[0].title, "Revised title");
  assert.equal(second.state.feedItems[0].productId, state.feedItems[0].productId);
});