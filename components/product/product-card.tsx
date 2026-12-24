"use client";

import Link from "next/link";
import { productHref } from "@/lib/links";
import { ArrowUpRight, Check, Plus, Rss } from "lucide-react";
import { FavoriteButton } from "@/components/product/favorite-button";
import { ProductIcon } from "@/components/product/product-icon";
import { useLanguage } from "@/components/providers/language-provider";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Product } from "@/types/marketplace";


export function ProductCard({ product, relatedSources }: { product: Product; featured?: boolean; relatedSources?: number }) {
  const future = product.status === "FUTURE";
  const href = productHref(product);
  const { language, t } = useLanguage();
  const { addToCart, cartProductIds, hydrated, economy } = useMarketplace();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const inCart = cartProductIds.includes(product.id);
  const tone = product.origin.kind === "RSS" ? "peach" : product.tags.includes("models") ? "mint" : product.tags.includes("code") ? "blue" : product.tags.includes("data") ? "peach" : "lavender";
  const originLabel = product.origin.kind === "RSS" ? t("product.rssOrigin") : product.origin.kind === "USER" ? t("product.userOrigin") : t("product.curatedOrigin");
  return (
    <article className={`shop-product ${future ? "shop-product-future" : ""}`}>
      <div className={`product-stage stage-${tone}`}>
        <Link href={href} tabIndex={-1} aria-hidden="true" className="product-stage-link">
          <span className="stage-ring" />
          <ProductIcon name={product.icon} size={36} large future={future} />
          <span className="stage-word">
            {product.type === "API" ? c("Capability pass", "能力通行证") : `${product.type.toLowerCase()} collection`}
          </span>
        </Link>
        <span className={`badge ${future ? "badge-future" : product.origin.kind === "RSS" ? "badge-warning" : "badge-live"}`}>
          {future ? c("Future concept", "未来概念") : product.origin.kind === "RSS" ? <><Rss size={10} /> {c("Feed item", "订阅内容")}</> : c("Available to collect", "可收藏")}
        </span>
        <FavoriteButton productId={product.id} />
      </div>
      <div className="shop-product-body">
        <div className="product-maker">
          {product.provider}
          <span>{product.type}</span>
        </div>
        <h3><Link href={href}>{product.name} <ArrowUpRight size={15} /></Link></h3>
        <p>{product.tagline}</p>
        <div className="product-tagline">
          {product.tags.slice(0, 2).map((tag) => <span key={tag}>{tag}</span>)}
        </div>
        <p className="product-origin-label">{originLabel}</p>
        {relatedSources ? (
          <p className="product-related-note">{c(
            `Also carried by ${relatedSources} other subscribed source${relatedSources === 1 ? "" : "s"}; each keeps its own provenance.`,
            `另有 ${relatedSources} 个订阅源收录了同一内容，各自保留来源信息。`,
          )}</p>
        ) : null}
        <div className="shop-product-bottom">
          <div className="token-price">
            <strong>{future ? c("Imagine", "想象中") : formatMoney(product.priceAtomic, economy, language)}</strong>
            <small>{future ? c("Not implemented", "尚未实现") : c("simulated content pass", "模拟内容通行证")}</small>
          </div>
          {future ? (
            <Link className="quick-add" href={href} aria-label={c(`Explore ${product.name}`, `了解 ${product.name}`)}>
              <ArrowUpRight size={18} />
            </Link>
          ) : (
            <button
              className="quick-add"
              data-added={inCart}
              type="button"
              disabled={!hydrated || inCart}
              onClick={() => addToCart(product.id)}
              aria-label={inCart ? c(`${product.name} in bag`, `${product.name} 已在购物袋`) : c(`Add ${product.name} to bag`, `将 ${product.name} 加入购物袋`)}
            >
              {inCart ? <Check size={18} /> : <Plus size={19} />}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return <div className="grid-products">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div>;
}

export function CompactProductRow({ product, relatedSources }: { product: Product; relatedSources?: number }) {
  const future = product.status === "FUTURE";
  const href = productHref(product);
  const { language, t } = useLanguage();
  const { addToCart, cartProductIds, libraryProductIds, favoriteProductIds, hydrated, economy } = useMarketplace();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const inCart = cartProductIds.includes(product.id);
  const owned = libraryProductIds.includes(product.id);
  const favorited = favoriteProductIds.includes(product.id);
  const published = product.origin.kind === "RSS" ? product.origin.publishedAt : undefined;
  const originLabel = product.origin.kind === "RSS" ? t("product.rssOrigin") : product.origin.kind === "USER" ? t("product.userOrigin") : t("product.curatedOrigin");
  return (
    <li className="compact-row">
      <ProductIcon name={product.icon} size={20} />
      <div className="compact-row-main">
        <Link href={href}>
          <strong>{product.name}</strong> <ArrowUpRight size={12} />
        </Link>
        <small>
          {product.provider} · {product.type} · {originLabel}
          {published ? ` · ${formatDateTime(published, language === "zh" ? "zh" : "en")}` : ""}
        </small>
      </div>
      {relatedSources ? (
        <span className="compact-row-related">
          <Rss size={10} /> ×{relatedSources + 1}
        </span>
      ) : null}
      {owned ? <span className="badge badge-live">{c("Owned", "已收藏")}</span> : null}
      {future ? <span className="badge badge-future">{c("Future concept", "未来概念")}</span> : null}
      <FavoriteButton productId={product.id} label={false} className={favorited ? "favorited" : ""} />
      {future ? (
        <Link className="quick-add compact-quick-add" href={href} aria-label={c(`Explore ${product.name}`, `了解 ${product.name}`)}>
          <ArrowUpRight size={16} />
        </Link>
      ) : (
        <button
          className="quick-add compact-quick-add"
          data-added={inCart}
          type="button"
          disabled={!hydrated || inCart}
          onClick={() => addToCart(product.id)}
          aria-label={inCart ? c(`${product.name} in bag`, `${product.name} 已在购物袋`) : c(`Add ${product.name} to bag`, `将 ${product.name} 加入购物袋`)}
        >
          {inCart ? <Check size={15} /> : <Plus size={16} />}
        </button>
      )}
      <span className="compact-row-price">
        {future ? c("Imagine", "想象中") : formatMoney(product.priceAtomic, economy, language)}
      </span>
    </li>
  );
}
