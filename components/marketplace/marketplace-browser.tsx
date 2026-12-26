"use client";
import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  LayoutGrid,
  GalleryHorizontal,
  List,
  Shuffle,
  ArrowUpRight,
} from "lucide-react";
import {
  ProductCard,
  CompactProductRow,
} from "@/components/product/product-card";
import { Cover } from "@/components/product/cover";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { relatedSourceCounts } from "@/lib/feed/dedupe";
import { discover } from "@/lib/discovery";
import { filterAndSortProducts } from "@/lib/search";
import { formatExactMoney } from "@/lib/format";
import { productHref } from "@/lib/links";

const layouts = [
  ["storefront", "Storefront", "商城", LayoutGrid],
  ["gallery", "Gallery", "画廊", GalleryHorizontal],
  ["compact", "Compact", "目录", List],
] as const;
const order = [
  ["neutral", "Neutral", "默认顺序"],
  ["relevance", "Similar to saved items", "与收藏相似"],
  ["shuffle", "Serendipity", "随机探索"],
  ["newest", "Publication date", "发布时间"],
  ["imported", "Recently imported", "最近导入"],
  ["unexplored", "Unexplored types", "未探索类型"],
  ["price-low", "Lowest price", "价格升序"],
  ["price-high", "Highest price", "价格降序"],
  ["alphabetical", "Name", "名称"],
  ["trending", "Editorial", "编辑排序"],
  ["most-collected", "Simulated saves", "模拟收藏"],
  ["most-backed", "Simulated support", "模拟支持"],
];
const listen = (update: () => void) => {
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
};
const stored = () => {
  try {
    return localStorage.getItem("fitimart.layout");
  } catch {
    return null;
  }
};

