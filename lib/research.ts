import { draw, quote, validRule, defaultRule, type Rule } from "./value.ts";
import type { Product } from "../types/marketplace.ts";

export type Scenario = {
  version: 1;
  rule: Rule;
  wealthAtomic: string;
  hideSource: boolean;
  order: "neutral" | "random" | "ascending";
  limit: number;
};
export const control: Scenario = {
  version: 1,
  rule: defaultRule,
  wealthAtomic: "1000000000",
  hideSource: false,
  order: "neutral",
  limit: 3,
};
export type Snapshot = Pick<
  Product,
  "id" | "name" | "provider" | "type" | "priceAtomic"
>[];
export type Choice = { kind: "choose" | "remove"; id: string };
export type Study = {
  session: string;
  provenance: "synthetic" | "simulation" | "participant";
  scenario: Scenario;
  snapshot: Snapshot;
  events?: Choice[];
};

export function conditions(s: Scenario) {
  const changes: Record<string, unknown> = {};
  for (const k of ["wealthAtomic", "hideSource", "order", "limit"] as const)
    if (s[k] !== control[k]) changes[k] = s[k];
  for (const k of ["mode", "seed", "percent", "uniformAtomic"] as const)
    if (s.rule[k] !== control.rule[k]) changes["rule." + k] = s.rule[k];
  return changes;
}

// Deliberately project, never serialize whole products, source URLs or profile fields.
export function snapshot(items: Snapshot): Snapshot {
  return items.map(({ id, name, provider, type, priceAtomic }) => ({
    id,
    name,
    provider,
    type,
    priceAtomic,
  }));
}

export function replay(study: Study, events = study.events ?? []) {
  const { scenario: s, snapshot: items } = study;
  const atomic = (v: string) =>
    typeof v === "string" && /^(0|[1-9]\d{0,35})$/.test(v);
  const string = (v: string) =>
    typeof v === "string" && v.length > 0 && v.length <= 8192;
  if (
    !string(study.session) ||
    !["synthetic", "simulation", "participant"].includes(study.provenance) ||
    s.version !== 1 ||
    Object.keys(s).length !== 6 ||
    !validRule(s.rule) ||
    !atomic(s.wealthAtomic) ||
    typeof s.hideSource !== "boolean" ||
    !Number.isSafeInteger(s.limit) ||
    s.limit < 1 ||
    s.limit > 120 ||
    !["neutral", "random", "ascending"].includes(s.order) ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 120 ||
    new Set(items.map((p) => p.id)).size !== items.length ||
    items.some(
      (p) =>
        ![p.id, p.name, p.provider, p.type].every(string) ||
        !atomic(p.priceAtomic),
    ) ||
    !Array.isArray(events) ||
    events.length > 10000
  )
    throw Error("Invalid scenario or snapshot");
  const catalog = snapshot(items).map((p) => ({
    ...p,
    priceAtomic: quote(p, s.rule),
  }));
  if (s.order === "random")
    catalog.sort((a, b) => draw(s.rule.seed, a.id) - draw(s.rule.seed, b.id));
  if (s.order === "ascending")
    catalog.sort((a, b) =>
      BigInt(a.priceAtomic) < BigInt(b.priceAtomic)
        ? -1
        : BigInt(a.priceAtomic) > BigInt(b.priceAtomic)
          ? 1
          : 0,
    );
  const prices = new Map(catalog.map((p) => [p.id, BigInt(p.priceAtomic)]));
  const chosen = new Set<string>();
  let balance = BigInt(s.wealthAtomic);
  for (const e of events) {
    const amount = prices.get(e.id);
    if (amount === undefined) throw Error("Unknown item");
    if (
      e.kind === "choose" &&
      !chosen.has(e.id) &&
      chosen.size < s.limit &&
      amount <= balance
    ) {
      chosen.add(e.id);
      balance -= amount;
    } else if (e.kind === "remove" && chosen.delete(e.id)) balance += amount;
    else throw Error("Invalid selection");
  }
  return {
    catalog,
    chosen: [...chosen],
    balanceAtomic: balance.toString(),
    changes: conditions(s),
  };
}

export function csv(study: Study) {
  const result = replay(study);
  const cell = (text: string) =>
    '"' +
    (/^[\s]*[=+@-]/.test(text) ? "'" : "") +
    text.replaceAll('"', '""') +
    '"';
  const rows = result.catalog.map((p, i) => [
    study.session,
    study.provenance,
    String(i + 1),
    p.id,
    p.priceAtomic,
    result.chosen.includes(p.id) ? "1" : "0",
    result.balanceAtomic,
    JSON.stringify(study.scenario),
  ]);
  return [
    "session,provenance,position,id,price_atomic,selected,balance_atomic,scenario",
    ...rows.map((row) => row.map(cell).join(",")),
  ].join("\r\n");
}
