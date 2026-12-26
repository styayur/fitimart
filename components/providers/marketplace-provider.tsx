"use client";

import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CheckCircle2, Info, X } from "lucide-react";
import { concepts as seedConcepts } from "@/data/concepts";
import { products as curatedProducts } from "@/data/products";
import {
  createInitialMarketplaceState,
  createNewWalletMarketplaceState,
  exportMarketplaceData,
  importMarketplaceData,
  readMarketplaceState,
  resetWalletToInitial,
} from "@/lib/storage";
import { storageService } from "@/lib/services/storage-service";
import { addAtomic, parseAmountToAtomic } from "@/lib/money";
import { collectionService } from "@/lib/services/collection-service";
import { orderService } from "@/lib/services/order-service";
import { walletService } from "@/lib/services/wallet-service";
import { catalogService } from "@/lib/catalog-service";
import { loadMotionPrefs } from "@/lib/motion-prefs";
import { FeedService, type AddFeedInput } from "@/lib/feed/feed-service";
import { translationService } from "@/lib/translation/translation-service";
import { agora, configOf, enter, freshWorld, park, type World, type Config } from "@/lib/worlds";
import { validRule, type Rule } from "@/lib/value";
import { TabSync } from "@/lib/tab-sync";
import type {
  Concept,
  ConceptBacking,
  MarketOrder,
  WalletAdjustment,
  WalletTopUp,
  PersistedMarketplaceState,
  Product,
  Transaction,
  TranslationSettings,
  LanguagePreference,
} from "@/types/marketplace";
import type { FeedItem, FeedRefreshState, FeedSource, FeedSubscription, ProxySettings } from "@/types/feed";
import type { AtomicAmount, EconomySettings } from "@/types/economy";
import { useLanguage } from "@/components/providers/language-provider";

type Toast = { id: string; kind: "success" | "info" | "error"; message: string };
type PurchaseResult = {
  ok: boolean;
  totalAtomic: AtomicAmount;
  message: string;
  order?: MarketOrder;
};
type ActionResult = { ok: boolean; message: string };
type FeedActionResult = ActionResult & { refreshState?: FeedRefreshState; duplicate?: boolean };

type WorldAction = {kind:"create"; config:Config} | {kind:"switch"; id:string} |
  {kind:"fork"; name:string} | {kind:"price";rule:Rule} | {kind:"reset"|"delete"};
interface MarketplaceContextValue {
  world: World;
  worlds: World[];
  changeWorld: (action:WorldAction)=>Promise<boolean>;
  shelves: NonNullable<PersistedMarketplaceState["shelves"]>;
  setCover: (productId:string,src?:string)=>Promise<boolean>;
  editShelf: (name:string,id?:string,remove?:boolean)=>void;
  hydrated: boolean;
  migrationWarnings: string[];
  balanceAtomic: AtomicAmount;
  economy: EconomySettings;
  cartQuantities: Record<string, number>;
  orders: MarketOrder[];
  topUps: WalletTopUp[];
  walletAdjustments: WalletAdjustment[];
  backings: ConceptBacking[];
  favoriteProductIds: string[];
  watchedConceptIds: string[];
  libraryProductIds: string[];
  createdConcepts: Concept[];
  transactions: Transaction[];
  products: Product[];
  curatedProducts: Product[];
  allConcepts: Concept[];
  feedSources: FeedSource[];
  feedSubscriptions: FeedSubscription[];
  feedItems: FeedItem[];
  feedRefreshStates: Record<string, FeedRefreshState>;
  proxySettings: ProxySettings;
  translationSettings: TranslationSettings;
  languagePreference: LanguagePreference;
  toasts: Toast[];
  setQuantity: (productId: string, quantity: number) => void;
  addBundle: (productIds: string[]) => void;
  topUp: (amount: string) => Promise<ActionResult>;
  cartProductIds: string[];
  addToCart: (productId: string) => void;
  removeFromCart: (productId: string) => void;
  removeFromLibrary: (productId: string) => void;
  toggleFavorite: (productId: string) => void;
  toggleWatch: (conceptId: string) => void;
  backConcept: (conceptId: string, amount: string) => Promise<ActionResult>;
  purchase: (singleProductId?: string) => Promise<PurchaseResult>;
  publishConcept: (concept: Concept) => void;
  getBackingTotal: (conceptId: string) => AtomicAmount;
  getConcept: (id: string) => Concept | undefined;
  resetDemo: () => void;
  stale: boolean;
  reloadState: () => Promise<ActionResult>;
  dismissToast: (id: string) => void;
  notify: (message: string, kind?: Toast["kind"]) => void;
  updateEconomy: (settings: EconomySettings) => Promise<ActionResult>;
  resetWallet: () => Promise<ActionResult>;
  exportData: () => string;
  importData: (raw: string) => Promise<ActionResult>;
  addFeed: (input: AddFeedInput) => Promise<FeedActionResult>;
  refreshFeed: (subscriptionId: string, force?: boolean, signal?: AbortSignal) => Promise<FeedActionResult>;
  updateFeedSubscription: (subscriptionId: string, patch: Partial<Pick<FeedSubscription, "title" | "enabled" | "category" | "priceAtomic" | "refreshIntervalMinutes">>) => ActionResult;
  removeFeed: (subscriptionId: string) => void;
  clearFeedCache: (feedUrl: string) => Promise<void>;
  clearAllFeedCache: () => Promise<void>;
  saveProxySettings: (settings: ProxySettings) => void;
  saveTranslationSettings: (settings: TranslationSettings) => void;
  saveLanguagePreference: (preference: LanguagePreference) => void;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);
