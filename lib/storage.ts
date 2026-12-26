import { validWorld } from "./worlds.ts";
import type {
  Concept,
  ExportBundle,
  MarketOrder,
  PersistedMarketplaceState,
  Transaction,
  WalletTopUp,
} from "@/types/marketplace";
import { assertSafeFeedUrl } from "./feed/url.ts";
import { validateEconomySettings } from "./services/wallet-service.ts";
import type { AtomicAmount } from "@/types/economy";
import {
  ATOMIC_FACTOR,
  DEFAULT_INITIAL_CREDIT_ATOMIC,
  addAtomic,
  compareAtomic,
  isValidAtomicAmount,
  isValidIsoCurrency,
  parseAmountToAtomic,
  randomInitialCreditAtomic,
  subtractAtomic,
} from "./money.ts";

export const MARKETPLACE_SCHEMA_VERSION = 2 as const;
export const MARKETPLACE_STORAGE_KEY = "fitimart-marketplace-v2";
export const LEGACY_MARKETPLACE_STORAGE_KEY = "mini-market-demo-v1";
export const MIGRATION_BACKUP_PREFIX = "fitimart-migration-backup-";
export const DEFAULT_CURRENCY_CODE = "USD";
export const DEFAULT_CURRENCY_PATTERN = "{amount} {currency}";

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0))]
    : [];
}

function amountFrom(value: unknown, fallback = "0"): AtomicAmount {
  if (isValidAtomicAmount(value)) return value;
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    try {
      return parseAmountToAtomic(value);
    } catch {
      return fallback;
    }
  }
  if (typeof value === "string") {
    try {
      return parseAmountToAtomic(value);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export function createInitialMarketplaceState(): PersistedMarketplaceState {
  return {
    schemaVersion: MARKETPLACE_SCHEMA_VERSION,
    wallet: {
      initialized: true,
      balanceAtomic: DEFAULT_INITIAL_CREDIT_ATOMIC,
    },
    economy: {
      initialWealthMode: "random",
      initialCreditAtomic: DEFAULT_INITIAL_CREDIT_ATOMIC,
      currencyCode: DEFAULT_CURRENCY_CODE,
      currencyLabel: DEFAULT_CURRENCY_CODE,
      currencyKind: "ISO",
      displayPrecision: 2,
      displayPattern: DEFAULT_CURRENCY_PATTERN,
    },
    cartQuantities: {},
    orders: [],
    topUps: [],
    walletAdjustments: [],
    cartProductIds: [],
    favoriteProductIds: [],
    watchedConceptIds: [],
    libraryProductIds: [],
    createdConcepts: [],
    transactions: [],
    backings: [],
    conceptBackingTotals: {},
    feedSources: [],
    feedSubscriptions: [],
    feedItems: [],
    feedRefreshStates: {},
    proxySettings: {
      enabledAdapterIds: ["direct", "cors-dev"],
    },
    translationSettings: {
      enabled: true,
      provider: "mymemory",
      showMachineTranslations: false,
    },
    languagePreference: "auto",
    migrationWarnings: [],
  };
}

export function createNewWalletMarketplaceState(random: () => number = Math.random): PersistedMarketplaceState {
  const state = createInitialMarketplaceState();
  if (state.economy.initialWealthMode !== "random") return state;
  const balanceAtomic = (BigInt(randomInitialCreditAtomic(random)) * ATOMIC_FACTOR).toString();
  return {
    ...state,
    wallet: { initialized: true, balanceAtomic },
    economy: { ...state.economy, initialCreditAtomic: balanceAtomic },
  };
}

export const initialMarketplaceState = createInitialMarketplaceState();

function normalizeOrder(value: unknown, warning: (message: string) => void): MarketOrder | null {
  if (!value || typeof value !== "object") return null;
  const order = value as Record<string, unknown>;
  if (typeof order.id !== "string" || !Array.isArray(order.items)) {
    warning("Skipped an order with a missing id or item list.");
    return null;
  }
  const items = order.items.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Record<string, unknown>;
    if (typeof item.productId !== "string" || typeof item.name !== "string") return [];
    return [{
      productId: item.productId,
      name: item.name,
      quantity: Number.isSafeInteger(item.quantity) && Number(item.quantity) > 0 ? Number(item.quantity) : 1,
      unitPriceAtomic: amountFrom(item.unitPriceAtomic ?? item.unitPrice),
      originKind: (item.originKind === "RSS" || item.originKind === "USER" ? item.originKind : "CURATED") as "RSS" | "CURATED" | "USER",
    }];
  });
  if (!items.length) return null;
  const totalAtomic = items.reduce(
    (total, item) => addAtomic(total, (BigInt(item.unitPriceAtomic) * BigInt(item.quantity)).toString()),
    "0",
  );
  return {
    id: order.id,
    createdAt: typeof order.createdAt === "string" ? order.createdAt : new Date(0).toISOString(),
    totalAtomic,
    balanceAfterAtomic: amountFrom(order.balanceAfterAtomic ?? order.balanceAfter),
    currencyCode: typeof order.currencyCode === "string" ? order.currencyCode : DEFAULT_CURRENCY_CODE,
    currencyLabel: typeof order.currencyLabel === "string" ? order.currencyLabel : DEFAULT_CURRENCY_CODE,
    displayPrecision: typeof order.displayPrecision === "number" ? Math.max(0, Math.min(6, Math.trunc(order.displayPrecision))) : 2,
    displayPattern: typeof order.displayPattern === "string" && order.displayPattern.includes("{amount}") && order.displayPattern.includes("{currency}") ? order.displayPattern : DEFAULT_CURRENCY_PATTERN,
    items,
  };
}

