import { ProductDetail } from "@/components/product/detail";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { productMap, productSlugMap, products } from "@/data/products";

type PageProps = { params: Promise<{ id: string }> };

function getProduct(id: string) {
  return productSlugMap.get(id) ?? productMap.get(id);
}

export async function generateStaticParams() {
  return products.map((product) => ({ id: product.slug }));
}
export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params;
  const product = getProduct(id);
  return product
    ? { title: product.name, description: product.tagline }
    : { title: "Product not found" };
}

export default async function ProductDetailPage({ params }: PageProps) {
  const { id } = await params;
  const product = getProduct(id);
  if (!product || product.status !== "NOW") notFound();
  return <ProductDetail item={product} />;
}
