import { Suspense } from "react";
import type { Metadata } from "next";
import { ProductDetailsPage } from "@/components/AgriSite";
import { ProductDetailsSkeleton } from "@/components/MarketplaceSkeleton";
import { getCachedCatalogProduct } from "@/lib/server-catalog";

type ProductPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getCachedCatalogProduct(slug);
  if (product) {
    const description = product.description || `${product.name} from the Agri-One agriculture marketplace.`;
    return {
      title: `${product.name} | Agri-One`,
      description,
      openGraph: { title: `${product.name} | Agri-One`, description, images: product.images?.[0] ? [product.images[0]] : undefined },
    };
  }
  return { title: "Product unavailable | Agri-One", description: "Browse agricultural products from Agri-One." };
}

async function ProductDetails({ params }: ProductPageProps) {
  const { slug } = await params;
  const initialProduct = await getCachedCatalogProduct(slug);
  return <ProductDetailsPage slug={slug} initialProduct={initialProduct} />;
}

export default function Page({ params }: ProductPageProps) {
  return (
    <Suspense
      fallback={
        <main className="agri-container agri-details-page">
          <div className="agri-breadcrumb">Home › Products › Loading product</div>
          <ProductDetailsSkeleton />
        </main>
      }
    >
      <ProductDetails params={params} />
    </Suspense>
  );
}
