import test from "node:test";
import assert from "node:assert/strict";
import {
  MemoryTranslationCache,
  MyMemoryTranslationProvider,
  TranslationService,
  TRANSLATION_MAX_CHARS,
} from "../lib/translation/translation-service.ts";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const fakeProvider = (options = {}) => {
  let calls = 0;
  let active = 0;
  let maxActive = 0;
  const provider = {
    id: "mymemory",
    label: "Fake",
    documentationUrl: "https://example.org",
    limits: "test",
    async translate(request) {
      calls += 1;
      active += 1;
      maxActive = Math.max(maxActive, active);
      await sleep(options.delayMs ?? 5);
      active -= 1;
      if (options.throwFirst && calls === 1) throw new Error("provider exploded");
      return { text: `T(${request.text})`, translated: true, provider: "mymemory", cached: false };
    },
  };
  return { provider, stats: () => ({ calls, maxActive }) };
};

test("identical in-flight requests are coalesced into one provider call", async () => {
  const { provider, stats } = fakeProvider({ delayMs: 20 });
  const service = new TranslationService(provider, new MemoryTranslationCache(), { maxConcurrent: 4 });
  const results = await Promise.all([
    service.translate("hello world", "en", "zh"),
    service.translate("hello world", "en", "zh-CN"),
    service.translate("hello world", "en", "zh"),
  ]);
  assert.equal(stats().calls, 1);
  for (const result of results) {
    assert.equal(result.text, "T(hello world)");
    assert.equal(result.translated, true);
  }
  const cached = await service.translate("hello world", "en", "zh");
  assert.equal(cached.cached, true);
  assert.equal(stats().calls, 1, "cache hit after completion avoids the provider");
});

test("distinct requests respect the concurrency limit", async () => {
  const { provider, stats } = fakeProvider({ delayMs: 15 });
  const service = new TranslationService(provider, new MemoryTranslationCache(), { maxConcurrent: 2 });
  const texts = ["a", "b", "c", "d", "e"].map((letter) => `text-${letter}`);
  const results = await Promise.all(texts.map((text) => service.translate(text, "en", "zh")));
  assert.equal(results.length, 5);
  assert.ok(results.every((result) => result.translated));
  assert.ok(stats().maxActive <= 2, `max concurrent requests was ${stats().maxActive}`);
  assert.equal(stats().calls, 5);
  const later = await Promise.all(texts.map(text => service.translate(text + "-later", "en", "zh")));
  assert.ok(later.every(result => result.translated));
  assert.equal(stats().calls, 10);
  assert.ok(stats().maxActive <= 2);
});

test("service degrades honestly without a provider, on same-language, and on provider failure", async () => {
  const none = new TranslationService(null, new MemoryTranslationCache());
  const result = await none.translate("keep me", "en", "zh");
  assert.equal(result.text, "keep me");
  assert.equal(result.translated, false);
  assert.equal(result.provider, "none");

  const { provider, stats } = fakeProvider();
  const service = new TranslationService(provider, new MemoryTranslationCache());
  const same = await service.translate("keep me", "en", "en");
  assert.equal(same.translated, false);
  assert.equal(stats().calls, 0);

  const broken = new TranslationService(fakeProvider({ throwFirst: true }).provider, new MemoryTranslationCache());
  const failed = await broken.translate("original", "en", "zh");
  assert.equal(failed.translated, false);
  assert.equal(failed.text, "original", "failure keeps the original text");
  assert.match(failed.error, /provider exploded/);
});

test("MyMemory provider rejects over-length text without calling the network", async () => {
  let fetchCalls = 0;
  const provider = new MyMemoryTranslationProvider({
    fetchImpl: async () => {
      fetchCalls += 1;
      throw new Error("must not be called");
    },
  });
  const text = "a".repeat(TRANSLATION_MAX_CHARS + 1);
  const result = await provider.translate({ text, sourceLanguage: "en", targetLanguage: "zh" });
  assert.equal(result.translated, false);
  assert.equal(result.text, text);
  assert.match(result.error, /limit/);
  assert.equal(fetchCalls, 0);
});

test("MyMemory provider chunks long text at word boundaries and reports HTTP failures", async () => {
  const requested = [];
  const okFetch = async (url) => {
    const target = new URL(url);
    requested.push(target.searchParams.get("q"));
    return {
      ok: true,
      json: async () => ({ responseStatus: 200, responseData: { translatedText: "译" } }),
    };
  };
  const provider = new MyMemoryTranslationProvider({ fetchImpl: okFetch });
  const longText = Array.from({ length: 90 }, (_, index) => `word${index}`).join(" ");
  const result = await provider.translate({ text: longText, sourceLanguage: "en", targetLanguage: "zh" });
  assert.equal(result.translated, true);
  assert.ok(requested.length >= 2, "long text is split into chunks");
  assert.ok(requested.every((chunk) => chunk.length <= 450));
  assert.equal(result.text.split(" ").length, requested.length);

  const failing = new MyMemoryTranslationProvider({
    fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  });
  const failure = await failing.translate({ text: "hello", sourceLanguage: "en", targetLanguage: "zh" });
  assert.equal(failure.translated, false);
  assert.equal(failure.text, "hello");
  assert.match(failure.error, /HTTP 500/);
});

test("ten chunks cannot silently omit the end of a long translation", async () => {
  const text = Array(15).fill("a".repeat(280)).join(" ");
  const sent = [];
  const provider = new MyMemoryTranslationProvider({fetchImpl:async url=>{
    sent.push(url.searchParams.get("q"));
    return Response.json({responseData:{translatedText:"ok"}});
  }});
  const result = await provider.translate({text,sourceLanguage:"en",targetLanguage:"zh"});
  assert.equal(result.translated,true);
  assert.equal(sent.join("").replaceAll(" ",""),text.replaceAll(" ",""));
});
