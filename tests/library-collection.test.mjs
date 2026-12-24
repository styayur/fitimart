import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLibraryEntries,
  entryPublishedAt,
  entrySourceValue,
  filterLibraryEntries,
  librarySourceValues,
  sortLibraryEntries,
} from "../lib/library/collection.ts";
import {
  READ_STATUS_STORAGE_KEY,
  loadReadStatus,
  saveReadStatus,
} from "../lib/library/read-status.ts";

const product = (id, overrides = {}) => ({
  id,
  slug: id,
  name: `Product ${id}`,
  type: "API",
  status: "NOW",
  provider: `Provider ${id}`,
  tagline: `Tagline ${id}`,
  description: `Description of ${id}`,
  icon: "sparkles",
  tags: ["code"],
  capabilities: [],
  priceAtomic: "1000000",
  availability: "AVAILABLE",
  verified: true,
  popularity: 1,
  watchers: 0,
  supporters: 0,
  relatedProductIds: [],
  relatedConceptIds: [],
  createdAt: "2026-10-01T00:00:00.000Z",
  origin: { kind: "CURATED", label: "Curated" },
  ...overrides,
});

const rssProduct = (id, feedUrl = "https://news.example.org/feed.xml", publishedAt = "2026-11-01T00:00:00.000Z") =>
  product(id, {
    type: "ARTICLE",
    origin: {
      kind: "RSS",
      feedUrl,
      feedTitle: "Example News",
      itemId: `${id}-item`,
      originalUrl: `https://news.example.org/${id}`,
      publishedAt,
      fetchedAt: "2026-11-02T00:00:00.000Z",
      contentType: "ARTICLE",
    },
  });

const purchase = (productId, createdAt, quantity = 1, amountAtomic = "1000000") => ({
  id: `tx-${productId}-${createdAt}`,
  userId: "user-1",
  productId,
  quantity,
  amountAtomic,
  createdAt,
  status: "COMPLETED",
  kind: "PURCHASE",
});

test("buildLibraryEntries marks ownership, favorites, read state, and earliest purchase receipt", () => {
  const entries = buildLibraryEntries({
    products: [product("a"), rssProduct("b", "https://news.example.org/feed.xml", "2026-11-05T00:00:00.000Z"), product("c")],
    transactions: [
      purchase("a", "2026-11-03T00:00:00.000Z", 2),
      purchase("a", "2026-11-01T00:00:00.000Z", 1),
      { ...purchase("b", "2026-11-06T00:00:00.000Z"), status: "PENDING" },
    ],
    libraryProductIds: ["a"],
    favoriteProductIds: ["b"],
    readStatus: { a: true },
  });
  const byId = new Map(entries.map((entry) => [entry.product.id, entry]));
  assert.equal(byId.get("a").owned, true);
  assert.equal(byId.get("a").read, true);
  assert.equal(byId.get("a").collectedAt, "2026-11-01T00:00:00.000Z");
  assert.equal(byId.get("a").receipt.quantity, 1);
  assert.equal(byId.get("b").favorite, true);
  assert.equal(byId.get("b").owned, false, "pending purchase does not grant ownership");
  assert.equal(byId.get("b").collectedAt, undefined);
  assert.equal(byId.get("b").publishedAt, "2026-11-05T00:00:00.000Z");
  assert.equal(byId.get("b").sourceValue, "feed:https://news.example.org/feed.xml");
  assert.equal(byId.get("c").sourceValue, "CURATED");
  assert.equal(byId.get("c").read, false);
});

test("entryPublishedAt falls back to fetchedAt for RSS items without publishedAt", () => {
  const item = rssProduct("d");
  item.origin.publishedAt = undefined;
  assert.equal(entryPublishedAt(item), "2026-11-02T00:00:00.000Z");
  assert.equal(entrySourceValue(product("e", { origin: { kind: "USER", creatorId: "u1" } })), "USER");
});

test("filterLibraryEntries searches title, summary, and provider text", () => {
  const entries = buildLibraryEntries({
    products: [
      product("a", { name: "Memory Vault", tagline: "Persistent recall", provider: "Acme" }),
      product("b", { name: "Code Runner", description: "Runs snippets in a sandbox" }),
    ],
    transactions: [],
    libraryProductIds: [],
    favoriteProductIds: [],
    readStatus: {},
  });
  assert.equal(filterLibraryEntries(entries, { query: "sandbox" }).length, 1);
  assert.equal(filterLibraryEntries(entries, { query: "acme" })[0].product.id, "a");
  assert.equal(filterLibraryEntries(entries, { query: "recall" })[0].product.id, "a");
  assert.equal(filterLibraryEntries(entries, { query: "   " }).length, 2);
});

