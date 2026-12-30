import "server-only";
import { cacheLife } from "next/cache";
import { CatalogApiUnavailableError, fetchCatalogProduct, fetchCatalogProducts } from "@/lib/catalog-api";

export async function getCachedCatalogProducts(category?: string, search?: string) {
  "use cache";
  cacheLife("seconds");
  try {
    return await fetchCatalogProducts({ category, search, signal: AbortSignal.timeout(8_000) });
  } catch (error) {
    // The catalogue is an external service. Its temporary network/5xx failures
    // should leave the storefront shell available instead of failing the route.
    if (error instanceof CatalogApiUnavailableError) return undefined;
    throw error;
  }
}

export async function getCachedCatalogProduct(slug: string) {
  "use cache";
  cacheLife("seconds");
  try {
    return await fetchCatalogProduct(slug, AbortSignal.timeout(8_000));
  } catch (error) {
    if (error instanceof CatalogApiUnavailableError) return undefined;
    throw error;
  }
}