function normalizeTransaction(value: unknown): Transaction | null {
  if (!value || typeof value !== "object") return null;
  const transaction = value as Record<string, unknown>;
  if (typeof transaction.id !== "string" || typeof transaction.productId !== "string") return null;
  const kind = transaction.kind;
  return {
    id: transaction.id,
    userId: typeof transaction.userId === "string" ? transaction.userId : "demo-user",
    productId: transaction.productId,
    quantity: Number.isSafeInteger(transaction.quantity) && Number(transaction.quantity) > 0 ? Number(transaction.quantity) : 1,
    amountAtomic: amountFrom(transaction.amountAtomic ?? transaction.creditsSpent),
    createdAt: typeof transaction.createdAt === "string" ? transaction.createdAt : new Date(0).toISOString(),
    status: transaction.status === "PENDING" ? "PENDING" : "COMPLETED",
    kind: kind === "BACKING" || kind === "TOP_UP" || kind === "ADJUSTMENT" ? kind : "PURCHASE",
  };
}

function normalizeConcept(value: unknown, warning: (message: string) => void): Concept | null {
  if (!value || typeof value !== "object") return null;
  const concept = value as Record<string, unknown>;
  if (typeof concept.id !== "string" || typeof concept.slug !== "string" || typeof concept.name !== "string") {
    warning("Skipped a local concept without a stable id, slug, or name.");
    return null;
  }
  return {
    ...(concept as unknown as Concept),
    priceAtomic: amountFrom(concept.priceAtomic ?? concept.demoPrice),
    backingAtomic: amountFrom(concept.backingAtomic ?? concept.backingCredits),
    origin: concept.origin && typeof concept.origin === "object"
      ? (concept.origin as Concept["origin"])
      : { kind: "USER", creatorId: "demo-user" },
    isUserCreated: true,
  };
}

function normalizeFeedState(source: Record<string, unknown>, warnings: string[]) {
  const feedSources = Array.isArray(source.feedSources)
    ? source.feedSources.filter((entry): entry is PersistedMarketplaceState["feedSources"][number] =>
        Boolean(entry && typeof entry === "object" && typeof (entry as Record<string, unknown>).id === "string" && typeof (entry as Record<string, unknown>).feedUrl === "string"))
    : [];
  const feedSubscriptions = Array.isArray(source.feedSubscriptions)
    ? source.feedSubscriptions.filter((entry): entry is PersistedMarketplaceState["feedSubscriptions"][number] =>
        Boolean(entry && typeof entry === "object" && typeof (entry as Record<string, unknown>).id === "string" && typeof (entry as Record<string, unknown>).feedUrl === "string"))
    : [];
  const feedItems = Array.isArray(source.feedItems)
    ? source.feedItems.filter((entry): entry is PersistedMarketplaceState["feedItems"][number] =>
        Boolean(entry && typeof entry === "object" && typeof (entry as Record<string, unknown>).id === "string" && typeof (entry as Record<string, unknown>).title === "string"))
    : [];
  if (source.feedSources !== undefined && !Array.isArray(source.feedSources)) warnings.push("Ignored malformed feed source data.");
  if (source.feedSubscriptions !== undefined && !Array.isArray(source.feedSubscriptions)) warnings.push("Ignored malformed feed subscription data.");
  if (source.feedItems !== undefined && !Array.isArray(source.feedItems)) warnings.push("Ignored malformed feed item data.");
  return { feedSources, feedSubscriptions, feedItems };
}

