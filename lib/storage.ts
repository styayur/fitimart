import type {
  Concept,
  ExportBundle,
  MarketOrder,
  PersistedMarketplaceState,
  Transaction,
  WalletTopUp,
} from "@/types/marketplace";
import type { AtomicAmount } from "@/types/economy";
import {
  ATOMIC_FACTOR,
  DEFAULT_INITIAL_CREDIT_ATOMIC,
  addAtomic,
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
    initialCreditAtomic: initialWealthMode === "random" ? balanceAtomic : initialCreditAtomic,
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
const conflict = "Market changed in another tab. Reload before trying again.";

function validateState(state: PersistedMarketplaceState) {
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
  const result = normalizeMarketplaceState(value);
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
  return new Promise<{ state: PersistedMarketplaceState; revision: string; prepared?: string } | null>((resolve, reject) => {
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
        resolve({ state: validateState(state), revision, prepared: marker?.prepared });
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
        for (const key of fields) {
          if (!previous || state[key] !== previous[key]) store.put(state[key], key);
        }
        store.put(expected === undefined ? { prepared: revision } : revision, "revision");
      } catch (error) { tx.abort(); reject(error); }
    };
  });
}

export async function readMarketplaceState() {
  return navigator.locks.request("fitimart.market.init", initializeMarketplace);
}

async function initializeMarketplace() {
  const db = await openMarket();
  try {
    const stored = await snapshot(db);
    if (stored && stored.prepared === undefined) return { db, state: stored.state, revision: stored.revision };
    const state = stored || hasLegacyState() ? legacyState() : createNewWalletMarketplaceState();
    const revision = stored?.revision ?? crypto.randomUUID();
    // An object revision is unreadable to v1 clients until independent verification.
    if (!stored) await writeMarketplaceState(db, undefined, undefined, state, revision);
    const verified = await snapshot(db);
    if (!verified || verified.prepared !== revision ||
        fields.some(key => JSON.stringify(verified.state[key]) !== JSON.stringify(state[key]))) {
      throw Error("Migration verification failed. Original retained.");
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("state", "readwrite");
      tx.onabort = () => reject(tx.error ?? Error(conflict));
      tx.oncomplete = () => resolve();
      const store = tx.objectStore("state");
      const marker = store.get("revision");
      marker.onsuccess = () => {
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
    const candidate = parsed && typeof parsed === "object" && "state" in parsed
      ? (parsed as Record<string, unknown>).state
      : parsed;
    if (!candidate || typeof candidate !== "object") throw Error("Invalid backup");
    if ("schemaVersion" in candidate && candidate.schemaVersion === 2) {
      const state = validateState(candidate as PersistedMarketplaceState);
      return { state, warnings: [], migrated: false };
    }
    if (!("credits" in candidate)) throw Error("Unknown backup");
    return normalizeMarketplaceState(candidate);
  } catch {
    return {
      state: { ...createInitialMarketplaceState(), migrationWarnings: ["The selected file is not valid JSON."] },
      warnings: ["The selected file is not valid JSON."],
      migrated: false,
    };
  }
}

export function resetWalletToInitial(state: PersistedMarketplaceState, createdAt: string, random: () => number = Math.random): PersistedMarketplaceState {
  const next = state.economy.initialWealthMode === "random" ? randomInitialCreditAtomic(random) : state.economy.initialCreditAtomic;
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
      amountAtomic: next >= state.wallet.balanceAtomic
        ? subtractAtomic(next, state.wallet.balanceAtomic)
        : subtractAtomic(state.wallet.balanceAtomic, next),
      createdAt,
      status: "COMPLETED",
      kind: "ADJUSTMENT",
    }, ...state.transactions],
  };
}
