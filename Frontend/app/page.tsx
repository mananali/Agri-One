import "./banner-overlay.css";
import { Suspense } from "react";
import { MarketplaceHome } from "@/components/AgriSite";
import { MarketplaceHomeSkeleton } from "@/components/MarketplaceSkeleton";
import { getCachedCatalogProducts } from "@/lib/server-catalog";

async function HomeContent() {
  const initialProducts = await getCachedCatalogProducts();
  return <MarketplaceHome initialProducts={initialProducts} />;
}

export default function Page() {
  return <Suspense fallback={<MarketplaceHomeSkeleton />}><HomeContent /></Suspense>;
}
import "./banner-overlay.css";
