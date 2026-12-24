import type { Product, Transaction } from "@/types/marketplace";
import { compareAtomic } from "../money.ts";
import type { ReadStatusMap } from "./read-status.ts";

export type LibrarySort =
  | "collected-newest"
  | "collected-oldest"
  | "published-newest"
  | "name"
  | "price-low"
  | "price-high";

export type ReadFilter = "ALL" | "READ" | "UNREAD";
export type OwnershipFilter = "ALL" | "OWNED" | "UNOWNED";

export interface LibraryFilters {
  query?: string;
  /** "ALL" | "CURATED" | "USER" | `feed:${feedUrl}` */
  source?: string;
  type?: string;
  favoriteOnly?: boolean;
  read?: ReadFilter;
  ownership?: OwnershipFilter;
  /** Only items published within the window; items with an unknown date are kept. */
  withinDays?: number | null;
  sort?: LibrarySort;
}

export interface LibraryEntry {
  product: Product;
  owned: boolean;
  favorite: boolean;
  read: boolean;
  /** Earliest completed purchase; undefined for items never bought. */
  collectedAt?: string;
  receipt?: Transaction;
  publishedAt?: string;
  sourceValue: string;
}

export function entryPublishedAt(product: Product): string | undefined {
  return product.origin.kind === "RSS"
    ? product.origin.publishedAt ?? product.origin.fetchedAt
    : product.createdAt;
}

export function entrySourceValue(product: Product): string {
  if (product.origin.kind === "RSS") return `feed:${product.origin.feedUrl}`;
  return product.origin.kind;
}

export function buildLibraryEntries(options: {
  products: Product[];
  transactions: Transaction[];
  libraryProductIds: string[];
  favoriteProductIds: string[];
  readStatus: ReadStatusMap;
}): LibraryEntry[] {
  const librarySet = new Set(options.libraryProductIds);
  const favoriteSet = new Set(options.favoriteProductIds);
  const purchases = new Map<string, Transaction>();
  const sortedTransactions = [...options.transactions].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  for (const transaction of sortedTransactions) {
    if (
      transaction.kind === "PURCHASE" &&
      transaction.status === "COMPLETED" &&
      !purchases.has(transaction.productId)
    ) {
      purchases.set(transaction.productId, transaction);
    }
  }
  return options.products.map((product) => {
    const receipt = purchases.get(product.id);
    return {
      product,
      owned: librarySet.has(product.id),
      favorite: favoriteSet.has(product.id),
      read: options.readStatus[product.id] === true,
      collectedAt: receipt?.createdAt,
      receipt,
      publishedAt: entryPublishedAt(product),
      sourceValue: entrySourceValue(product),
    };
  });
}

function timeValue(value: string | undefined): number {
  if (!value) return Number.NaN;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : Number.NaN;
}

export function sortLibraryEntries(
  entries: LibraryEntry[],
  sort: LibrarySort = "collected-newest",
): LibraryEntry[] {
  return [...entries].sort((a, b) => {
    switch (sort) {
      case "collected-oldest": {
        const ta = timeValue(a.collectedAt);
        const tb = timeValue(b.collectedAt);
        if (Number.isFinite(ta) && Number.isFinite(tb)) return ta - tb;
        if (Number.isFinite(ta)) return -1;
        if (Number.isFinite(tb)) return 1;
        return a.product.name.localeCompare(b.product.name);
      }
      case "published-newest": {
        const ta = timeValue(a.publishedAt);
        const tb = timeValue(b.publishedAt);
        if (Number.isFinite(ta) && Number.isFinite(tb)) return tb - ta;
        if (Number.isFinite(ta)) return -1;
        if (Number.isFinite(tb)) return 1;
        return a.product.name.localeCompare(b.product.name);
      }
      case "name":
        return a.product.name.localeCompare(b.product.name);
      case "price-low":
        return compareAtomic(a.product.priceAtomic, b.product.priceAtomic);
      case "price-high":
        return compareAtomic(b.product.priceAtomic, a.product.priceAtomic);
      case "collected-newest":
      default: {
        const ta = timeValue(a.collectedAt);
        const tb = timeValue(b.collectedAt);
        if (Number.isFinite(ta) && Number.isFinite(tb)) return tb - ta;
        if (Number.isFinite(ta)) return -1;
        if (Number.isFinite(tb)) return 1;
        return a.product.name.localeCompare(b.product.name);
      }
    }
  });
}

export function filterLibraryEntries(
  entries: LibraryEntry[],
  filters: LibraryFilters,
  now: Date = new Date(),
): LibraryEntry[] {
  const query = filters.query?.trim().toLowerCase() ?? "";
  const withinDays = filters.withinDays ?? null;
  const cutoff = withinDays && withinDays > 0 ? now.getTime() - withinDays * 86_400_000 : null;
  const filtered = entries.filter((entry) => {
    const product = entry.product;
    const matchesQuery =
      !query ||
      [product.name, product.provider, product.tagline, product.description, ...product.tags]
        .join(" ")
        .toLowerCase()
        .includes(query);
    const matchesSource =
      !filters.source || filters.source === "ALL" || entry.sourceValue === filters.source;
    const matchesType =
      !filters.type || filters.type === "ALL" || product.type === filters.type;
    const matchesFavorite = !filters.favoriteOnly || entry.favorite;
    const matchesRead =
      !filters.read ||
      filters.read === "ALL" ||
      (filters.read === "READ" ? entry.read : !entry.read);
    const matchesOwnership =
      !filters.ownership ||
      filters.ownership === "ALL" ||
      (filters.ownership === "OWNED" ? entry.owned : !entry.owned);
    let matchesWindow = true;
    if (cutoff !== null) {
      const published = timeValue(entry.publishedAt);
      matchesWindow = Number.isFinite(published) ? published >= cutoff : true;
    }
    return (
      matchesQuery &&
      matchesSource &&
      matchesType &&
      matchesFavorite &&
      matchesRead &&
      matchesOwnership &&
      matchesWindow
    );
  });
  return sortLibraryEntries(filtered, filters.sort);
}

/** Distinct source values present in entries, curated first, then feeds by URL for stable ordering. */
export function librarySourceValues(entries: LibraryEntry[]): string[] {
  const values = new Set(entries.map((entry) => entry.sourceValue));
  const ordered: string[] = [];
  for (const value of ["CURATED", "USER"]) {
    if (values.has(value)) ordered.push(value);
  }
  for (const value of [...values].sort()) {
    if (value.startsWith("feed:")) ordered.push(value);
  }
  return ordered;
}