test("filterLibraryEntries applies source, type, favorite, read, and ownership filters", () => {
  const entries = buildLibraryEntries({
    products: [rssProduct("a", "https://one.example.org/feed.xml"), rssProduct("b", "https://two.example.org/feed.xml"), product("c")],
    transactions: [purchase("a", "2026-11-03T00:00:00.000Z")],
    libraryProductIds: ["a"],
    favoriteProductIds: ["c"],
    readStatus: { a: true },
  });
  const ids = (filters) => filterLibraryEntries(entries, filters).map((entry) => entry.product.id);
  assert.deepEqual(ids({ source: "feed:https://one.example.org/feed.xml" }), ["a"]);
  assert.deepEqual(ids({ source: "CURATED" }), ["c"]);
  assert.deepEqual(ids({ type: "ARTICLE" }).sort(), ["a", "b"]);
  assert.deepEqual(ids({ favoriteOnly: true }), ["c"]);
  assert.deepEqual(ids({ read: "READ" }), ["a"]);
  assert.deepEqual(ids({ read: "UNREAD" }).sort(), ["b", "c"]);
  assert.deepEqual(ids({ ownership: "OWNED" }), ["a"]);
  assert.deepEqual(ids({ ownership: "UNOWNED" }).sort(), ["b", "c"]);
});

test("filterLibraryEntries window keeps dated items inside the cutoff and undated items", () => {
  const entries = buildLibraryEntries({
    products: [
      rssProduct("recent", "https://news.example.org/feed.xml", "2026-11-20T00:00:00.000Z"),
      rssProduct("old", "https://news.example.org/feed.xml", "2026-10-01T00:00:00.000Z"),
      product("curated", { createdAt: "2026-11-21T00:00:00.000Z" }),
    ],
    transactions: [],
    libraryProductIds: [],
    favoriteProductIds: [],
    readStatus: {},
  });
  const now = new Date("2026-11-22T00:00:00.000Z");
  const ids = filterLibraryEntries(entries, { withinDays: 7 }, now).map((entry) => entry.product.id);
  assert.deepEqual(ids.sort(), ["curated", "recent"]);
  const undated = buildLibraryEntries({
    products: [product("x", { origin: { kind: "CURATED", label: "Curated" }, createdAt: "" })],
    transactions: [],
    libraryProductIds: [],
    favoriteProductIds: [],
    readStatus: {},
  });
  assert.equal(filterLibraryEntries(undated, { withinDays: 7 }, now).length, 1);
});

test("sortLibraryEntries orders by collection date, publish date, name, and price", () => {
  const entries = buildLibraryEntries({
    products: [
      product("cheap", { priceAtomic: "500000" }),
      product("rich", { priceAtomic: "9000000" }),
      rssProduct("newest", "https://news.example.org/feed.xml", "2026-11-10T00:00:00.000Z"),
      rssProduct("older", "https://news.example.org/feed.xml", "2026-10-10T00:00:00.000Z"),
    ],
    transactions: [
      purchase("rich", "2026-11-01T00:00:00.000Z"),
      purchase("cheap", "2026-11-05T00:00:00.000Z"),
    ],
    libraryProductIds: ["rich", "cheap"],
    favoriteProductIds: [],
    readStatus: {},
  });
  assert.deepEqual(sortLibraryEntries(entries, "collected-newest").map((entry) => entry.product.id), ["cheap", "rich", "newest", "older"]);
  assert.deepEqual(sortLibraryEntries(entries, "collected-oldest").map((entry) => entry.product.id), ["rich", "cheap", "newest", "older"]);
  assert.deepEqual(sortLibraryEntries(entries, "published-newest").map((entry) => entry.product.id), ["newest", "older", "cheap", "rich"]);
  assert.deepEqual(sortLibraryEntries(entries, "name").map((entry) => entry.product.id), ["cheap", "newest", "older", "rich"]);
  assert.deepEqual(sortLibraryEntries(entries, "price-low").map((entry) => entry.product.id), ["cheap", "newest", "older", "rich"]);
  assert.deepEqual(sortLibraryEntries(entries, "price-high").map((entry) => entry.product.id), ["rich", "newest", "older", "cheap"]);
  assert.equal(sortLibraryEntries(entries).map((entry) => entry.product.id)[0], "cheap", "default sort is collected-newest");
});

test("librarySourceValues lists curated and user sources before feed URLs", () => {
  const entries = buildLibraryEntries({
    products: [
      rssProduct("b", "https://two.example.org/feed.xml"),
      product("a"),
      rssProduct("c", "https://one.example.org/feed.xml"),
      product("d", { origin: { kind: "USER", creatorId: "u1" } }),
    ],
    transactions: [],
    libraryProductIds: [],
    favoriteProductIds: [],
    readStatus: {},
  });
  assert.deepEqual(librarySourceValues(entries), [
    "CURATED",
    "USER",
    "feed:https://one.example.org/feed.xml",
    "feed:https://two.example.org/feed.xml",
  ]);
});

test("read-status sidecar round-trips through injected storage and degrades safely", () => {
  const store = new Map();
  const fakeStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  assert.deepEqual(loadReadStatus(fakeStorage), {});
  saveReadStatus({ "p1": true, "p2": false }, fakeStorage);
  assert.deepEqual(loadReadStatus(fakeStorage), { p1: true });
  assert.ok(store.has(READ_STATUS_STORAGE_KEY));
  store.set(READ_STATUS_STORAGE_KEY, "{not json");
  assert.deepEqual(loadReadStatus(fakeStorage), {});
  store.set(READ_STATUS_STORAGE_KEY, "[1,2]");
  assert.deepEqual(loadReadStatus(fakeStorage), {});
  assert.deepEqual(loadReadStatus(undefined), {});
  const broken = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
  assert.doesNotThrow(() => saveReadStatus({ p1: true }, broken));
});