export interface NormalizedStateResult {
  state: PersistedMarketplaceState;
  warnings: string[];
  migrated: boolean;
}

/** Normalize either a v2 export or the legacy v1 Mini Market object. Never throws on partial user data. */
export function normalizeMarketplaceState(input: unknown): NormalizedStateResult {
  const initial = createInitialMarketplaceState();
  const warnings: string[] = [];
  if (!input || typeof input !== "object") {
    warnings.push("The stored marketplace value was not an object; a safe initial state was created.");
    return { state: { ...initial, migrationWarnings: warnings }, warnings, migrated: false };
  }
  const raw = input as Record<string, unknown>;
  const nestedWallet = raw.wallet && typeof raw.wallet === "object" ? raw.wallet as Record<string, unknown> : null;
  const nestedEconomy = raw.economy && typeof raw.economy === "object" ? raw.economy as Record<string, unknown> : null;
  const legacyCredits = raw.credits ?? nestedWallet?.balanceAtomic;
  const balanceAtomic = amountFrom(legacyCredits, initial.wallet.balanceAtomic);
  const initialCreditAtomic = amountFrom(
    nestedEconomy?.initialCreditAtomic ?? raw.initialCreditAtomic,
    initial.economy.initialCreditAtomic,
  );
  const initialWealthMode = nestedEconomy?.initialWealthMode === "fixed" || nestedEconomy?.initialWealthMode === "random"
    ? nestedEconomy.initialWealthMode
    : "fixed";
  const orders = Array.isArray(raw.orders)
    ? raw.orders.map((entry) => normalizeOrder(entry, (message) => warnings.push(message))).filter((entry): entry is MarketOrder => Boolean(entry))
    : [];
  const topUps: WalletTopUp[] = Array.isArray(raw.topUps)
    ? raw.topUps.flatMap((entry) => {
        if (!entry || typeof entry !== "object") return [];
        const topUp = entry as Record<string, unknown>;
        if (typeof topUp.id !== "string") return [];
        return [{
          id: topUp.id,
          amountAtomic: amountFrom(topUp.amountAtomic ?? topUp.amount),
          createdAt: typeof topUp.createdAt === "string" ? topUp.createdAt : new Date(0).toISOString(),
        }];
      })
    : [];
  const transactions = Array.isArray(raw.transactions)
    ? raw.transactions.map(normalizeTransaction).filter((entry): entry is Transaction => Boolean(entry))
    : [];
  const createdConcepts = Array.isArray(raw.createdConcepts)
    ? raw.createdConcepts.map((entry) => normalizeConcept(entry, (message) => warnings.push(message))).filter((entry): entry is Concept => Boolean(entry))
    : [];
  const backings = Array.isArray(raw.backings)
    ? raw.backings.flatMap((entry) => {
        if (!entry || typeof entry !== "object") return [];
        const backing = entry as Record<string, unknown>;
        if (typeof backing.id !== "string" || typeof backing.conceptId !== "string") return [];
        return [{
          id: backing.id,
          conceptId: backing.conceptId,
          userId: typeof backing.userId === "string" ? backing.userId : "demo-user",
          amountAtomic: amountFrom(backing.amountAtomic ?? backing.credits),
          createdAt: typeof backing.createdAt === "string" ? backing.createdAt : new Date(0).toISOString(),
        }];
      })
    : [];
  const conceptBackingTotals: Record<string, AtomicAmount> = {};
  if (raw.conceptBackingTotals && typeof raw.conceptBackingTotals === "object") {
    for (const [key, value] of Object.entries(raw.conceptBackingTotals as Record<string, unknown>)) {
      conceptBackingTotals[key] = amountFrom(value);
    }
  }
  const feedData = normalizeFeedState(raw, warnings);
  const proxySettings = raw.proxySettings && typeof raw.proxySettings === "object"
    ? raw.proxySettings as PersistedMarketplaceState["proxySettings"]
    : initial.proxySettings;
  const translationSettings = raw.translationSettings && typeof raw.translationSettings === "object"
    ? { ...initial.translationSettings, ...(raw.translationSettings as object) } as PersistedMarketplaceState["translationSettings"]
    : initial.translationSettings;
  const languagePreference = raw.languagePreference === "en" || raw.languagePreference === "zh" || raw.languagePreference === "auto"
    ? raw.languagePreference
    : initial.languagePreference;
  const requestedCurrencyKind = nestedEconomy?.currencyKind === "CUSTOM" ? "CUSTOM" : "ISO";
  const requestedCurrencyCode = typeof nestedEconomy?.currencyCode === "string" ? nestedEconomy.currencyCode.trim() : initial.economy.currencyCode;
  const validCurrencyCode = requestedCurrencyKind === "ISO"
    ? requestedCurrencyCode.toUpperCase()
    : requestedCurrencyCode;
  const safeCurrencyCode = requestedCurrencyKind === "ISO" && !isValidIsoCurrency(validCurrencyCode)
    ? initial.economy.currencyCode
    : validCurrencyCode || initial.economy.currencyCode;
  const requestedPrecision = typeof nestedEconomy?.displayPrecision === "number" && Number.isInteger(nestedEconomy.displayPrecision)
    ? nestedEconomy.displayPrecision
    : initial.economy.displayPrecision;
  const requestedPattern = typeof nestedEconomy?.displayPattern === "string" ? nestedEconomy.displayPattern : initial.economy.displayPattern;
  const economy = {
    ...initial.economy,
    initialWealthMode,
    initialCreditAtomic,
    randomMinUsd: nestedEconomy?.randomMinUsd,
    randomMaxUsd: nestedEconomy?.randomMaxUsd,
    currencyKind: requestedCurrencyKind,
    currencyCode: safeCurrencyCode,
    currencyLabel: typeof nestedEconomy?.currencyLabel === "string" && nestedEconomy.currencyLabel.trim() ? nestedEconomy.currencyLabel.trim() : safeCurrencyCode,
    displayPrecision: Math.max(0, Math.min(6, requestedPrecision)),
    displayPattern: requestedPattern.includes("{amount}") && requestedPattern.includes("{currency}") ? requestedPattern : initial.economy.displayPattern,
  } as PersistedMarketplaceState["economy"];
  const state: PersistedMarketplaceState = {
    ...initial,
    wallet: { initialized: true, balanceAtomic },
    economy,
    cartQuantities: raw.cartQuantities && typeof raw.cartQuantities === "object" ? raw.cartQuantities as Record<string, number> : {},
    orders,
    topUps,
    walletAdjustments: Array.isArray(raw.walletAdjustments) ? raw.walletAdjustments as PersistedMarketplaceState["walletAdjustments"] : [],
    cartProductIds: asStringArray(raw.cartProductIds),
    favoriteProductIds: asStringArray(raw.favoriteProductIds),
    watchedConceptIds: asStringArray(raw.watchedConceptIds),
    libraryProductIds: asStringArray(raw.libraryProductIds),
    createdConcepts,
    transactions,
    backings,
    conceptBackingTotals,
    ...feedData,
    feedRefreshStates: raw.feedRefreshStates && typeof raw.feedRefreshStates === "object"
      ? raw.feedRefreshStates as PersistedMarketplaceState["feedRefreshStates"]
      : {},
    proxySettings,
    translationSettings,
    languagePreference,
    migrationWarnings: warnings,
  };
  return {
    state,
    warnings,
    migrated: raw.schemaVersion !== MARKETPLACE_SCHEMA_VERSION,
  };
}

