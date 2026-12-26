"use client";

import Link from "next/link";
import { productHref } from "@/lib/links";
import { ArrowUpRight, Check, Plus, Rss } from "lucide-react";
import { FavoriteButton } from "@/components/product/favorite-button";
import { ProductIcon } from "@/components/product/product-icon";
import { useLanguage } from "@/components/providers/language-provider";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import { formatDateTime, formatExactMoney as formatMoney } from "@/lib/format";
import type { Product } from "@/types/marketplace";

import { Cover } from "./cover";

export function ProductCard({
  product,
}: {
  product: Product;
  featured?: boolean;
  relatedSources?: number;
}) {
  const {
    products,
    cartProductIds,
    libraryProductIds,
    addToCart,
    hydrated,
    economy,
  } = useMarketplace();
  const { language } = useLanguage();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const p =
    product.origin.kind === "CURATED" && product.status === "NOW"
      ? (products.find((x) => x.id === product.id) ?? product)
      : product;
  const inBag = cartProductIds.includes(p.id);
  const future = p.status === "FUTURE";
  const title = language === "zh" && p.edition ? p.edition.titleZh : p.name;
  return (
    <article className="shop-product print-card">
      <div className="print-top">
        <Link href={productHref(p)} tabIndex={-1} aria-label={title}>
          <Cover product={p} />
        </Link>
        <FavoriteButton productId={p.id} />
      </div>
      <div className="print-body">
        <h3>
          <Link href={productHref(p)} title={title}>
            {title}
          </Link>
        </h3>
        <small title={p.provider}>
          {p.provider}{" "}
          {libraryProductIds.includes(p.id) && " · " + c("Purchased", "已购")}
        </small>
        <div className="print-price">
          <strong>
            {future
              ? c("Future concept", "未来概念")
              : formatMoney(p.priceAtomic, economy, language)}
          </strong>
          {!future && (
            <button
              className="quick-add"
              disabled={!hydrated || inBag}
              onClick={() => addToCart(p.id)}
              aria-label={
                inBag
                  ? c(title + " in bag", title + " 已在购物袋")
                  : c("Add " + title + " to bag", "将 " + title + " 加入购物袋")
              }
            >
              {inBag ? <Check size={17} /> : <Plus size={18} />}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid-products">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export function CompactProductRow({
  product,
  relatedSources,
}: {
  product: Product;
  relatedSources?: number;
}) {
  const future = product.status === "FUTURE";
  const href = productHref(product);
  const { language, t } = useLanguage();
  const {
    addToCart,
    cartProductIds,
    libraryProductIds,
    favoriteProductIds,
    hydrated,
    economy,
  } = useMarketplace();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const inCart = cartProductIds.includes(product.id);
  const owned = libraryProductIds.includes(product.id);
  const favorited = favoriteProductIds.includes(product.id);
  const published =
    product.origin.kind === "RSS" ? product.origin.publishedAt : undefined;
  const originLabel =
    product.origin.kind === "RSS"
      ? t("product.rssOrigin")
      : product.origin.kind === "USER"
        ? t("product.userOrigin")
        : t("product.curatedOrigin");
  return (
    <li className="compact-row">
      <ProductIcon name={product.icon} size={20} />
      <div className="compact-row-main">
        <Link href={href}>
          <strong>{product.name}</strong> <ArrowUpRight size={12} />
        </Link>
        <small>
          {product.provider} · {product.type} · {originLabel}
          {published
            ? ` · ${formatDateTime(published, language === "zh" ? "zh" : "en")}`
            : ""}
        </small>
      </div>
      {relatedSources ? (
        <span className="compact-row-related">
          <Rss size={10} /> ×{relatedSources + 1}
        </span>
      ) : null}
      {owned ? (
        <span className="badge badge-live">{c("Owned", "已收藏")}</span>
      ) : null}
      {future ? (
        <span className="badge badge-future">
          {c("Future concept", "未来概念")}
        </span>
      ) : null}
      <FavoriteButton
        productId={product.id}
        label={false}
        className={favorited ? "favorited" : ""}
      />
      {future ? (
        <Link
          className="quick-add compact-quick-add"
          href={href}
          aria-label={c(`Explore ${product.name}`, `了解 ${product.name}`)}
        >
          <ArrowUpRight size={16} />
        </Link>
      ) : (
        <button
          className="quick-add compact-quick-add"
          data-added={inCart}
          type="button"
          disabled={!hydrated || inCart}
          onClick={() => addToCart(product.id)}
          aria-label={
            inCart
              ? c(`${product.name} in bag`, `${product.name} 已在购物袋`)
              : c(`Add ${product.name} to bag`, `将 ${product.name} 加入购物袋`)
          }
        >
          {inCart ? <Check size={15} /> : <Plus size={16} />}
        </button>
      )}
      <span className="compact-row-price">
        {future
          ? c("Imagine", "想象中")
          : formatMoney(product.priceAtomic, economy, language)}
      </span>
    </li>
  );
}
