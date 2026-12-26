"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Database,
  ExternalLink,
  FileDown,
  FileUp,
  Info,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rss,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import { TranslatableText } from "@/components/feed/translatable-text";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { safeHttpUrl } from "@/lib/feed/url";
import { atomicToDecimalString, parseAmountToAtomic } from "@/lib/money";
import { discoverFeeds, type DiscoveryResult } from "@/lib/feed/discovery";
import { MemoryFeedCache } from "@/lib/feed/feed-cache";
import {
  OPML_MAX_BYTES,
  categoryTitleToContentType,
  parseOpml,
  serializeOpml,
  subscriptionsToOpmlInput,
  type OpmlParseResult,
} from "@/lib/feed/opml";
import type { FeedContentType, FeedFailure, FeedRefreshState, FeedStatus, FeedSubscription, ProxyAdapterId } from "@/types/feed";
import type { MessageKey } from "@/lib/i18n";

const CATEGORIES: FeedContentType[] = ["ARTICLE", "IDEA", "PRODUCT", "RESEARCH", "PROJECT", "OTHER"];

const STATUS_LABELS: Record<FeedStatus, { en: string; zh: string }> = {
  IDLE: { en: "Idle", zh: "待机" },
  REFRESHING: { en: "Refreshing", zh: "刷新中" },
  READY: { en: "Healthy", zh: "健康" },
  STALE: { en: "Cached", zh: "缓存" },
  ERROR: { en: "Failed", zh: "失败" },
  BACKOFF: { en: "Retrying", zh: "重试中" },
  PAUSED: { en: "Paused", zh: "已暂停" },
  DEGRADED: { en: "Degraded", zh: "降级" },
};

function failureText(failure: FeedFailure | undefined, t: (key: MessageKey, variables?: Record<string, string | number>) => string) {
  if (!failure) return "";
  const key = `feeds.errors.${failure.code}` as MessageKey;
  const localized = t(key);
  return localized === key ? failure.message : localized;
}

function statusLabel(status: FeedRefreshState | undefined, language: string) {
  const label = STATUS_LABELS[status?.status ?? "IDLE"] ?? STATUS_LABELS.IDLE;
  return language === "zh" ? label.zh : label.en;
}

