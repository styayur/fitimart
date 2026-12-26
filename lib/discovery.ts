import type { Product } from "../types/marketplace.ts";
import { draw } from "./value.ts";
import { filterAndSortProducts } from "./search.ts";

export function discover(
  items: Product[],
  sort: string,
  interests: string[],
  seed: string,
) {
  const saved = new Set(interests);
  const known = items.filter((p) => saved.has(p.id));
  const types = new Set(known.map((p) => p.type));
  const tags = new Set(known.flatMap((p) => p.tags));
  const score = (p: Product) => {
    switch (sort) {
      case "shuffle":
        return draw(seed, p.id);
      case "unexplored":
        return Number(!types.has(p.type));
      case "relevance":
        return known.length < 2
          ? 0
          : p.tags.filter((t) => tags.has(t)).length +
              Number(types.has(p.type));
      case "imported":
        return p.origin.kind === "RSS" ? Date.parse(p.origin.fetchedAt) : 0;
      default:
        return 0;
    }
  };
  if (
    ["shuffle", "unexplored", "relevance", "imported", "neutral"].includes(sort)
  ) {
    return items
      .map((p) => ({ p, score: score(p) }))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.p);
  }
  return filterAndSortProducts(items, { sort });
}