const fields = Object.keys(createInitialMarketplaceState()) as (keyof PersistedMarketplaceState)[];
const optional = ["world","parked","shelves","artwork"] as const;
const conflict = "Market changed in another tab. Reload before trying again.";

function validateState(state: PersistedMarketplaceState, parked = false): PersistedMarketplaceState {
  if (state.artwork !== undefined && (!Array.isArray(state.artwork) || state.artwork.some(a=>
    typeof a.productId!=="string" || typeof a.src!=="string" || a.src.length>700000 ||
    !/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(a.src)))) throw Error("Invalid local covers");
  if ((state.world !== undefined && !validWorld(state.world)) ||
      (parked && (!state.world || state.parked !== undefined)) ||
      (state.shelves !== undefined && (!Array.isArray(state.shelves) ||
        new Set(state.shelves.map(s=>s.name)).size !== state.shelves.length ||
        state.shelves.some(s=>typeof s.name !== "string" || !s.name.trim() || s.name.length>60 ||
          !Array.isArray(s.ids) || s.ids.some(id=>typeof id!=="string"))))) throw Error("Invalid world data");
  if (!parked && (state.world !== undefined || state.parked !== undefined)) {
    if (!state.world || !Array.isArray(state.parked)) throw Error("Incomplete worlds");
    const ids = new Set([state.world.id]);
    for (const other of state.parked) {
      validateState(other,true);
      if (ids.has(other.world!.id)) throw Error("Duplicate world");
      ids.add(other.world!.id);
    }
    if (!ids.has("default")) throw Error("Missing default market");
  }
  // alpha.3 and early v2 exports predate random wealth. Never redraw these wallets.
  if (state.economy && state.economy.initialWealthMode === undefined) {
    state = { ...state, economy: { ...state.economy, initialWealthMode: "fixed" } };
  }
  const template = createInitialMarketplaceState();
  if (state.schemaVersion !== 2 || !isValidAtomicAmount(state.wallet?.balanceAtomic) ||
      !isValidAtomicAmount(state.economy?.initialCreditAtomic) ||
      (state.economy?.initialWealthMode !== "random" && state.economy?.initialWealthMode !== "fixed") ||
      fields.some(key => state[key] == null || typeof state[key] !== typeof template[key] ||
        Array.isArray(state[key]) !== Array.isArray(template[key])) ||
      state.orders.some(order => !isValidAtomicAmount(order.totalAtomic) || !Array.isArray(order.items)) ||
      state.transactions.some(tx => !isValidAtomicAmount(tx.amountAtomic))) {
    throw Error("Damaged marketplace data. Original retained.");
  }
  const text = (value: unknown) => typeof value === "string" && value.length > 0;
  const quantity = (value: number) => Number.isSafeInteger(value) && value > 0;
  const atomic = isValidAtomicAmount;
  const stringList = (values: unknown[]) => Array.isArray(values) && values.every(text);
  const validOrder = (order: MarketOrder) => text(order.id) && text(order.createdAt) && atomic(order.balanceAfterAtomic)
    && text(order.currencyCode) && text(order.currencyLabel) && text(order.displayPattern)
    && Number.isInteger(order.displayPrecision) && order.displayPrecision >= 0 && order.displayPrecision <= 6
    && order.items.length > 0 && order.items.every(item => text(item.productId) && text(item.name)
      && quantity(item.quantity) && atomic(item.unitPriceAtomic))
    && BigInt(order.totalAtomic) === order.items.reduce((sum, item) => sum + BigInt(item.quantity) * BigInt(item.unitPriceAtomic), 0n);
  const proxy = state.proxySettings;
  const translation = state.translationSettings;
  if (state.wallet.initialized !== true || !text(state.economy.currencyCode) || !text(state.economy.currencyLabel)
    || !text(state.economy.displayPattern) || validateEconomySettings(state.economy)
    || !["ISO", "CUSTOM"].includes(state.economy.currencyKind)
    || !["en", "zh", "auto"].includes(state.languagePreference)
    || ![state.cartProductIds, state.favoriteProductIds, state.libraryProductIds, state.watchedConceptIds, state.migrationWarnings].every(stringList)
    || !Object.values(state.cartQuantities).every(quantity)
    || !Object.values(state.conceptBackingTotals).every(atomic)
    || !state.orders.every(validOrder) || new Set(state.orders.map(order => order.id)).size !== state.orders.length
    || state.transactions.some(tx => !text(tx.id) || !text(tx.productId) || !quantity(tx.quantity) || !text(tx.createdAt))
    || state.walletAdjustments.some(row => !text(row.id) || !text(row.createdAt) || !atomic(row.nextAtomic) || !atomic(row.previousAtomic))
    || [...state.topUps, ...state.backings].some(row => !text(row.id) || !text(row.createdAt) || !atomic(row.amountAtomic))
    || state.backings.some(row => !text(row.conceptId))
    || state.createdConcepts.some(row => !text(row.id) || !text(row.slug) || !text(row.name) || !atomic(row.priceAtomic)
      || row.covers !== undefined || row.edition !== undefined
      || !atomic(row.backingAtomic) || row.origin?.kind !== "USER" || !stringList(row.tags))
    || state.feedSources.some(row => !text(row.id) || !text(row.title) || !assertSafeFeedUrl(row.feedUrl)
      || !["RSS", "ATOM", "JSON_FEED", "UNKNOWN"].includes(row.format)
      || (row.language !== undefined && typeof row.language !== "string")
      || (row.homePageUrl !== undefined && !assertSafeFeedUrl(row.homePageUrl)))
    || state.feedSubscriptions.some(row => !text(row.id) || !text(row.sourceId) || !text(row.title)
      || !["ARTICLE", "IDEA", "PRODUCT", "RESEARCH", "PROJECT", "OTHER"].includes(row.category)
      || !atomic(row.priceAtomic) || typeof row.enabled !== "boolean" || (!Number.isFinite(row.refreshIntervalMinutes) || row.refreshIntervalMinutes < 15)
      || !assertSafeFeedUrl(row.feedUrl))
    || state.feedItems.some(row => !text(row.id) || !text(row.stableKey) || !text(row.title) || !text(row.productId)
      || !text(row.subscriptionId) || !text(row.sourceId) || !text(row.itemIdentifier) || !text(row.fetchedAt)
      || !["ARTICLE", "IDEA", "PRODUCT", "RESEARCH", "PROJECT", "OTHER"].includes(row.contentType)
      || (row.sourceLanguage !== undefined && typeof row.sourceLanguage !== "string")
      || (row.publishedAt !== undefined && !text(row.publishedAt))
      || (row.author !== undefined && typeof row.author !== "string")
      || (row.archivedPriceAtomic !== undefined && !atomic(row.archivedPriceAtomic))
      || typeof row.description !== "string" || (row.originalUrl !== undefined && !assertSafeFeedUrl(row.originalUrl)))
    || Object.values(state.feedRefreshStates).some(row => !text(row.subscriptionId)
      || !["IDLE","REFRESHING","READY","STALE","ERROR","BACKOFF","PAUSED","DEGRADED"].includes(row.status)
      || ![row.failureCount, row.importedCount, row.updatedCount, row.unchangedCount].every(n => Number.isSafeInteger(n) && n >= 0)
      || [row.lastAttemptAt, row.lastSuccessAt, row.nextAttemptAt, row.cachedAt].some(date => date !== undefined && !text(date))
      || typeof row.usedCache !== "boolean" || [row.truncated, row.sourceHasMore, row.notModified].some(flag => flag !== undefined && typeof flag !== "boolean")
      || (row.deliveryPath !== undefined && !["direct", "proxy", "cache"].includes(row.deliveryPath))
      || (row.lastFailure && (!text(row.lastFailure.message) || !text(row.lastFailure.code))))
    || !stringList(proxy.enabledAdapterIds) || proxy.enabledAdapterIds.some(id => !["direct", "cors-dev", "cors-tools", "custom"].includes(id))
    || (proxy.customAdapter && (typeof proxy.customAdapter.label !== "string" || typeof proxy.customAdapter.template !== "string"
      || typeof proxy.customAdapter.enabled !== "boolean" || (proxy.customAdapter.enabled && (!proxy.customAdapter.template.includes("{url}")
        || assertSafeFeedUrl(proxy.customAdapter.template.replaceAll("{url}", "feed")).protocol !== "https:"))))
    || typeof translation.enabled !== "boolean" || typeof translation.showMachineTranslations !== "boolean"
    || !["none", "mymemory"].includes(translation.provider)) {
    throw Error("Damaged marketplace data. Original retained.");
  }
  return state;
}