function SubscriptionCard({ subscription, selected, onToggleSelect }: { subscription: FeedSubscription; selected?: boolean; onToggleSelect?: (checked: boolean) => void }) {
  const {
    feedSources,
    feedItems,
    feedRefreshStates,
    refreshFeed,
    updateFeedSubscription,
    removeFeed,
    clearFeedCache,
    products,
    economy,
  } = useMarketplace();
  const { language, t } = useLanguage();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const source = feedSources.find((entry) => entry.id === subscription.sourceId);
  const refreshState = feedRefreshStates[subscription.id];
  const items = feedItems.filter((item) => item.subscriptionId === subscription.id).sort((a, b) => (b.publishedAt ?? b.fetchedAt).localeCompare(a.publishedAt ?? a.fetchedAt));
  const refreshController = useRef<AbortController | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState(false);
  const [title, setTitle] = useState(subscription.title);
  const [category, setCategory] = useState(subscription.category);
  const [price, setPrice] = useState(atomicToDecimalString(subscription.priceAtomic));
  const [interval, setIntervalMinutes] = useState(String(subscription.refreshIntervalMinutes));
  const [message, setMessage] = useState("");
  const refresh = async () => {
    setRefreshing(true);
    refreshController.current = new AbortController();
    const result = await refreshFeed(subscription.id, true, refreshController.current.signal);
    refreshController.current = null;
    setMessage(result.ok ? c("Feed refreshed.", "订阅源已刷新。") : failureText(result.refreshState?.lastFailure, t) || result.message);
    setRefreshing(false);
  };
  const saveEdit = () => {
    try {
      const priceAtomic = parseAmountToAtomic(price);
      const result = updateFeedSubscription(subscription.id, {
        title: title.trim() || subscription.title,
        category,
        priceAtomic,
        refreshIntervalMinutes: Math.max(15, Math.min(10080, Math.trunc(Number(interval)) || 60)),
      });
      setMessage(result.message);
      if (result.ok) setEditing(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : c("Enter a valid price.", "请输入有效价格。"));
    }
  };
  return (
    <article className="feed-subscription-card card">
      <div className="feed-subscription-head">
        {onToggleSelect && (
          <label className="feed-select-box">
            <input type="checkbox" checked={selected ?? false} onChange={(event) => onToggleSelect(event.target.checked)} aria-label={c(`Select subscription ${subscription.title}`, `选择订阅 ${subscription.title}`)} />
          </label>
        )}
        <div className="feed-source-icon"><Rss size={20} /></div>
        <div className="feed-subscription-title">
          <div className="feed-title-row">
            <h3>{subscription.title}</h3>
            <span className="badge" data-status={refreshState?.status ?? "IDLE"}>{statusLabel(refreshState, language)}</span>
          </div>
          <a href={subscription.feedUrl} target="_blank" rel="noreferrer">{subscription.feedUrl} <ExternalLink size={11} /></a>
          <p>
            {source?.format ?? "UNKNOWN"} · {source?.language ?? c("language unknown", "语言未知")} · {t("feeds.itemsCount", { count: items.length })} · {c("every", "每")} {subscription.refreshIntervalMinutes} {t("feeds.minutes")}
          </p>
        </div>
        <div className="feed-subscription-actions">
          <button className="button button-sm" type="button" disabled={!subscription.enabled} onClick={refreshing ? () => refreshController.current?.abort() : refresh}>
            <RefreshCw size={13} className={refreshing ? "spin" : undefined} /> {refreshing ? c("Cancel refresh", "取消刷新") : t("feeds.refresh")}
          </button>
          <button className="icon-button" type="button" aria-label={subscription.enabled ? t("feeds.disable") : t("feeds.enable")} onClick={() => updateFeedSubscription(subscription.id, { enabled: !subscription.enabled })}>
            {subscription.enabled ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button className="icon-button" type="button" aria-label={t("feeds.remove")} onClick={() => { if (window.confirm(t("feeds.removeConfirm"))) removeFeed(subscription.id); }}><Trash2 size={15} /></button>
        </div>
      </div>
      <div className="feed-status-line">
        <span>{t("feeds.lastFetched")}: <strong>{refreshState?.lastSuccessAt ? formatDateTime(refreshState.lastSuccessAt, language) : t("feeds.never")}</strong></span>
        {refreshState?.usedCache && <span className="badge badge-warning">{t("feeds.fromCache")}</span>}
        <span>{t("feeds.imported")}: {refreshState?.importedCount ?? 0} · {t("feeds.updated")}: {refreshState?.updatedCount ?? 0} · {t("feeds.unchanged")}: {refreshState?.unchangedCount ?? 0}</span>
      </div>
      {refreshState?.lastFailure && (
        <div className="feed-error-banner" role="status">
          <AlertTriangle size={15} />
          <span><strong>{refreshState.lastFailure.code}</strong> · {failureText(refreshState.lastFailure, t)}</span>
          {refreshState.nextAttemptAt && <small>{c("Next automatic retry", "下次自动重试")}: {formatDateTime(refreshState.nextAttemptAt, language)}</small>}
        </div>
      )}
      <div className="feed-card-controls">
        <button className="text-button" type="button" onClick={() => setEditing((value) => !value)} aria-expanded={editing}><ChevronDown size={14} /> {c("Edit subscription", "编辑订阅")}</button>
        <button className="text-button" type="button" onClick={() => setDetails((value) => !value)} aria-expanded={details}><Info size={14} /> {c("Health details", "健康详情")}</button>
        <button className="text-button" type="button" onClick={async () => { await clearFeedCache(subscription.feedUrl); setMessage(t("feeds.cacheCleared")); }}><Database size={14} /> {t("feeds.clearCache")}</button>
      </div>
      {details && refreshState && (
        <dl className="feed-health-details">
          <div><dt>{c("Delivery path", "获取通道")}</dt><dd>{refreshState.deliveryPath ?? "—"}</dd></div>
          <div><dt>{c("Server confirmed (304)", "服务器确认（304）")}</dt><dd>{refreshState.notModified ? c("yes", "是") : c("no", "否")}</dd></div>
          <div><dt>{c("Cache age", "缓存时间")}</dt><dd>{refreshState.cachedAt ? formatDateTime(refreshState.cachedAt, language) : "—"}</dd></div>
          <div><dt>{c("Consecutive failures", "连续失败次数")}</dt><dd>{refreshState.failureCount}</dd></div>
          <div><dt>{c("Next attempt", "下次尝试")}</dt><dd>{refreshState.nextAttemptAt ? formatDateTime(refreshState.nextAttemptAt, language) : "—"}</dd></div>
          <div><dt>{c("Local limit reached", "本地导入已截断")}</dt><dd>{refreshState.truncated ? c("yes", "是") : c("no", "否")}</dd></div>
          <div><dt>{c("More pages at source", "源端还有分页")}</dt><dd>{refreshState.sourceHasMore ? c("yes", "是") : c("unknown", "未知")}</dd></div>
          <div><dt>{c("Last failure", "最近失败")}</dt><dd>{refreshState.lastFailure ? refreshState.lastFailure.code : "—"}</dd></div>
        </dl>
      )}
      {editing && (
        <div className="feed-edit-grid">
          <label className="form-field"><span>{t("feeds.displayTitle")}</span><input className="form-input" value={title} onChange={(event) => setTitle(event.target.value)} /></label>
          <label className="form-field"><span>{t("feeds.category")}</span><select className="form-select" value={category} onChange={(event) => setCategory(event.target.value as FeedContentType)}>{CATEGORIES.map((value) => <option value={value} key={value}>{t(`feeds.categories.${value}` as MessageKey)}</option>)}</select></label>
          <label className="form-field"><span>{t("feeds.price")}</span><input className="form-input" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
          <label className="form-field"><span>{t("feeds.refreshInterval")}</span><input className="form-input" type="number" min={15} max={10080} step={1} value={interval} onChange={(event) => setIntervalMinutes(event.target.value)} /></label>
          <button className="button button-primary" type="button" onClick={saveEdit}>{c("Save changes", "保存修改")}</button>
        </div>
      )}
      {message && <p className="form-hint" role="status">{message}</p>}
      <div className="feed-latest-head"><h4>{t("feeds.latestItems")}</h4><span>{source?.title ?? subscription.title}</span></div>
      {items.length ? (
        <div className="feed-item-list">
          {items.slice(0, 6).map((item) => {
            const product = products.find((entry) => entry.id === item.productId);
            return (
              <div className="feed-item-row" key={item.id}>
                <div>
                  {product ? <Link href={`/marketplace/view?slug=${encodeURIComponent(product.slug)}`}>{item.title}</Link> : <strong>{item.title}</strong>}
                  <TranslatableText text={item.description} sourceLanguage={item.sourceLanguage} as="span" className="feed-item-description" />
                  <small>{item.author ? `${t("feeds.author")}: ${item.author} · ` : ""}{item.publishedAt ? formatDate(item.publishedAt, language) : formatDate(item.fetchedAt, language)}</small>
                </div>
                <div className="feed-item-meta">
                  <span>{product ? formatMoney(product.priceAtomic, economy, language) : "—"}</span>
                  {item.originalUrl && <a href={item.originalUrl} target="_blank" rel="noreferrer" aria-label={t("feeds.viewOriginal")}><ExternalLink size={13} /></a>}
                </div>
              </div>
            );
          })}
        </div>
      ) : <p className="muted">{t("feeds.noItems")}</p>}
    </article>
  );
}

export function FeedManager() {
  const { hydrated, proxySettings } = useMarketplace();
  return hydrated ? <FeedForm key={JSON.stringify(proxySettings)} /> : <div className="skeleton" style={{ height: 620 }} />;
}

function FeedForm() {
  const {
    feedSources,
    feedSubscriptions,
    feedItems,
    feedRefreshStates,
    proxySettings,
    saveProxySettings,
    addFeed,
    refreshFeed,
    updateFeedSubscription,
    removeFeed,
    clearAllFeedCache,
    migrationWarnings,
  } = useMarketplace();
  const { language, t } = useLanguage();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<FeedContentType>("ARTICLE");
  const [price, setPrice] = useState("25");
  const [interval, setIntervalMinutes] = useState("60");
  const [adding, setAdding] = useState(false);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [message, setMessage] = useState("");
  const [toolMessage, setToolMessage] = useState("");
  const [discoverUrl, setDiscoverUrl] = useState("");
  const [discovering, setDiscovering] = useState(false);
  const [discovery, setDiscovery] = useState<DiscoveryResult | null>(null);
  const [discoveryError, setDiscoveryError] = useState("");
  const discoverAbortRef = useRef<AbortController | null>(null);
  const [opmlPreview, setOpmlPreview] = useState<OpmlParseResult | null>(null);
  const [opmlError, setOpmlError] = useState("");
  const [importingOpml, setImportingOpml] = useState(false);
  const [opmlProgress, setOpmlProgress] = useState("");
  const opmlInputRef = useRef<HTMLInputElement>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [proxyIds, setProxyIds] = useState<ProxyAdapterId[]>(proxySettings.enabledAdapterIds);
  const [customEnabled, setCustomEnabled] = useState(proxySettings.customAdapter?.enabled ?? false);
  const [customLabel, setCustomLabel] = useState(proxySettings.customAdapter?.label ?? "");
  const [customTemplate, setCustomTemplate] = useState(proxySettings.customAdapter?.template ?? "");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    let priceAtomic: string;
    try {
      priceAtomic = parseAmountToAtomic(price);
    } catch {
      setMessage(c("Enter a valid simulated price.", "请输入有效的模拟价格。"));
      return;
    }
    setAdding(true);
    setMessage("");
    const result = await addFeed({ feedUrl: url, title: title.trim(), category, priceAtomic, refreshIntervalMinutes: Number(interval) || 60 });
    setMessage(result.ok ? t("feeds.addSuccess") : failureText(result.refreshState?.lastFailure, t) || result.message);
    setAdding(false);
    if (result.ok) {
      setUrl("");
      setTitle("");
    }
  };

  const saveProxy = () => {
    if (customEnabled && (!customTemplate.includes("{url}") || !safeHttpUrl(customTemplate.replaceAll("{url}", "feed"))?.startsWith("https://"))) {
      setMessage(c("The custom proxy must be an HTTPS URL template containing {url}.", "自定义代理必须是包含 {url} 的 HTTPS URL 模板。"));
      return;
    }
    saveProxySettings({
      enabledAdapterIds: ["direct", ...proxyIds.filter((id) => id === "cors-dev" || id === "cors-tools"), ...(customEnabled ? ["custom" as const] : [])],
      customAdapter: customEnabled ? { enabled: true, label: customLabel || "Custom proxy", template: customTemplate } : { enabled: false, label: customLabel, template: customTemplate },
    });
    setMessage(t("feeds.proxySaved"));
  };

  const refreshAllDue = async () => {
    setRefreshingAll(true);
    setMessage("");
    let refreshed = 0;
    for (const subscription of feedSubscriptions) {
      if (!subscription.enabled) continue;
      const state = feedRefreshStates[subscription.id];
      const now = new Date();
      const isDue = !state?.lastSuccessAt || (state.nextAttemptAt && new Date(state.nextAttemptAt) <= now) || (state.lastSuccessAt && new Date(state.lastSuccessAt).getTime() + subscription.refreshIntervalMinutes * 60_000 <= now.getTime());
      if (isDue) {
        await refreshFeed(subscription.id, false);
        refreshed += 1;
      }
    }
    setMessage(refreshed > 0 ? c(`Refreshed ${refreshed} feed${refreshed === 1 ? "" : "s"}.`, `已刷新 ${refreshed} 个订阅源。`) : c("No feeds are due for refresh.", "没有订阅源需要刷新。"));
    setRefreshingAll(false);
  };

  const runDiscovery = async () => {
    const target = discoverUrl.trim();
    if (!target) return;
    const controller = new AbortController();
    discoverAbortRef.current = controller;
    setDiscovering(true);
    setDiscovery(null);
    setDiscoveryError("");
    setToolMessage("");
    try {
      const result = await discoverFeeds(target, {
        proxySettings,
        cache: new MemoryFeedCache(),
        signal: controller.signal,
        timeoutMs: 15_000,
      });
      setDiscovery(result);
    } catch (error) {
      if (!controller.signal.aborted) setDiscoveryError(error instanceof Error ? error.message : c("Feed discovery failed.", "订阅源发现失败。"));
    } finally {
      setDiscovering(false);
      discoverAbortRef.current = null;
    }
  };

  const addDiscovered = async (candidate: { url: string; title?: string }) => {
    let priceAtomic: string;
    try {
      priceAtomic = parseAmountToAtomic(price);
    } catch {
      priceAtomic = "0";
    }
    const result = await addFeed({ feedUrl: candidate.url, title: candidate.title ?? "", category, priceAtomic, refreshIntervalMinutes: Number(interval) || 60 });
    setToolMessage(result.ok
      ? result.duplicate
        ? c("Already subscribed; the feed was refreshed.", "该订阅源已存在，已改为刷新。")
        : c("Feed added.", "订阅源已添加。")
      : failureText(result.refreshState?.lastFailure, t) || result.message);
  };

  const exportOpml = () => {
    try {
      const xml = serializeOpml(subscriptionsToOpmlInput(feedSubscriptions, feedSources));
      const blob = new Blob([xml], { type: "text/xml;charset=utf-8" });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `fitimart-subscriptions-${new Date().toISOString().slice(0, 10)}.opml`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setToolMessage(c("OPML exported.", "OPML 已导出。"));
    } catch (error) {
      setToolMessage(error instanceof Error ? error.message : c("OPML export failed.", "OPML 导出失败。"));
    }
  };

  const importOpmlFile = async (file: File | undefined) => {
    if (!file) return;
    setOpmlError("");
    setOpmlPreview(null);
    try {
      if (file.size > OPML_MAX_BYTES) throw Error(c("OPML exceeds 2 MiB.", "OPML 超过 2 MiB。"));
      const raw = await file.text();
      setOpmlPreview(parseOpml(raw));
    } catch (error) {
      setOpmlError(error instanceof Error ? error.message : c("The OPML file could not be read.", "无法读取 OPML 文件。"));
    } finally {
      if (opmlInputRef.current) opmlInputRef.current.value = "";
    }
  };

  const importOpmlFeeds = async () => {
    if (!opmlPreview) return;
    setImportingOpml(true);
    setToolMessage("");
    let imported = 0;
    let duplicates = 0;
    let failed = 0;
    for (let index = 0; index < opmlPreview.feeds.length; index += 1) {
      const entry = opmlPreview.feeds[index];
      setOpmlProgress(c(`Importing ${index + 1}/${opmlPreview.feeds.length}…`, `正在导入 ${index + 1}/${opmlPreview.feeds.length}…`));
      const result = await addFeed({ feedUrl: entry.feedUrl, title: entry.title, category: categoryTitleToContentType(entry.category) });
      if (result.ok) {
        if (result.duplicate) duplicates += 1;
        else imported += 1;
      } else {
        failed += 1;
      }
    }
    setToolMessage(c(
      `OPML import: ${imported} added, ${duplicates} already subscribed, ${failed} failed.`,
      `OPML 导入：新增 ${imported} 个，已存在 ${duplicates} 个，失败 ${failed} 个。`,
    ));
    setOpmlProgress("");
    setImportingOpml(false);
    setOpmlPreview(null);
  };

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const bulkRefresh = async () => {
    const targets = feedSubscriptions.filter((subscription) => selectedIds.has(subscription.id) && subscription.enabled);
    for (const subscription of targets) await refreshFeed(subscription.id, true);
    setSelectedIds(new Set());
    setToolMessage(targets.length ? c(`Refreshed ${targets.length} feed${targets.length === 1 ? "" : "s"}.`, `已刷新 ${targets.length} 个订阅源。`) : c("No enabled feeds selected.", "没有选中的启用订阅源。"));
  };

  const bulkSetEnabled = (enabled: boolean) => {
    for (const id of [...selectedIds]) updateFeedSubscription(id, { enabled });
    setSelectedIds(new Set());
    setToolMessage(enabled ? c("Selected feeds resumed.", "已恢复选中的订阅源。") : c("Selected feeds paused.", "已暂停选中的订阅源。"));
  };

  const bulkRemove = () => {
    if (!window.confirm(c(`Remove ${selectedIds.size} subscription(s)? Collected items, favorites, and receipts are preserved.`, `移除 ${selectedIds.size} 个订阅？已收藏的内容、心愿单与收据都会保留。`))) return;
    for (const id of [...selectedIds]) removeFeed(id);
    setSelectedIds(new Set());
  };



  const totalItems = feedSubscriptions.reduce((sum, sub) => sum + feedItems.filter((item) => item.subscriptionId === sub.id).length, 0);
  const activeFeeds = feedSubscriptions.filter((sub) => sub.enabled).length;
  const errorFeeds = Object.values(feedRefreshStates).filter((state) => state.status === "ERROR" || state.status === "BACKOFF").length;
  const degradedFeeds = Object.values(feedRefreshStates).filter((state) => state.status === "DEGRADED" || state.status === "STALE").length;
  const allSelected = feedSubscriptions.length > 0 && feedSubscriptions.every((subscription) => selectedIds.has(subscription.id));

  return (
    <div className="feed-manager">
      <section className="feed-intro-grid">
        <div>
          <span className="section-overline">{t("feeds.eyebrow")}</span>
          <h1 className="page-title">{t("feeds.title")}</h1>
          <p className="lead">{t("feeds.description")}</p>
          <div className="feed-health-summary">
            <span>{c(`${activeFeeds} active`, `${activeFeeds} 个活跃`)} / {feedSubscriptions.length}</span>
            <span>{c(`${totalItems} items`, `${totalItems} 个条目`)}</span>
            {errorFeeds > 0 && <span className="badge badge-warning">{c(`${errorFeeds} with errors`, `${errorFeeds} 个有错误`)}</span>}
            {degradedFeeds > 0 && <span className="badge">{c(`${degradedFeeds} degraded or cached`, `${degradedFeeds} 个降级或缓存`)}</span>}
          </div>
          <p className="feed-policy-note"><ShieldAlert size={15} /> {t("feeds.refreshPolicy")}</p>
        </div>
        <form className="card feed-add-card" onSubmit={submit}>
          <h2>{t("feeds.addTitle")}</h2>
          <label className="form-field"><span>{t("feeds.url")}</span><input className="form-input" type="url" required value={url} onChange={(event) => setUrl(event.target.value)} placeholder={t("feeds.urlPlaceholder")} /></label>
          <label className="form-field"><span>{t("feeds.displayTitle")}</span><input className="form-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t("feeds.titlePlaceholder")} /></label>
          <div className="feed-form-row">
            <label className="form-field"><span>{t("feeds.category")}</span><select className="form-select" value={category} onChange={(event) => setCategory(event.target.value as FeedContentType)}>{CATEGORIES.map((value) => <option value={value} key={value}>{t(`feeds.categories.${value}` as MessageKey)}</option>)}</select></label>
            <label className="form-field"><span>{t("feeds.price")}</span><input className="form-input" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /><span className="form-hint">{t("feeds.priceHint")}</span></label>
          </div>
          <label className="form-field"><span>{t("feeds.refreshInterval")}</span><input className="form-input" type="number" min={15} max={10080} value={interval} onChange={(event) => setIntervalMinutes(event.target.value)} /><span className="form-hint">{t("feeds.minutes")}</span></label>
          {message && <p className="settings-message" role="status">{message}</p>}
          <button className="button button-primary" type="submit" disabled={adding}><Plus size={15} /> {adding ? t("feeds.adding") : t("feeds.add")}</button>
        </form>
      </section>

      <section className="card feed-discovery-card">
        <div className="card-topline"><div><span className="section-overline">{c("Discovery and OPML", "发现与 OPML")}</span><h2>{c("Find feeds from a homepage, or move subscriptions in and out.", "从主页发现订阅源，或导入导出订阅。")}</h2></div><Rss size={22} /></div>
        <div className="feed-form-row">
          <label className="form-field"><span>{c("Homepage URL", "主页 URL")}</span><input className="form-input" type="url" value={discoverUrl} onChange={(event) => setDiscoverUrl(event.target.value)} placeholder="https://example.org" /></label>
          <div className="settings-actions">
            <button className="button" type="button" disabled={discovering || !discoverUrl.trim()} onClick={() => void runDiscovery()}><Search size={14} /> {discovering ? c("Probing…", "探测中…") : c("Discover feeds", "发现订阅源")}</button>
            {discovering && <button className="button" type="button" onClick={() => discoverAbortRef.current?.abort()}><X size={14} /> {c("Cancel", "取消")}</button>}
          </div>
        </div>
        <p className="form-hint">{c("Probing is bounded and cancellable; only public pages and feed URLs already allowed by the safety policy are fetched.", "探测有边界且可取消；仅抓取公开页面与安全策略允许的订阅 URL。")}</p>
        {discoveryError && <p className="settings-message settings-message-error" role="alert">{discoveryError}</p>}
        {discovery && (
          <div className="feed-discovery-results">
            {discovery.feeds.length === 0 && <p className="muted">{c("No feeds found at this homepage.", "该主页未发现订阅源。")}</p>}
            {discovery.feeds.map((feed) => (
              <div className="feed-discovery-row" key={feed.url}>
                <span className="badge">{feed.format}</span>
                <div className="feed-discovery-text">
                  <strong>{feed.title || feed.url}</strong>
                  <small>{feed.url} · {feed.discoveredVia === "alternate-link" ? c("declared link", "页面声明") : c("common path", "常见路径")} · {feed.via ?? "direct"}</small>
                </div>
                <button className="button button-sm" type="button" onClick={() => void addDiscovered(feed)}><Plus size={13} /> {c("Subscribe", "订阅")}</button>
              </div>
            ))}
            {discovery.probeBudgetExhausted && <p className="form-hint">{c("More candidates existed than the probe budget allowed.", "候选数量超出探测预算，结果已截断。")}</p>}
            {discovery.failures.length > 0 && (
              <details className="feed-discovery-failures">
                <summary>{c(`${discovery.failures.length} candidates could not be probed`, `${discovery.failures.length} 个候选探测失败`)}</summary>
                <ul>{discovery.failures.map((failure) => <li key={failure.url}><code>{failure.url}</code> — {failure.reason}</li>)}</ul>
              </details>
            )}
          </div>
        )}
        <div className="settings-actions">
          <button className="button" type="button" disabled={feedSubscriptions.length === 0} onClick={exportOpml}><FileDown size={14} /> {c("Export OPML", "导出 OPML")}</button>
          <button className="button" type="button" onClick={() => opmlInputRef.current?.click()}><FileUp size={14} /> {c("Import OPML", "导入 OPML")}</button>
          <input ref={opmlInputRef} type="file" accept=".opml,application/xml,text/xml" hidden onChange={(event) => void importOpmlFile(event.target.files?.[0])} />
        </div>
        {opmlError && <p className="settings-message settings-message-error" role="alert">{opmlError}</p>}
        {opmlPreview && (
          <div className="feed-opml-preview">
            <p><strong>{c("Preview", "预览")}:</strong> {opmlPreview.feeds.length} {c("feeds ready", "个订阅源可导入")} · {opmlPreview.rejected.length} {c("rejected", "个被拒绝")} · {opmlPreview.duplicates} {c("duplicates skipped", "个重复已跳过")}</p>
            {opmlPreview.feeds.length > 0 && (
              <ul className="feed-opml-list">
                {opmlPreview.feeds.map((entry) => (
                  <li key={entry.feedUrl}><strong>{entry.title}</strong>{entry.category ? ` · ${entry.category}` : ""}<br /><small>{entry.feedUrl}</small></li>
                ))}
              </ul>
            )}
            {opmlPreview.rejected.length > 0 && (
              <details>
                <summary>{c("Rejected entries", "被拒绝的条目")}</summary>
                <ul>{opmlPreview.rejected.map((entry, index) => <li key={`${entry.reference}-${index}`}>{entry.reference}: {entry.reason}</li>)}</ul>
              </details>
            )}
            <div className="settings-actions">
              <button className="button button-primary" type="button" disabled={importingOpml || opmlPreview.feeds.length === 0} onClick={() => void importOpmlFeeds()}>
                {importingOpml ? opmlProgress || c("Importing…", "导入中…") : c(`Import ${opmlPreview.feeds.length} feeds`, `导入 ${opmlPreview.feeds.length} 个订阅源`)}
              </button>
              <button className="button" type="button" disabled={importingOpml} onClick={() => setOpmlPreview(null)}>{c("Discard", "丢弃")}</button>
            </div>
            <p className="form-hint">{c("No network requests are made until you confirm the import.", "确认导入前不会发起任何网络请求。")}</p>
          </div>
        )}
        {toolMessage && <p className="form-hint" role="status">{toolMessage}</p>}
      </section>

      <section className="card proxy-settings-card">
        <div className="card-topline"><div><span className="section-overline">{t("feeds.proxyTitle")}</span><h2>{c("Direct first, then replaceable public fallbacks.", "优先直接抓取，随后使用可替换的公共回退。")}</h2></div><Rss size={22} /></div>
        <p>{t("feeds.proxyPrivacy")}</p>
        <div className="proxy-choice-list">
          <label className="proxy-choice"><input type="checkbox" checked readOnly /><span><strong>{t("feeds.proxyDirect")}</strong><small>{c("Always attempted first. Target URLs never include credentials.", "始终首先尝试。目标 URL 不包含凭据。")}</small></span></label>
          <label className="proxy-choice"><input type="checkbox" checked={proxyIds.includes("cors-dev")} onChange={(event) => setProxyIds((current) => event.target.checked ? [...current, "cors-dev"] : current.filter((id) => id !== "cors-dev"))} /><span><strong>{t("feeds.proxyCorsDev")}</strong><small>https://proxy.cors.dev/</small></span></label>
          <label className="proxy-choice"><input type="checkbox" checked={proxyIds.includes("cors-tools")} onChange={(event) => setProxyIds((current) => event.target.checked ? [...current, "cors-tools"] : current.filter((id) => id !== "cors-tools"))} /><span><strong>{t("feeds.proxyCorsTools")}</strong><small>https://cors.tools/ — {c("records every request and response; opt in only for public content", "记录所有请求与响应；仅对公开内容显式启用")}</small></span></label>
          <label className="proxy-choice"><input type="checkbox" checked={customEnabled} onChange={(event) => setCustomEnabled(event.target.checked)} /><span><strong>{t("feeds.customProxy")}</strong><small>{c("Unverified user configuration", "用户自行配置，未经验证")}</small></span></label>
        </div>
        {customEnabled && <div className="feed-form-row"><label className="form-field"><span>{c("Proxy label", "代理标签")}</span><input className="form-input" value={customLabel} onChange={(event) => setCustomLabel(event.target.value)} /></label><label className="form-field"><span>{c("HTTPS template", "HTTPS 模板")}</span><input className="form-input" value={customTemplate} onChange={(event) => setCustomTemplate(event.target.value)} placeholder={t("feeds.customProxyPlaceholder")} /></label></div>}
        <div className="settings-actions"><button className="button button-primary" type="button" onClick={saveProxy}>{t("feeds.saveProxy")}</button><button className="button" type="button" onClick={() => void clearAllFeedCache()}><Database size={14} /> {c("Clear all feed caches", "清除全部订阅缓存")}</button></div>
      </section>

      {migrationWarnings.length > 0 && <div className="migration-warning"><AlertTriangle size={16} /><div><strong>{t("settings.migrationWarnings")}</strong><ul>{migrationWarnings.map((warning, index) => <li key={`${warning}-${index}`}>{warning}</li>)}</ul></div></div>}

      <section className="feed-subscriptions-section">
        <div className="shop-section-heading">
          <div><span className="section-overline">{c("Subscriptions", "订阅")}</span><h2>{t("feeds.manageTitle")}</h2></div>
          <div className="feed-section-actions">
            {feedSubscriptions.length > 0 && (
              <label className="feed-select-all">
                <input type="checkbox" checked={allSelected} onChange={() => setSelectedIds(allSelected ? new Set() : new Set(feedSubscriptions.map((subscription) => subscription.id)))} aria-label={c("Select all subscriptions", "全选订阅源")} />
                <span>{c("All", "全选")}</span>
              </label>
            )}
            <span className="badge">{feedSubscriptions.length}</span>
            {feedSubscriptions.length > 0 && (
              <button className="button button-sm" type="button" disabled={refreshingAll} onClick={refreshAllDue}>
                <RefreshCw size={13} className={refreshingAll ? "spin" : undefined} /> {refreshingAll ? c("Refreshing…", "刷新中…") : c("Refresh all due", "刷新全部到期")}
              </button>
            )}
          </div>
        </div>
        {selectedIds.size > 0 && (
          <div className="feed-bulk-bar" role="toolbar" aria-label={c("Bulk subscription actions", "订阅批量操作")}>
            <span>{c(`${selectedIds.size} selected`, `已选 ${selectedIds.size} 个`)}</span>
            <button className="button button-sm" type="button" onClick={() => void bulkRefresh()}><RefreshCw size={13} /> {c("Refresh", "刷新")}</button>
            <button className="button button-sm" type="button" onClick={() => bulkSetEnabled(false)}><Pause size={13} /> {c("Pause", "暂停")}</button>
            <button className="button button-sm" type="button" onClick={() => bulkSetEnabled(true)}><Play size={13} /> {c("Resume", "恢复")}</button>
            <button className="button button-sm" type="button" onClick={bulkRemove}><Trash2 size={13} /> {c("Remove", "移除")}</button>
            <button className="button button-sm" type="button" onClick={() => setSelectedIds(new Set())}>{c("Clear selection", "取消选择")}</button>
          </div>
        )}
        {feedSubscriptions.length ? (
          <div className="feed-subscription-list">{feedSubscriptions.map((subscription) => <SubscriptionCard subscription={subscription} key={subscription.id} selected={selectedIds.has(subscription.id)} onToggleSelect={(checked) => toggleSelected(subscription.id, checked)} />)}</div>
        ) : (
          <div className="empty-state"><div><Rss size={34} /><h2>{t("feeds.noSubscriptions")}</h2><p>{t("feeds.noSubscriptionsHint")}</p></div></div>
        )}
      </section>
    </div>
  );
}
