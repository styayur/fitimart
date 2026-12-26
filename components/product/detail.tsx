"use client";
import Link from "next/link";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { ProductCard } from "./product-card";
import { ProductActions } from "./product-actions";
import { CoverEditor } from "./cover-editor";
import { Cover } from "./cover";
import { TranslatableText } from "@/components/feed/translatable-text";
import { recommendProducts } from "@/lib/recommendations";
import type { Product } from "@/types/marketplace";

export function ProductDetail({ item }: { item: Product }) {
  const { products, world } = useMarketplace();
  const { language } = useLanguage();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const p = products.find((x) => x.id === item.id) ?? item;
  const related = recommendProducts(p, products).slice(0, 5);
  const zh = language === "zh" && p.edition;
  return (
    <div className="container ax-page">
      <Link className="button" href="/marketplace">
        ← {c("Market", "市场")}
      </Link>
      <section className="ax-detail">
        <Cover product={p} />
        <div>
          <small>
            {p.provider} · {p.edition?.medium ?? p.type}
          </small>
          <h1>{zh ? zh.titleZh : p.name}</h1>
          {zh ? (
            <p>{zh.descriptionZh}</p>
          ) : (
            <TranslatableText text={p.description} sourceLanguage="en" />
          )}
          <ProductActions product={p} />
        </div>
      </section>
      <details>
        <summary>
          {c("Source, specifications & pricing", "来源、规格与定价")}
        </summary>
        <p>
          {p.origin.kind === "CURATED" && p.origin.label} · {p.createdAt} ·{" "}
          {p.version} {p.availability}
        </p>
        <p>{p.capabilities.join(" · ")}</p>
        {p.endpoint && (
          <p>
            {p.endpoint} · {p.authModel} · {p.sdks?.join(", ")}
          </p>
        )}
        <p>
          {p.covers?.map((a) => a.source + " · " + a.license).join(", ") ??
            c(
              "Original procedural print · Fitimart",
              "原创程序化版画 · Fitimart",
            )}
        </p>
        <CoverEditor product={p}/>
        <Link className="button" href="/worlds">
          {c("Simulated pricing", "模拟定价")} · {world.rule.mode}
        </Link>
      </details>
      {!!related.length && (
        <section>
          <h2>{c("More to explore", "继续探索")}</h2>
          <div className="print-grid">
            {related.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
