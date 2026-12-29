import "server-only";
import { cacheLife } from "next/cache";
import { CatalogApiUnavailableError, fetchCatalogProduct, fetchCatalogProducts } from "@/lib/catalog-api";

export async function getCachedCatalogProducts(category?: string, search?: string) {
  "use cache";
  cacheLife("seconds");
  try {
    return await fetchCatalogProducts({ category, search, signal: AbortSignal.timeout(8_000) });
  } catch (error) {
    if (process.env.AGRI_ONE_ALLOW_CATALOG_BUILD_FALLBACK === "1" && error instanceof CatalogApiUnavailableError) return undefined;
    throw error;
  }
}

export async function getCachedCatalogProduct(slug: string) {
  "use cache";
  cacheLife("seconds");
  try {
    return await fetchCatalogProduct(slug, AbortSignal.timeout(8_000));
  } catch (error) {
    if (process.env.AGRI_ONE_ALLOW_CATALOG_BUILD_FALLBACK === "1" && error instanceof CatalogApiUnavailableError) return undefined;
    throw error;
  }
}
