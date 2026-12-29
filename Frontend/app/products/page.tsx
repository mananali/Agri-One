import { Suspense } from "react";
import type { Metadata } from "next";
import { ProductsListingPage } from "@/components/AgriSite";
import { ProductGridSkeleton } from "@/components/MarketplaceSkeleton";
import { getCachedCatalogProducts } from "@/lib/server-catalog";

export const metadata: Metadata = {
  title: "Agricultural Products | Agri-One",
  description: "Browse live agricultural products, compare pack sizes and find trusted farm supplies from Agri-One.",
};

type ProductsPageProps = {
  searchParams: Promise<{ category?: string; search?: string }>;
};

async function ProductResults({ searchParams }: ProductsPageProps) {
  const params = await searchParams;
  const initialProducts = await getCachedCatalogProducts(params.category, params.search);
  return (
    <ProductsListingPage
      initialCategory={params.category}
      initialSearch={params.search}
      initialProducts={initialProducts}
    />
  );
}

export default function Page({ searchParams }: ProductsPageProps) {
  return (
    <Suspense
      fallback={
        <main className="agri-container agri-listing-page">
          <div className="agri-page-banner banner-products">
            <div>
              <span>AGRI-ONE MARKETPLACE</span>
              <h1>Our Products</h1>
              <p>Premium quality agricultural products for every farm</p>
            </div>
          </div>
          <ProductGridSkeleton />
        </main>
      }
    >
      <ProductResults searchParams={searchParams} />
    </Suspense>
  );
}