function hasLegacyState() {
  return localStorage.getItem(MARKETPLACE_STORAGE_KEY) !== null || localStorage.getItem(LEGACY_MARKETPLACE_STORAGE_KEY) !== null;
}

function legacyState() {
  const raw = localStorage.getItem(MARKETPLACE_STORAGE_KEY) ?? localStorage.getItem(LEGACY_MARKETPLACE_STORAGE_KEY);
  if (raw === null) return createInitialMarketplaceState();
  const value = JSON.parse(raw);
  if (value?.schemaVersion === 2) return validateState(value);
  if (!value || !("credits" in value) || (value.schemaVersion !== undefined && value.schemaVersion !== 1)) {
    throw Error("Unrecognized marketplace data. Original retained.");
  }
  return validatedLegacy(value);
}

function validatedLegacy(value: Record<string, unknown>) {
  if ((value.schemaVersion !== undefined && value.schemaVersion !== 1) ||
      typeof value.credits !== "number" || !Number.isFinite(value.credits) || value.credits < 0) throw Error("Invalid legacy wallet.");
  const major = (amount: unknown) => {
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) throw Error("Invalid legacy amount.");
    return parseAmountToAtomic(amount);
  };
  major(value.credits);
  if (value.conceptBackingTotals !== undefined) {
    if (!value.conceptBackingTotals || typeof value.conceptBackingTotals !== "object" || Array.isArray(value.conceptBackingTotals)) throw Error("Invalid backing totals.");
    Object.values(value.conceptBackingTotals).forEach(major);
  }
  const result = normalizeMarketplaceState(value);
  for (const key of ["orders", "transactions", "topUps", "backings", "createdConcepts"] as const) {
    const rows = value[key];
    if (rows === undefined) continue;
    if (!Array.isArray(rows) || rows.length !== result.state[key].length) throw Error("Incomplete legacy data.");
    for (const [index, row] of rows.entries()) {
      if (key === "orders") {
        const order = result.state.orders[index];
        if (row.items.length !== order.items.length || major(row.total) !== order.totalAtomic) throw Error("Invalid legacy order.");
        major(row.balanceAfter);
        for (const item of row.items) major(item.unitPrice);
      } else if (key !== "createdConcepts") {
        major(row[key === "topUps" ? "amount" : key === "transactions" ? "creditsSpent" : "credits"]);
      }
    }
  }
  if (result.warnings.length) throw Error(result.warnings.join(" "));
  return validateState(result.state);
}