const feedService = new FeedService();

export function MarketplaceProvider({ children }: { children: React.ReactNode }) {
  const [state, renderState] = useState<PersistedMarketplaceState>(createInitialMarketplaceState);
  const stateRef = useRef(state);
  const [hydrated, setHydrated] = useState(false);
  const { language, preference, setPreference } = useLanguage();
  const copy = (en: string, zh: string) => (language === "zh" ? zh : en);
  const active = useRef<Awaited<ReturnType<typeof readMarketplaceState>> | null>(null);
  const [storageError, setStorageError] = useState<{ kind: "quota" | "failed"; message: string } | null>(null);
  const failStorage = useCallback((error: Error) => {
    const current = active.current;
    active.current = null;
    current?.db.close();
    setHydrated(false);
    setStorageError(error.name === "QuotaExceededError"
      ? { kind: "quota", message: "" }
      : { kind: "failed", message: error.message });
  }, []);
  const setState = useCallback(
    (
      update: PersistedMarketplaceState | ((current: PersistedMarketplaceState) => PersistedMarketplaceState),
    ) => {
      // A handler from an unmounted world must not write into the next wallet.
      if (!active.current || (stateRef.current.world?.id ?? "default") !== (state.world?.id ?? "default")) return Promise.resolve(false);
      const value = typeof update === "function" ? update(stateRef.current) : update;
      const { committed, next } = storageService.write(active.current, value);
      // Transactions are created in event order. A failed revision invalidates all dependent writes.
      active.current = next;
      stateRef.current = value;
      return committed.then(() => {
        if (active.current) {
          renderState(value);
          tabSyncRef.current?.broadcast(next.revision);
        }
        return true;
      }).catch((error: Error) => {
        if (active.current) failStorage(error);
        return false;
      });
    },
    [failStorage, state.world?.id],
  );
  const [toasts, setToasts] = useState<Toast[]>([]);
  const settlementLockRef = useRef(false);
  const refreshingFeedsRef = useRef(new Set<string>());
  const [stale, setStale] = useState(false);
  const tabSyncRef = useRef<TabSync | null>(null);
  // Must start false to match the static export: Node 21+ has a global navigator without onLine,
  // so reading it during prerender would bake the banner into the HTML and break hydration.
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    readMarketplaceState().then(stored => {
      if (cancelled) return stored.db.close();
      active.current = stored;
      stateRef.current = stored.state;
      renderState(stored.state);
      if (stored.state.languagePreference !== "auto" && preference === "auto") setPreference(stored.state.languagePreference);
      const tabSync = new TabSync();
      tabSyncRef.current = tabSync;
      if (tabSync.supported) {
        tabSync.onStateChange((message) => {
          if (active.current && message.revision !== active.current.revision) {
            setStale(true);
          }
        });
      }
      setHydrated(true);
    }).catch(error => { if (!cancelled) failStorage(error); });
    return () => {
      cancelled = true;
      tabSyncRef.current?.close();
      tabSyncRef.current = null;
      active.current?.db.close();
      active.current = null;
    };
    // Hydrate once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated || state.languagePreference === preference) return;
    setState((current) => ({ ...current, languagePreference: preference }));
  }, [hydrated, preference, state.languagePreference, setState]);

  const notify = (message: string, kind: Toast["kind"] = "success") => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((current) => [...current, { id, kind, message }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 3600);
  };

  const world = state.world ?? agora;
  const changeWorld = async (action:WorldAction) => {
    if (!hydrated || stateRef.current !== state || settlementLockRef.current) return false;
    const blank = createInitialMarketplaceState();
    let next: PersistedMarketplaceState;
    switch (action.kind) {
      case "price":
        if (!validRule(action.rule)) return false;
        next = {...state, world:{...world, rule:action.rule}, parked:state.parked ?? []};
        break;
      case "switch": next=enter(state,action.id); break;
      case "create": next=enter(state,freshWorld(blank,action.config,crypto.randomUUID())); break;
      case "fork": {
        const name=action.name.trim();
        if (!name || name.length>60) return false;
        next=enter(state,{...structuredClone(park(state)),world:{...world,id:crypto.randomUUID(),name}});
        break;
      }
      case "reset":
        next={...freshWorld(blank,configOf(state),world.id),parked:state.parked??[],languagePreference:preference};
        break;
      case "delete": next=enter(state,"default",true); break;
    }
    if (!await setState(next)) return false;
    setToasts([]);
    return true;
  };
  const editShelf = (name:string,id?:string,remove=false) => {
    name=name.trim();
    if (!name || name.length>60) return;
    void setState(current=>{
      const shelves=current.shelves??[];
      const found=shelves.find(s=>s.name===name);
      if (remove) return {...current,shelves:shelves.filter(s=>s!==found)};
      if (!found) return {...current,shelves:[...shelves,{name,ids:[]}]};
      if (!id) return current;
      const ids=found.ids.includes(id)?found.ids.filter(v=>v!==id):[...found.ids,id];
      return {...current,shelves:shelves.map(s=>s===found?{name,ids}:s)};
    });
  };
  const retainedFeedProductIds = useMemo(
    () => [...new Set([...state.libraryProductIds, ...state.favoriteProductIds, ...state.cartProductIds])],
    [state.libraryProductIds, state.favoriteProductIds, state.cartProductIds],
  );
  const products = useMemo(
    () => {
      const list=catalogService.list(curatedProducts, state.feedSubscriptions, state.feedItems, retainedFeedProductIds, world.rule);
      if(!state.artwork?.length) return list;
      const covers=new Map(state.artwork.map(a=>[a.productId,a.src]));
      return list.map((p):Product=>{
        const src=covers.get(p.id);
        return src?{...p,covers:[...(p.covers??[]),{kind:"user",source:"Local file",license:"Personal use",src}]}:p;
      });
    },
    [state.feedSubscriptions, state.feedItems, retainedFeedProductIds,world.rule,state.artwork],
  );
  const allConcepts = useMemo(() => [...state.createdConcepts, ...seedConcepts], [state.createdConcepts]);
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);

  const addToCart = (productId: string) => {
    if (!hydrated || !productMap.has(productId)) return;
    setState((current) => collectionService.addToCart(current, productId));
    notify(copy("Added to your bag. Ready when you are.", "已放入购物袋，喜欢的内容先收下。"));
  };

  const addBundle = (productIds: string[]) => {
    if (!hydrated) return;
    setState((current) => collectionService.addBundle(current, productIds.filter((id) => productMap.has(id))));
    notify(copy("Collection added to your bag.", "整套内容已加入购物袋。"));
  };

  const setQuantity = (productId: string, quantity: number) => {
    if (!hydrated || !productMap.has(productId)) return;
    const next = Number.isSafeInteger(quantity) ? Math.max(1, Math.min(99, quantity)) : 1;
    setState((current) => ({ ...current, cartQuantities: { ...current.cartQuantities, [productId]: next } }));
  };

  const removeFromCart = (productId: string) => setState((current) => collectionService.removeFromCart(current, productId));
  const removeFromLibrary = (productId: string) => setState((current) => collectionService.removeFromLibrary(current, productId));
  const toggleFavorite = (productId: string) => setState((current) => collectionService.toggleFavorite(current, productId));
  const toggleWatch = (conceptId: string) => setState((current) => collectionService.toggleWatch(current, conceptId));

  const topUp = async (amount: string): Promise<ActionResult> => {
    if (!hydrated) return { ok: false, message: copy("Wallet is still loading.", "钱包仍在载入。") };
    try {
      const result = walletService.topUp(stateRef.current, parseAmountToAtomic(amount), new Date().toISOString());
      if (!result.ok) return { ok: false, message: result.message ?? copy("Could not top up the wallet.", "无法补充钱包。") };
      if (!await setState(result.state)) return { ok: false, message: copy("Save failed. Reload.", "保存失败，请刷新。") };
      notify(copy("Demo balance added.", "体验余额已补充。"));
      return { ok: true, message: copy("Demo balance added.", "体验余额已补充。") };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : copy("Enter a valid amount.", "请输入有效金额。") };
    }
  };

  const backConcept = async (conceptId: string, amount: string): Promise<ActionResult> => {
    if (!hydrated || !allConcepts.some((item) => item.id === conceptId)) return { ok: false, message: copy("Concept not found.", "未找到概念。") };
    try {
      const result = walletService.backConcept(stateRef.current, conceptId, parseAmountToAtomic(amount), new Date().toISOString());
      if (!result.ok) return { ok: false, message: result.message ?? copy("Could not back this concept.", "无法支持此概念。") };
      if (!await setState(result.state)) return { ok: false, message: copy("Save failed. Reload.", "保存失败，请刷新。") };
      notify(copy("Backing recorded. This is simulated support, not an investment.", "支持已记录，这只是模拟支持，不构成投资。"));
      return { ok: true, message: copy("Backing recorded.", "支持已记录。") };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : copy("Enter a valid amount.", "请输入有效金额。") };
    }
  };

  const purchase = async (singleProductId?: string): Promise<PurchaseResult> => {
    if (!hydrated) return { ok: false, totalAtomic: "0", message: copy("Loading wallet…", "正在载入钱包…") };
    if (settlementLockRef.current) return { ok: false, totalAtomic: "0", message: copy("This purchase is already being settled.", "这笔购买正在结算。") };
    settlementLockRef.current = true;
    try {
      if (stateRef.current !== state) return {ok:false,totalAtomic:"0",message:copy("Market changed. Review the current price and try again.","市场已变化，请核对最新价格后重试。")};
      const result = orderService.settle(stateRef.current, products, `FITI-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, new Date().toISOString(), singleProductId);
      if (!result.ok) {
        const message = result.reason === "empty"
          ? copy("Your bag is empty.", "购物袋为空。")
          : result.reason === "balance"
            ? copy("The virtual balance is too low. Add demo credit to continue.", "虚拟余额不足，请先补充体验额度。")
            : copy("This order could not be settled again.", "此订单无法重复结算。");
        return { ok: false, totalAtomic: result.totalAtomic, message };
      }
      if (!await setState(result.state)) return { ok: false, totalAtomic: "0", message: copy("Settlement failed. Reload.", "结算失败，请刷新。") };
      notify(!singleProductId && loadMotionPrefs().celebrationAnimations
        ? copy("Purchase complete. Gold coin celebration unlocked.", "购买完成，金币庆祝动画已触发。")
        : copy("Purchase complete.", "购买完成。"));
      return { ok: true, totalAtomic: result.totalAtomic, order: result.order, message: copy("Purchase complete.", "购买完成。") };
    } catch {
      // settle is pure and setState only runs after a successful settle, so nothing was charged.
      return { ok: false, totalAtomic: "0", message: copy("Settlement failed unexpectedly. Your bag and wallet were not changed — please retry.", "结算意外失败，购物袋与钱包未被改动，请重试。") };
    } finally {
      settlementLockRef.current = false;
    }
  };

  const publishConcept = (concept: Concept) => {
    const normalized: Concept = {
      ...concept,
      origin: { kind: "USER", creatorId: "demo-user" },
      isUserCreated: true,
    };
    setState((current) => ({
      ...current,
      createdConcepts: [normalized, ...current.createdConcepts.filter((item) => item.id !== concept.id && item.slug !== concept.slug)],
    }));
    notify(copy("Concept published. It is now visible in FUTURE.", "概念已发布，现在可在未来市场中看到。"));
  };

  const getBackingTotal = (conceptId: string) => {
    const base = seedConcepts.find((concept) => concept.id === conceptId)?.backingAtomic ?? "0";
    return addAtomic(base, state.conceptBackingTotals[conceptId] ?? "0");
  };

  const getConcept = (id: string) => allConcepts.find((concept) => concept.id === id || concept.slug === id);

  const updateEconomy = async (settings: EconomySettings): Promise<ActionResult> => {
    const result = walletService.saveEconomySettings(stateRef.current, settings);
    if (!result.ok) return { ok: false, message: result.message ?? copy("Could not save economy settings.", "无法保存经济设置。") };
    if (!await setState(result.state)) return { ok: false, message: copy("Save failed. Reload.", "保存失败，请刷新。") };
    notify(copy("Economy display settings saved. No balance was converted.", "经济显示设置已保存，余额未发生兑换。"));
    return { ok: true, message: copy("Economy settings saved.", "经济设置已保存。") };
  };

  const resetWallet = async (): Promise<ActionResult> => {
    const previous = stateRef.current.wallet.balanceAtomic;
    if (!await setState((current) => resetWalletToInitial(current, new Date().toISOString()))) return { ok: false, message: copy("Save failed. Reload.", "保存失败，请刷新。") };
    const next = stateRef.current.wallet.balanceAtomic;
    notify(copy(`Wallet reset from ${previous} to ${next} atomic units. History was preserved.`, `钱包余额已从 ${previous} 调整为 ${next} 原子单位，历史记录已保留。`));
    return { ok: true, message: copy("Wallet reset.", "钱包已重置。") };
  };

  const exportData = () => JSON.stringify(exportMarketplaceData(state), null, 2);

  const importData = async (raw: string): Promise<ActionResult> => {
    const result = importMarketplaceData(raw);
    const fatal = result.warnings.length > 0;
    if (fatal) return { ok: false, message: copy("That file could not be imported.", "无法导入该文件。") };
    if (state !== stateRef.current || settlementLockRef.current) return { ok: false, message: copy("Market changed. Retry import.", "市场已变化，请重试导入。") };
    if (!window.confirm(copy("Replace local data with this backup, including its feed URLs, proxies and automatic translation settings?", "确定用此备份替换本地数据，并应用其中的订阅地址、代理和自动翻译设置吗？"))) return { ok: false, message: copy("Import cancelled.", "已取消导入。") };
    if (!await setState(result.state)) return { ok: false, message: copy("Save failed. Reload.", "保存失败，请刷新。") };
    setPreference(result.state.languagePreference);
    notify(
      result.warnings.length
        ? copy("Marketplace data imported with migration notes.", "市场数据已导入，并包含迁移提示。")
        : copy("Marketplace data imported.", "市场数据已导入。"),
      result.warnings.length ? "info" : "success",
    );
    return { ok: true, message: copy("Marketplace data imported.", "市场数据已导入。") };
  };

  const addFeed = async (input: AddFeedInput): Promise<FeedActionResult> => {
    if (!navigator.onLine) {
      const message = copy("You're offline. Reconnect to add or refresh feeds.", "当前离线。重新联网后才能添加或刷新订阅源。");
      notify(message, "error");
      return { ok: false, message };
    }
    try {
      const before = stateRef.current;
      const result = await feedService.addSubscription(before, input);
      if (before !== stateRef.current || !await setState(result.state)) throw Error("Market changed. Retry feed import.");
      if (result.error) {
        notify(result.error.message, "error");
        return { ok: false, message: result.error.message, refreshState: result.status };
      }
      if (result.duplicate) {
        notify(copy("This feed was already subscribed; it was refreshed instead.", "该订阅源已存在，已改为刷新。"), "info");
        return { ok: true, message: copy("Feed already subscribed; refreshed.", "订阅源已存在，已刷新。"), refreshState: result.status, duplicate: true };
      }
      notify(copy("Feed added and validated.", "订阅源已添加并通过验证。"));
      return { ok: true, message: copy("Feed added.", "订阅源已添加。"), refreshState: result.status };
    } catch (error) {
      const message = error instanceof Error ? error.message : copy("The feed could not be added.", "无法添加订阅源。");
      notify(message, "error");
      return { ok: false, message };
    }
  };

  const refreshFeed = async (subscriptionId: string, force = true, signal?: AbortSignal): Promise<FeedActionResult> => {
    if (!navigator.onLine) {
      const message = copy("You're offline. Reconnect to refresh feeds.", "当前离线。重新联网后才能刷新订阅源。");
      notify(message, "error");
      return { ok: false, message };
    }
    if (refreshingFeedsRef.current.has(subscriptionId)) return { ok: false, message: copy("This feed is already refreshing.", "该订阅源正在刷新。") };
    refreshingFeedsRef.current.add(subscriptionId);
    try {
      const before = stateRef.current;
      const result = await feedService.refresh(before, subscriptionId, { force, signal });
      if (result.error?.code === "CANCELLED") return { ok: false, message: copy("Refresh cancelled.", "刷新已取消。") };
      if (before !== stateRef.current || !await setState(result.state)) throw Error("Market changed. Retry refresh.");
      if (result.error) {
        notify(result.error.message, "error");
        return { ok: false, message: result.error.message, refreshState: result.status };
      }
      const truncationNote = result.status.truncated
        ? copy(" The source had more items than the local limit.", " 源端条目超过本地解析上限。")
        : "";
      const confirmationNote = result.status.notModified
        ? copy(" The server confirmed the cached copy is still current.", " 服务器确认缓存内容仍是最新的。")
        : "";
      const degradationNote = result.status.deliveryPath === "proxy"
        ? copy(" Delivered through a fallback path.", " 已通过回退通道获取。")
        : "";
      notify(
        result.status.usedCache
          ? copy("Live refresh failed; cached feed content was recovered.", "实时刷新失败，已恢复缓存内容。")
          : copy(`Feed refreshed: ${result.status.importedCount} new, ${result.status.updatedCount} updated.${truncationNote}${confirmationNote}${degradationNote}`, `订阅源已刷新：新增 ${result.status.importedCount} 条，更新 ${result.status.updatedCount} 条。${truncationNote}${confirmationNote}${degradationNote}`),
        result.status.usedCache ? "info" : "success",
      );
      return { ok: true, message: copy("Feed refreshed.", "订阅源已刷新。"), refreshState: result.status };
    } catch (error) {
      const message = error instanceof Error ? error.message : copy("The feed could not be refreshed.", "无法刷新订阅源。");
      notify(message, "error");
      return { ok: false, message };
    } finally {
      refreshingFeedsRef.current.delete(subscriptionId);
    }
  };

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    const controller = new AbortController();
    const runDueFeeds = async () => {
      if (!navigator.onLine || document.visibilityState !== "visible" || cancelled) return;
      const due = stateRef.current.feedSubscriptions
        .filter((subscription) => feedService.isDue(subscription, stateRef.current.feedRefreshStates[subscription.id]))
        .slice(0, 2);
      for (const subscription of due) {
        if (cancelled) return;
        if (refreshingFeedsRef.current.has(subscription.id)) continue;
        refreshingFeedsRef.current.add(subscription.id);
        try {
          const before = stateRef.current;
          const result = await feedService.refresh(before, subscription.id, { force: false, signal: controller.signal });
          if (before === stateRef.current && !cancelled) await setState(result.state);
        } finally {
          refreshingFeedsRef.current.delete(subscription.id);
        }
      }
    };
    const initial = window.setTimeout(runDueFeeds, 2_500);
    const interval = window.setInterval(runDueFeeds, 60_000);
    document.addEventListener("visibilitychange", runDueFeeds);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(initial);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", runDueFeeds);
    };
  }, [hydrated, setState]);

  const updateFeedSubscription: MarketplaceContextValue["updateFeedSubscription"] = (subscriptionId, patch) => {
    if (!stateRef.current.feedSubscriptions.some((subscription) => subscription.id === subscriptionId)) return { ok: false, message: copy("Feed not found.", "未找到订阅源。") };
    setState((current) => ({
      ...current,
      feedSubscriptions: current.feedSubscriptions.map((subscription) => subscription.id === subscriptionId
        ? { ...subscription, ...patch, updatedAt: new Date().toISOString() }
        : subscription),
      feedRefreshStates: patch.enabled === undefined
        ? current.feedRefreshStates
        : {
            ...current.feedRefreshStates,
            [subscriptionId]: current.feedRefreshStates[subscriptionId]
              ? { ...current.feedRefreshStates[subscriptionId], status: patch.enabled ? "IDLE" : "PAUSED" }
              : current.feedRefreshStates[subscriptionId],
          },
    }));
    return { ok: true, message: copy("Subscription updated.", "订阅已更新。") };
  };

  const removeFeed = (subscriptionId: string) => {
    setState((current) => {
      const nextRefreshStates = { ...current.feedRefreshStates };
      delete nextRefreshStates[subscriptionId];
      const removed = current.feedSubscriptions.find(entry => entry.id === subscriptionId);
      return {
        ...current,
        feedSubscriptions: current.feedSubscriptions.filter((subscription) => subscription.id !== subscriptionId),
        feedRefreshStates: nextRefreshStates,
        feedItems: current.feedItems.map(item => item.subscriptionId === subscriptionId && removed
          ? { ...item, archivedPriceAtomic: removed.priceAtomic } : item),
      };
    });
    notify(copy("Subscription removed. Collected items were preserved.", "订阅已移除，收藏内容已保留。"));
  };

  const clearFeedCache = async (feedUrl: string) => {
    await feedService.clearFeedCache(feedUrl);
    notify(copy("The cached response was cleared.", "缓存响应已清除。"), "info");
  };

  const clearAllFeedCache = async () => {
    await feedService.clearAllFeedCache();
    notify(copy("All feed response caches were cleared.", "所有订阅源缓存已清除。"), "info");
  };

  const saveProxySettings = (settings: ProxySettings) => {
    setState((current) => ({ ...current, proxySettings: settings }));
    notify(copy("Proxy settings saved.", "代理设置已保存。"));
  };

  const saveTranslationSettings = (settings: TranslationSettings) => {
    setState((current) => ({ ...current, translationSettings: settings }));
    notify(copy("Translation settings saved.", "翻译设置已保存。"));
  };

  const saveLanguagePreference = (next: LanguagePreference) => {
    setState((current) => ({ ...current, languagePreference: next }));
  };

  const resetDemo = async () => {
    if (!await setState(createNewWalletMarketplaceState())) return;
    void clearAllFeedCache();
    void translationService.clearCache();
    notify(copy("All local marketplace data was reset.", "所有本地市场数据已重置。"), "info");
  };

  const reloadState = async (): Promise<ActionResult> => {
    if (!hydrated) return { ok: false, message: copy("Still loading.", "仍在载入。") };
    try {
      active.current?.db.close();
      active.current = null;
      const stored = await readMarketplaceState();
      active.current = stored;
      stateRef.current = stored.state;
      renderState(stored.state);
      setStale(false);
      tabSyncRef.current?.broadcast(stored.revision);
      notify(copy("Market data reloaded.", "市场数据已重新载入。"));
      return { ok: true, message: copy("Reloaded.", "已重新载入。") };
    } catch (error) {
      failStorage(error instanceof Error ? error : Error("Reload failed."));
      return { ok: false, message: copy("Reload failed.", "重新载入失败。") };
    }
  };

  const dismissToast = (id: string) => setToasts((current) => current.filter((toast) => toast.id !== id));

  const value: MarketplaceContextValue = {
    hydrated,
    setCover:async (productId,src)=>{
      if (stateRef.current!==state || !productMap.has(productId)) return false;
      const artwork=(state.artwork??[]).filter(a=>a.productId!==productId);
      if(src) artwork.push({productId,src});
      return setState({...state,artwork});
    },
    world, worlds:[world,...(state.parked??[]).map(s=>s.world!)], changeWorld, shelves: state.shelves??[], editShelf,
    migrationWarnings: state.migrationWarnings,
    balanceAtomic: state.wallet.balanceAtomic,
    economy: state.economy,
    cartProductIds: state.cartProductIds,
    cartQuantities: state.cartQuantities,
    orders: state.orders,
    topUps: state.topUps,
    walletAdjustments: state.walletAdjustments,
    backings: state.backings,
    setQuantity,
    addBundle,
    topUp,
    favoriteProductIds: state.favoriteProductIds,
    watchedConceptIds: state.watchedConceptIds,
    libraryProductIds: state.libraryProductIds,
    createdConcepts: state.createdConcepts,
    transactions: state.transactions,
    products,
    curatedProducts:products.filter(p=>p.origin.kind==="CURATED"),
    allConcepts,
    feedSources: state.feedSources,
    feedSubscriptions: state.feedSubscriptions,
    feedItems: state.feedItems,
    feedRefreshStates: state.feedRefreshStates,
    proxySettings: state.proxySettings,
    translationSettings: state.translationSettings,
    languagePreference: state.languagePreference,
    toasts,
    addToCart,
    removeFromCart,
    removeFromLibrary,
    toggleFavorite,
    toggleWatch,
    backConcept,
    purchase,
    publishConcept,
    getBackingTotal,
    getConcept,
    resetDemo,
    stale,
    reloadState,
    dismissToast,
    notify,
    updateEconomy,
    resetWallet,
    exportData,
    importData,
    addFeed,
    refreshFeed,
    updateFeedSubscription,
    removeFeed,
    clearFeedCache,
    clearAllFeedCache,
    saveProxySettings,
    saveTranslationSettings,
    saveLanguagePreference,
  };

  return (
    <MarketplaceContext.Provider value={value}>
      {storageError && (
        <p role="alert" className="settings-message">
          {storageError.kind === "quota"
            ? copy("Storage full. Reload before continuing.", "存储空间不足，请释放空间后刷新。")
            : copy("Storage failed. Reload before continuing. ", "存储失败，请刷新后再操作。") + storageError.message}
        </p>
      )}
      {offline && (
        <div role="alert" className="settings-message">
          {copy(
            "You're offline. Local data, purchases and receipts keep working; feed refresh and translation resume when you reconnect.",
            "当前离线。本地数据、购买与收据不受影响；订阅刷新与翻译将在重新联网后恢复。",
          )}
        </div>
      )}
      {stale && (
        <div role="alert" className="settings-message" style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Info size={17} />
          <span>{copy("Market data changed in another tab. Reload to sync.", "其他标签页修改了市场数据，请重新载入以同步。")}</span>
          <button type="button" className="button button-primary" onClick={reloadState} style={{ marginLeft: "auto" }}>
            {copy("Reload", "重新载入")}
          </button>
        </div>
      )}
      <Fragment key={world.id}>{children}</Fragment>
      <div className="toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <div className="toast" data-kind={toast.kind} key={toast.id} role="status">
            {toast.kind === "success" ? <CheckCircle2 size={17} /> : <Info size={17} />}
            <span>{toast.message}</span>
            <button type="button" onClick={() => dismissToast(toast.id)} aria-label={copy("Dismiss notification", "关闭通知")}>
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const context = useContext(MarketplaceContext);
  if (!context) throw new Error("useMarketplace must be used within MarketplaceProvider");
  return context;
}
