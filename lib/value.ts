import { toAtomicBigInt } from "./money.ts";

export const modes = [
  "fixed",
  "random",
  "uniform",
  "zero",
  "scarcity",
  "popularity",
  "reverse",
  "custom",
] as const;
export type Rule = {
  mode: (typeof modes)[number];
  seed: string;
  uniformAtomic: string;
  percent: number;
};
export const defaultRule: Rule = {
  mode: "fixed",
  seed: "agora",
  uniformAtomic: "1000000",
  percent: 100,
};

export function validRule(r: Rule) {
  return (
    !!r &&
    Object.keys(r).length === 4 &&
    modes.includes(r.mode) &&
    typeof r.seed === "string" &&
    !!r.seed.trim() &&
    r.seed.length <= 80 &&
    typeof r.uniformAtomic === "string" &&
    /^(0|[1-9]\d{0,29})$/.test(r.uniformAtomic) &&
    Number.isInteger(r.percent) &&
    r.percent >= 0 &&
    r.percent <= 1000
  );
}

// Stable per-item draws. Inserting a feed item cannot change unrelated quotes.
export function draw(seed: string, id: string) {
  let h = 2166136261;
  for (const char of JSON.stringify([seed, id]))
    h = Math.imul(h ^ char.codePointAt(0)!, 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}

export function quote(item: { id: string; priceAtomic: string }, rule: Rule) {
  if (!validRule(rule)) throw Error("Invalid pricing rule");
  const base = toAtomicBigInt(item.priceAtomic);
  const scale = (percent: number) =>
    ((base * BigInt(percent)) / 100n).toString();
  const heat = draw(rule.seed, "heat:" + item.id) % 101;
  switch (rule.mode) {
    case "fixed":
      return item.priceAtomic;
    case "zero":
      return "0";
    case "uniform":
      return rule.uniformAtomic;
    case "random":
      return scale(25 + (draw(rule.seed, item.id) % 176));
    case "scarcity":
      return scale(100 + (draw(rule.seed, "rare:" + item.id) % 201));
    case "popularity":
      return scale(50 + heat);
    case "reverse":
      return scale(150 - heat);
    case "custom":
      return scale(rule.percent);
  }
}
