"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Archive,
  ArrowUpRight,
  ExternalLink,
  LayoutGrid,
  Library,
  List,
  ReceiptText,
  Search,
} from "lucide-react";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { Cover } from "./cover";
import { ProductIcon } from "@/components/product/product-icon";
import { FavoriteButton } from "@/components/product/favorite-button";
import { productHref } from "@/lib/links";
import { formatDateTime, formatMoney } from "@/lib/format";
import { addAtomic } from "@/lib/money";
import {
  buildLibraryEntries,
  filterLibraryEntries,
  librarySourceValues,
  type LibraryEntry,
  type LibrarySort,
  type OwnershipFilter,
  type ReadFilter,
} from "@/lib/library/collection";
import { loadReadStatus, saveReadStatus, type ReadStatusMap } from "@/lib/library/read-status";

type Tab = "collection" | "archive";
type View = "grid" | "list";

const DAY_WINDOWS = [
  { value: "", days: null },
  { value: "1", days: 1 },
  { value: "7", days: 7 },
  { value: "30", days: 30 },
];

export function LibraryGrid() {
  const {
    world, shelves, editShelf,
    libraryProductIds,
    favoriteProductIds,
    products,
    transactions,
    hydrated,
    economy,
  } = useMarketplace();
  const { language } = useLanguage();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);

  const [tab, setTab] = useState<Tab>("collection");
  const [view, setView] = useState<View>("grid");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [read, setRead] = useState<ReadFilter>("ALL");
  const [ownership, setOwnership] = useState<OwnershipFilter>("ALL");
  const [publishWindow, setPublishWindow] = useState("");
  const [sort, setSort] = useState<LibrarySort>("collected-newest");
  const [readStatus, setReadStatus] = useState<ReadStatusMap>(() => loadReadStatus(undefined,world.id));

  const toggleRead = (productId: string, next: boolean) => {
    setReadStatus((previous) => {
      const updated = { ...previous, [productId]: next };
      saveReadStatus(updated,undefined,world.id);
      return updated;
    });
  };

  const allEntries = useMemo(
    () =>
      buildLibraryEntries({
        products,
        transactions,
        libraryProductIds,
        favoriteProductIds,
        readStatus,
      }),
    [products, transactions, libraryProductIds, favoriteProductIds, readStatus],
  );
  const collectionEntries = useMemo(
    () => allEntries.filter((entry) => entry.owned),
    [allEntries],
  );
  const archiveEntries = useMemo(
    () => allEntries.filter((entry) => entry.product.origin.kind === "RSS"),
    [allEntries],
  );
  const [shelf,setShelf] = useState("");
  const selected = shelves.find(s=>s.name===shelf);
  const baseEntries = tab === "archive" ? archiveEntries : selected ? collectionEntries.filter(e=>selected.ids.includes(e.product.id)) : collectionEntries;

  const sourceValues = useMemo(() => librarySourceValues(baseEntries), [baseEntries]);
  const typeValues = useMemo(
    () => [...new Set(baseEntries.map((entry) => entry.product.type))].sort(),
    [baseEntries],
  );
  const feedTitles = useMemo(() => {
    const titles = new Map<string, string>();
    for (const entry of baseEntries) {
      const origin = entry.product.origin;
      if (origin.kind === "RSS") titles.set(origin.feedUrl, origin.feedTitle || origin.feedUrl);
    }
    return titles;
  }, [baseEntries]);

  const filtersActive =
    query.trim() !== "" ||
    source !== "ALL" ||
    type !== "ALL" ||
    favoriteOnly ||
    read !== "ALL" ||
    (tab === "archive" && ownership !== "ALL") ||
    publishWindow !== "";

  const resetFilters = () => {
    setShelf("");
    setQuery("");
    setSource("ALL");
    setType("ALL");
    setFavoriteOnly(false);
    setRead("ALL");
    setOwnership("ALL");
    setPublishWindow("");
  };

  const entries = useMemo(
    () =>
      filterLibraryEntries(baseEntries, {
        query,
        source,
        type,
        favoriteOnly,
        read,
        ownership: tab === "collection" ? "ALL" : ownership,
        withinDays: DAY_WINDOWS.find((option) => option.value === publishWindow)?.days ?? null,
        sort,
      }),
    [baseEntries, query, source, type, favoriteOnly, read, ownership, tab, publishWindow, sort],
  );

  const purchaseTotals = useMemo(() => {
    const totals = new Map<string, string>();
    for (const transaction of transactions) {
      if (transaction.kind !== "PURCHASE" || transaction.status !== "COMPLETED") continue;
      totals.set(
        transaction.productId,
        addAtomic(totals.get(transaction.productId) ?? "0", transaction.amountAtomic),
      );
    }
    return totals;
  }, [transactions]);

  const passCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const transaction of transactions) {
      counts.set(
        transaction.productId,
        (counts.get(transaction.productId) ?? 0) + transaction.quantity,
      );
    }
    return counts;
  }, [transactions]);

  const sourceLabel = (value: string) => {
    if (value === "CURATED") return c("Curated", "精选");
    if (value === "USER") return c("User created", "用户创建");
    return feedTitles.get(value.slice(5)) ?? value;
  };

  const sortOptions: Array<{ value: LibrarySort; label: string }> = [
    { value: "collected-newest", label: c("Newly collected", "最近收藏") },
    { value: "collected-oldest", label: c("Earliest collected", "最早收藏") },
    { value: "published-newest", label: c("Newest published", "最新发布") },
    { value: "name", label: c("Name A–Z", "名称排序") },
    { value: "price-low", label: c("Price: low to high", "价格从低到高") },
    { value: "price-high", label: c("Price: high to low", "价格从高到低") },
  ];

  const renderRow = (entry: LibraryEntry) => {
    const product = entry.product;
    const originalUrl = product.origin.kind === "RSS" ? product.origin.originalUrl : undefined;
    const dateValue = entry.collectedAt ?? entry.publishedAt;
    return (
      <li className="library-row" key={product.id}>
        <ProductIcon name={product.icon} size={20} />
        <div className="library-row-main">
          <Link href={productHref(product)}>
            <strong>{product.name}</strong> <ArrowUpRight size={12} />
          </Link>
          <small>
            {product.provider} · {product.type}
            {dateValue
              ? ` · ${formatDateTime(dateValue, language === "zh" ? "zh" : "en")}`
              : ""}
          </small>
        </div>
        {entry.owned ? (
          <span className="badge badge-live">{c("Owned", "已收藏")}</span>
        ) : (
          <span className="badge badge-warning">{c("Not collected", "未收藏")}</span>
        )}
        {entry.read ? <span className="badge">{c("Read", "已读")}</span> : null}
        <FavoriteButton productId={product.id} label={false} />
        {product.origin.kind === "RSS" ? (
          <button
            className="button button-sm"
            type="button"
            aria-pressed={entry.read}
            onClick={() => toggleRead(product.id, !entry.read)}
          >
            {entry.read ? c("Mark unread", "标为未读") : c("Mark read", "标为已读")}
          </button>
        ) : null}
        {originalUrl ? (
          <a className="library-row-link" href={originalUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={12} /> {c("Original", "原文")}
          </a>
        ) : null}
        {entry.owned && entry.receipt ? (
          <Link className="library-row-link" href="/dashboard">
            <ReceiptText size={12} /> {c("Receipt", "收据")}
          </Link>
        ) : null}
        <span className="library-row-price">
          {formatMoney(product.priceAtomic, economy, language)}
        </span>
      </li>
    );
  };

  return (
    <>
      <div className="commerce-heading">
        <span className="section-overline">
          {c("Collected, with curiosity", "把好奇心，变成收藏")}
        </span>
        <h1>{c("Your collection", "我的收藏库")}</h1>
        <p>
          {c(
            "A shelf of possibilities. Demo passes do not activate real provider services.",
            "每一份收藏，都是一种可能。体验通行证不会开通真实服务。",
          )}
        </p>
      </div>
      {!hydrated ? (
        <div className="skeleton" style={{ height: 300 }} />
      ) : (
        <>
          {tab==="collection"&&<div className="ax-line">
            <label>{c("Collection","集合")}<select value={shelf} onChange={e=>setShelf(e.target.value)}>
              <option value="">{c("All purchases","全部已购")}</option>
              {shelves.map(s=><option key={s.name}>{s.name}</option>)}
            </select></label>
            <button className="button" onClick={()=>{const name=prompt(c("Collection name (up to 60 characters)","集合名称（最多 60 字）"))?.trim();if(name&&name.length<=60)editShelf(name)}}>{c("New collection","新建集合")}</button>
            {selected&&<button className="button" onClick={()=>{if(confirm(c("Delete group and keep purchases?","删除分组并保留已购商品？"))){editShelf(shelf,undefined,true);setShelf("")}}}>{c("Delete group","删除分组")}</button>}
          </div>}
          <div className="library-toolbar">
            <div className="library-tabs">
              <button
                className="library-tab"
                type="button"
                aria-pressed={tab === "collection"}
                onClick={() => setTab("collection")}
              >
                <Library size={14} /> {c("Collection", "收藏库")}
                <span>{collectionEntries.length}</span>
              </button>
              <button
                className="library-tab"
                type="button"
                aria-pressed={tab === "archive"}
                onClick={() => setTab("archive")}
              >
                <Archive size={14} /> {c("Archive", "历史归档")}
                <span>{archiveEntries.length}</span>
              </button>
            </div>
            <form
              className="library-search"
              role="search"
              onSubmit={(event) => event.preventDefault()}
            >
              <Search size={16} />
              <input
                className="library-search-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={c(
                  "Search titles, summaries, and sources...",
                  "搜索标题、摘要或来源…",
                )}
                aria-label={c("Search collection", "搜索收藏库")}
              />
            </form>
            <div className="library-controls">
              <select
                className="select-input"
                value={source}
                onChange={(event) => setSource(event.target.value)}
                aria-label={c("Filter by source", "按来源筛选")}
              >
                <option value="ALL">{c("All sources", "全部来源")}</option>
                {sourceValues.map((value) => (
                  <option value={value} key={value}>
                    {sourceLabel(value)}
                  </option>
                ))}
              </select>
              <select
                className="select-input"
                value={type}
                onChange={(event) => setType(event.target.value)}
                aria-label={c("Filter by type", "按分类筛选")}
              >
                <option value="ALL">{c("All types", "全部分类")}</option>
                {typeValues.map((value) => (
                  <option value={value} key={value}>
                    {value}
                  </option>
                ))}
              </select>
              <select
                className="select-input"
                value={read}
                onChange={(event) => setRead(event.target.value as ReadFilter)}
                aria-label={c("Filter by read status", "按阅读状态筛选")}
              >
                <option value="ALL">{c("Any read state", "全部阅读状态")}</option>
                <option value="READ">{c("Read", "已读")}</option>
                <option value="UNREAD">{c("Unread", "未读")}</option>
              </select>
              <select
                className="select-input"
                value={publishWindow}
                onChange={(event) => setPublishWindow(event.target.value)}
                aria-label={c("Filter by publish date", "按发布时间筛选")}
              >
                <option value="">{c("Any time", "全部时间")}</option>
                <option value="1">{c("Last 24 hours", "最近 24 小时")}</option>
                <option value="7">{c("Last 7 days", "最近 7 天")}</option>
                <option value="30">{c("Last 30 days", "最近 30 天")}</option>
              </select>
              {tab === "archive" ? (
                <select
                  className="select-input"
                  value={ownership}
                  onChange={(event) => setOwnership(event.target.value as OwnershipFilter)}
                  aria-label={c("Filter by ownership", "按已购状态筛选")}
                >
                  <option value="ALL">{c("Collected and open", "已购与未购")}</option>
                  <option value="OWNED">{c("Collected", "已购")}</option>
                  <option value="UNOWNED">{c("Not collected", "未购")}</option>
                </select>
              ) : null}
              <select
                className="select-input"
                value={sort}
                onChange={(event) => setSort(event.target.value as LibrarySort)}
                aria-label={c("Sort library", "排序收藏库")}
              >
                {sortOptions.map((option) => (
                  <option value={option.value} key={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <button
                className="button button-sm"
                type="button"
                aria-pressed={favoriteOnly}
                onClick={() => setFavoriteOnly((value) => !value)}
              >
                {c("Favorites only", "仅收藏")}
              </button>
              {tab === "collection" ? (
                <div className="library-view-toggle">
                  <button
                    className="icon-button"
                    type="button"
                    aria-pressed={view === "grid"}
                    aria-label={c("Grid view", "网格视图")}
                    onClick={() => setView("grid")}
                  >
                    <LayoutGrid size={15} />
                  </button>
                  <button
                    className="icon-button"
                    type="button"
                    aria-pressed={view === "list"}
                    aria-label={c("Compact list view", "紧凑列表视图")}
                    onClick={() => setView("list")}
                  >
                    <List size={15} />
                  </button>
                </div>
              ) : null}
              {filtersActive ? (
                <button className="button button-sm" type="button" onClick={resetFilters}>
                  {c("Reset", "重置")}
                </button>
              ) : null}
            </div>
          </div>
          <p className="library-result-count">
            {entries.length}{" "}
            {tab === "collection"
              ? c("collected passes", "项收藏")
              : c("archived items", "条归档内容")}
            {filtersActive ? c(" matching", "匹配") : ""}
          </p>
          {!baseEntries.length ? (
            tab === "collection" ? (
              <div className="empty-state">
                <div>
                  <Library size={32} />
                  <h2>{c("Make room for your next idea.", "给下一个好点子，留个位置。")}</h2>
                  <p>
                    {c(
                      "Your purchases will appear here.",
                      "购买后的商品会出现在这里。",
                    )}
                  </p>
                  <Link className="button button-primary" href="/marketplace">
                    {c("Start collecting", "开始收集")}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="empty-state">
                <div>
                  <Archive size={32} />
                  <h2>{c("The archive fills itself from your feeds.", "归档会随订阅内容自动积累。")}</h2>
                  <p>
                    {c(
                      "Subscribe to feeds and imported articles will collect here, bought or not.",
                      "订阅信息源后，导入的文章会收纳在这里，无论是否已购。",
                    )}
                  </p>
                  <Link className="button button-primary" href="/feeds">
                    {c("Manage feeds", "管理订阅源")}
                  </Link>
                </div>
              </div>
            )
          ) : !entries.length ? (
            <div className="empty-state">
              <div>
                <h2>{c("Nothing matches these filters.", "没有符合筛选条件的内容。")}</h2>
                <button className="button button-sm" type="button" onClick={resetFilters}>
                  {c("Reset filters", "重置筛选")}
                </button>
              </div>
            </div>
          ) : tab === "collection" && view === "grid" ? (
            <div className="collection-grid">
              {entries.map((entry) => {
                const p = entry.product;
                const count = passCounts.get(p.id) ?? 0;
                const total = purchaseTotals.get(p.id);
                const originalUrl =
                  p.origin.kind === "RSS" ? p.origin.originalUrl : undefined;
                return (
                  <article className="collected-pass" key={p.id}>
                    <Cover product={p}/>
                    <div className="card-topline">
                      <span className="badge badge-live">{c("Collected", "已收藏")}</span>
                      <FavoriteButton productId={p.id} label={false} />
                    </div>
                    <small>{p.provider}</small>
                    <h2>{p.name}</h2>
                    <p>{p.tagline}</p>
                    <div className="pass-ownership">
                      <strong>× {count || 1}</strong>
                      <span>{c("demo passes", "张体验通行证")}</span>
                      {total ? (
                        <span>{formatMoney(total, economy, language)}</span>
                      ) : null}
                      <span>
                        {entry.collectedAt
                          ? new Date(entry.collectedAt).toLocaleDateString(
                              language === "zh" ? "zh-CN" : "en-US",
                            )
                          : "—"}
                      </span>
                    </div>
                    {shelves.map(s=><label key={s.name} className="shelf-check"><input type="checkbox" checked={s.ids.includes(p.id)} onChange={()=>editShelf(s.name,p.id)} /> {s.name}</label>)}
                    <div className="collected-actions">
                      <Link href={productHref(p)}>
                        {c("View item", "查看商品")} <ArrowUpRight size={14} />
                      </Link>
                      {entry.receipt ? (
                        <Link href="/dashboard">
                          <ReceiptText size={13} /> {c("Receipt", "收据")}
                        </Link>
                      ) : null}
                      {originalUrl ? (
                        <a href={originalUrl} target="_blank" rel="noreferrer">
                          <ExternalLink size={13} /> {c("Original", "原文")}
                        </a>
                      ) : null}
                      {p.origin.kind === "RSS" ? (
                        <button type="button" onClick={() => toggleRead(p.id, !entry.read)}>
                          {entry.read
                            ? c("Mark unread", "标为未读")
                            : c("Mark read", "标为已读")}
                        </button>
                      ) : null}
                      {p.documentationUrl && (
                        <a href={p.documentationUrl} target="_blank" rel="noreferrer">
                          {c("Official docs", "官方文档")}
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <ul className="library-list">{entries.map(renderRow)}</ul>
          )}
        </>
      )}
    </>
  );
}