function openMarket() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("fitimart.market", 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore("state");
    request.onblocked = () => { blocked = true; reject(Error("Close older Fitimart tabs.")); };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (blocked) db.close();
      else resolve(db);
    };
  });
}

function snapshot(db: IDBDatabase) {
  return new Promise<{ state: PersistedMarketplaceState; revision: string; prepared?: string; legacy?: boolean } | null>((resolve, reject) => {
    const tx = db.transaction("state");
    const store = tx.objectStore("state");
    const keys = store.getAllKeys();
    const values = store.getAll();
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      try {
        if (!keys.result.length) return resolve(null);
        const rows = new Map(keys.result.map((key, i) => [key, values.result[i]]));
        const marker = rows.get("revision");
        const revision = marker?.prepared ?? marker;
        if (typeof revision !== "string") throw Error("Invalid market revision");
        const state = Object.fromEntries(fields.map(key => [key, rows.get(key)])) as PersistedMarketplaceState;
        for (const key of optional) if (rows.has(key)) Object.assign(state,{[key]:rows.get(key)});
        resolve({ state: validateState(state), revision, prepared: marker?.prepared, legacy: marker?.legacy });
      } catch (error) { reject(error); }
    };
  });
}

// One record per state field. Unchanged RSS and ledger arrays are not cloned on unrelated edits.
export function writeMarketplaceState(db: IDBDatabase, expected: string | undefined,
  previous: PersistedMarketplaceState | undefined, state: PersistedMarketplaceState, revision: string) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("state", "readwrite");
    tx.onabort = () => reject(tx.error ?? Error(conflict));
    tx.oncomplete = () => resolve();
    const store = tx.objectStore("state");
    const current = store.get("revision");
    current.onsuccess = () => {
      if (current.result !== expected) return tx.abort();
      try {
        for (const key of optional) {
          if (previous?.[key] === state[key]) continue;
          if (state[key] === undefined) store.delete(key);
          else store.put(state[key],key);
        }
        for (const key of fields) {
          if (!previous || state[key] !== previous[key]) store.put(state[key], key);
        }
        store.put(expected === undefined ? { prepared: revision } : revision, "revision");
      } catch (error) { tx.abort(); reject(error); }
    };
  });
}