export function MarketplaceBrowser({ home = false }: { home?: boolean }) {
  const {
    products,
    allConcepts,
    feedItems,
    economy,
    world,
    libraryProductIds,
    favoriteProductIds,
  } = useMarketplace();
  const { language } = useLanguage();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [limit, show] = useState(120);
  const [turn, spin] = useState(0);
  const preferred = useSyncExternalStore(listen, stored, () => null);
  const view = params.get("view") ?? preferred ?? "storefront";
  const type = params.get("type") ?? "ALL",
    source = params.get("source") ?? "ALL",
    tag = params.get("tag") ?? "",
    status = params.get("status") ?? "ALL";
  const sort = params.get("sort") ?? "neutral";
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value && value !== "ALL") next.set(key, value);
    else next.delete(key);
    if (query) next.set("q", query);
    else next.delete("q");
    if (key === "view") {
      try {
        localStorage.setItem("fitimart.layout", value);
      } catch {}
    } else show(120);
    router.replace(path + "?" + next, { scroll: false });
  };
  const all = useMemo(
    () => (home ? products : [...products, ...allConcepts]),
    [home, products, allConcepts],
  );
  const results = useMemo(() => {
    const ranked = discover(
      all,
      sort,
      [...favoriteProductIds, ...libraryProductIds],
      world.rule.seed + ":" + turn,
    );
    return filterAndSortProducts(
      ranked.filter(
        (p) =>
          source === "ALL" ||
          p.origin.kind === source ||
          (source === "FUTURE" && p.status === "FUTURE"),
      ),
      { query, status, type, tag, sort: "neutral" },
    );
  }, [
    all,
    sort,
    favoriteProductIds,
    libraryProductIds,
    world.rule.seed,
    turn,
    source,
    query,
    status,
    type,
    tag,
  ]);
  const related = useMemo(() => relatedSourceCounts(feedItems), [feedItems]);
  const features = products.filter((p) => p.edition).slice(0, 3);
  const themes = [
    ["", "All items", "全部"],
    ["editions", "Editions", "原创作品"],
    ["models", "Models", "模型"],
    ["code", "Development", "开发"],
    ["data", "Data", "数据"],
    ["automation", "Automation", "自动化"],
  ].filter(([key]) => !key || all.some((p) => p.tags.includes(key)));
  const showcase =
    home &&
    view === "storefront" &&
    !tag &&
    !query &&
    type === "ALL" &&
    source === "ALL" &&
    status === "ALL" &&
    sort === "neutral";
  const display = (
    showcase
      ? [...results.filter((p) => !features.includes(p)), ...features]
      : results
  ).slice(0, limit);
  return (
    <div className="container ax-market">
      <div className="departments">
        {themes.map(([key, en, zh]) => (
          <button
            key={key}
            aria-pressed={tag === key}
            onClick={() => update("tag", key)}
          >
            {c(en, zh)}
          </button>
        ))}
        <Link href="/marketplace/?source=RSS&sort=imported">
          {c("Latest imports", "最新导入")}
        </Link>
        <button
          onClick={() => {
            spin((n) => n + 1);
            update("sort", "shuffle");
          }}
        >
          <Shuffle size={15} />
          {c("Surprise me", "随机发现")}
        </button>
      </div>
      {showcase && (
        <div className="feature-strip">
          {features.map((p, i) => (
            <Link className="feature-print" href={productHref(p)} key={p.id}>
              <Cover product={p} />
              <div>
                <small>
                  {
                    [
                      c("Art selection", "精选艺术"),
                      c("Experiences", "虚构体验"),
                      c("Concepts", "概念精选"),
                    ][i]
                  }
                </small>
                <strong>
                  {language === "zh" ? p.edition?.titleZh : p.name}
                </strong>
                <span>
                  {formatExactMoney(p.priceAtomic, economy, language)}{" "}
                  <ArrowUpRight size={17} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
      <div className="market-line">
        <h1>
          {home
            ? c("Great ideas to collect", "把灵感收入囊中")
            : c("Market", "商品市场")}
        </h1>
        <Link href="/worlds">
          {world.name} · {c("Simulation", "模拟市场")}
        </Link>
        <div className="market-view-toggle">
          {layouts.map(([key, en, zh, Icon]) => (
            <button
              type="button"
              key={key}
              aria-label={c(en, zh)}
              title={c(en, zh)}
              aria-pressed={view === key}
              onClick={() => update("view", key)}
            >
              <Icon size={18} />
            </button>
          ))}
        </div>
      </div>
      <div className="ax-line filters">
        {!home && (
          <input
            className="search-input"
            aria-label={c("Search marketplace", "搜索市场商品")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={c("Filter results", "筛选结果")}
          />
        )}
        <select
          aria-label={c("Type", "商品类型")}
          value={type}
          onChange={(e) => update("type", e.target.value)}
        >
          <option value="ALL">{c("All types", "全部类型")}</option>
          {[...new Set(all.map((p) => p.type))].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          aria-label={c("Source", "来源")}
          value={source}
          onChange={(e) => update("source", e.target.value)}
        >
          <option value="ALL">{c("All sources", "全部来源")}</option>
          <option value="CURATED">{c("Curated", "精选")}</option>
          <option value="RSS">{c("Subscribed feeds", "订阅内容")}</option>
          {!home && (
            <option value="FUTURE">{c("Future concepts", "未来概念")}</option>
          )}
        </select>
        {!home && (
          <select
            aria-label={c("Availability", "状态")}
            value={status}
            onChange={(e) => update("status", e.target.value)}
          >
            <option value="ALL">{c("Any status", "所有状态")}</option>
            <option value="NOW">{c("Available now", "可购买")}</option>
            <option value="FUTURE">{c("Future", "未来")}</option>
          </select>
        )}
        <select
          value={sort}
          onChange={(e) => update("sort", e.target.value)}
          aria-label="Sort results"
        >
          {order.map(([v, en, zh]) => (
            <option key={v} value={v}>
              {c(en, zh)}
            </option>
          ))}
        </select>
        <span>
          {results.length} {c("items", "件商品")}
        </span>
      </div>
      {sort === "relevance" && (
        <p>
          {c(
            "Shared tags and types from at least two favorites or purchases. Otherwise neutral.",
            "按至少两件收藏或已购商品的共同标签和类型排序，样本不足时使用默认顺序。",
          )}
        </p>
      )}
      {!display.length ? (
        <div className="empty-state">
          <h2>{c("No matching items", "未找到商品")}</h2>
          <Link className="button" href="/feeds">
            {c("Manage feeds", "管理订阅")}
          </Link>
        </div>
      ) : view === "compact" ? (
        <ul className="grid-products-compact">
          {display.map((p) => (
            <CompactProductRow
              key={p.id}
              product={p}
              relatedSources={related.get(p.id)}
            />
          ))}
        </ul>
      ) : (
        <div className="grid-products print-grid" data-view={view}>
          {display.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
      {limit < results.length && (
        <button className="button" onClick={() => show(limit + 120)}>
          {c("Show more", "加载更多")}
        </button>
      )}
    </div>
  );
}