export async function readMarketplaceState() {
  return navigator.locks
    ? navigator.locks.request("fitimart.market.init", initializeMarketplace)
    : initializeMarketplace();
}

// The readwrite transaction serializes first draw even when the Web Locks API is absent.
function prepareMarket(db: IDBDatabase) {
  return new Promise<PersistedMarketplaceState | undefined>((resolve, reject) => {
    const tx = db.transaction("state", "readwrite");
    const store = tx.objectStore("state");
    const marker = store.get("revision");
    let candidate: PersistedMarketplaceState | undefined;
    tx.onabort = () => reject(tx.error ?? Error(conflict));
    tx.oncomplete = () => resolve(candidate);
    marker.onsuccess = () => {
      if (marker.result !== undefined) return;
      try {
        const legacy = hasLegacyState();
        candidate = legacy ? legacyState() : createNewWalletMarketplaceState();
        for (const key of [...fields,...optional]) if (candidate[key] !== undefined) store.put(candidate[key], key);
        store.put({ prepared: crypto.randomUUID(), legacy }, "revision");
      } catch (error) { tx.abort(); reject(error); }
    };
  });
}

async function initializeMarketplace() {
  const db = await openMarket();
  try {
    const stored = await snapshot(db);
    if (stored && stored.prepared === undefined) return { db, state: stored.state, revision: stored.revision };
    const candidate = stored ? undefined : await prepareMarket(db);
    const verified = await snapshot(db);
    if (!verified) throw Error("Missing market data.");
    if (!verified.prepared) return { db, state: verified.state, revision: verified.revision };
    const revision = verified.revision;
    const state = candidate ?? ((verified.legacy ?? hasLegacyState()) ? legacyState() : verified.state);
    if (
        [...fields,...optional].some(key => JSON.stringify(verified.state[key]) !== JSON.stringify(state[key]))) {
      throw Error("Migration verification failed. Original retained.");
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("state", "readwrite");
      tx.onabort = () => reject(tx.error ?? Error(conflict));
      tx.oncomplete = () => resolve();
      const store = tx.objectStore("state");
      const marker = store.get("revision");
      marker.onsuccess = () => {
        if (marker.result === revision) return;
        if (marker.result?.prepared !== revision) return tx.abort();
        try { store.put(revision, "revision"); }
        catch (error) { tx.abort(); reject(error); }
      };
    });
    return { db, state: verified.state, revision };
  } catch (error) { db.close(); throw error; }
}

export function exportMarketplaceData(state: PersistedMarketplaceState): ExportBundle {
  return {
    format: "fitimart-marketplace-export",
    schemaVersion: MARKETPLACE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    state,
  };
}

export function importMarketplaceData(raw: string): NormalizedStateResult {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && "state" in parsed &&
        (!("format" in parsed) || parsed.format !== "fitimart-marketplace-export" ||
        !("schemaVersion" in parsed) || parsed.schemaVersion !== 2)) throw Error("Unknown export format");
    const candidate = parsed && typeof parsed === "object" && "state" in parsed
      ? (parsed as Record<string, unknown>).state
      : parsed;
    if (!candidate || typeof candidate !== "object") throw Error("Invalid backup");
    if ("schemaVersion" in candidate && candidate.schemaVersion === 2) {
      const state = validateState(candidate as PersistedMarketplaceState);
      return { state, warnings: [], migrated: false };
    }
    if (!("credits" in candidate)) throw Error("Unknown backup");
    return { state: validatedLegacy(candidate as Record<string, unknown>), migrated: true, warnings: [] };
  } catch {
    return {
      state: { ...createInitialMarketplaceState(), migrationWarnings: ["The selected file is not valid JSON."] },
      warnings: ["The selected file is not valid JSON."],
      migrated: false,
    };
  }
}

export function resetWalletToInitial(state: PersistedMarketplaceState, createdAt: string, random: () => number = Math.random): PersistedMarketplaceState {
  const next = state.economy.initialWealthMode === "random"
    ? (BigInt(randomInitialCreditAtomic(random, state.economy)) * ATOMIC_FACTOR).toString()
    : state.economy.initialCreditAtomic;
  if (next === state.wallet.balanceAtomic) return state;
  return {
    ...state,
    wallet: { initialized: true, balanceAtomic: next },
    economy: { ...state.economy, initialCreditAtomic: next },
    walletAdjustments: [{
      id: `adjustment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      previousAtomic: state.wallet.balanceAtomic,
      nextAtomic: next,
      reason: "INITIAL_CREDIT_RESET",
      createdAt,
    }, ...state.walletAdjustments],
    transactions: [{
      id: `adjustment-tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId: "demo-user",
      productId: "wallet-adjustment",
      quantity: 1,
      amountAtomic: compareAtomic(next, state.wallet.balanceAtomic) >= 0
        ? subtractAtomic(next, state.wallet.balanceAtomic)
        : subtractAtomic(state.wallet.balanceAtomic, next),
      createdAt,
      status: "COMPLETED",
      kind: "ADJUSTMENT",
    }, ...state.transactions],
  };
}
