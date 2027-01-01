"use client";

import { useQuery } from "@tanstack/react-query";
import {
  fetchCatalogBrands,
  fetchCatalogCategories,
  fetchCatalogDeliveryPricing,
  fetchCatalogHomeCategoryImages,
  fetchCatalogHomeOfferPosters,
  fetchCatalogHomepageHeroBannerOverrides,
  fetchCatalogHomeProductSections,
  fetchCatalogHomeTopSelling,
  fetchCatalogProduct,
  fetchCatalogProducts,
  fetchCatalogPromotions,
  type CatalogHomeTopSelling,
} from "@/lib/catalog-api";
import type { MarketplaceProduct } from "@/lib/agri-data";

const publicCatalog = ["public-catalog"] as const;

export const catalogQueryKeys = {
  products: (category?: string, search?: string) => [...publicCatalog, "products", category ?? null, search?.trim() ?? ""] as const,
  product: (slug: string) => [...publicCatalog, "product", slug] as const,
  categories: [...publicCatalog, "categories"] as const,
  deliveryPricing: [...publicCatalog, "delivery-pricing"] as const,
  brands: [...publicCatalog, "brands"] as const,
  promotions: [...publicCatalog, "promotions"] as const,
  homeCategoryImages: [...publicCatalog, "home-category-images"] as const,
  homePosters: [...publicCatalog, "home-posters"] as const,
  heroOverrides: [...publicCatalog, "hero-overrides"] as const,
  homeSections: [...publicCatalog, "home-sections"] as const,
  topSelling: [...publicCatalog, "top-selling"] as const,
};

const refreshInterval = 120_000;
const catalogRefreshOptions = { staleTime: refreshInterval, refetchInterval: refreshInterval };

export function useCatalogProductsQuery(options: {
  category?: string;
  search?: string;
  onProgress?: (products: MarketplaceProduct[]) => void;
  initialData?: MarketplaceProduct[];
}) {
  const category = options.category;
  const search = options.search?.trim() ?? "";
  return useQuery({
    queryKey: catalogQueryKeys.products(category, search),
    queryFn: ({ signal }) => fetchCatalogProducts({ category, search, signal, onProgress: options.onProgress }),
    initialData: options.initialData,
    ...catalogRefreshOptions,
  });
}

export function useCatalogProductQuery(slug: string, initialData?: MarketplaceProduct) {
  return useQuery({
    queryKey: catalogQueryKeys.product(slug),
    queryFn: ({ signal }) => fetchCatalogProduct(slug, signal),
    initialData,
    enabled: Boolean(slug),
    retry: (count, error) => !(error instanceof Error && error.message.includes("(404)")) && count < 1,
    ...catalogRefreshOptions,
  });
}

export function useCatalogCategoriesQuery() {
  return useQuery({ queryKey: catalogQueryKeys.categories, queryFn: ({ signal }) => fetchCatalogCategories(signal), ...catalogRefreshOptions });
}

export function useCatalogDeliveryPricingQuery() {
  return useQuery({ queryKey: catalogQueryKeys.deliveryPricing, queryFn: ({ signal }) => fetchCatalogDeliveryPricing(signal), ...catalogRefreshOptions });
}

export function useCatalogBrandsQuery() {
  return useQuery({ queryKey: catalogQueryKeys.brands, queryFn: ({ signal }) => fetchCatalogBrands(signal), ...catalogRefreshOptions });
}

export function useCatalogPromotionsQuery() {
  return useQuery({ queryKey: catalogQueryKeys.promotions, queryFn: ({ signal }) => fetchCatalogPromotions(signal), ...catalogRefreshOptions });
}

export function useCatalogHomeCategoryImagesQuery() {
  return useQuery({ queryKey: catalogQueryKeys.homeCategoryImages, queryFn: ({ signal }) => fetchCatalogHomeCategoryImages(signal), ...catalogRefreshOptions });
}

export function useCatalogHomePostersQuery() {
  return useQuery({ queryKey: catalogQueryKeys.homePosters, queryFn: ({ signal }) => fetchCatalogHomeOfferPosters(signal), ...catalogRefreshOptions });
}

export function useCatalogHeroOverridesQuery() {
  return useQuery({ queryKey: catalogQueryKeys.heroOverrides, queryFn: ({ signal }) => fetchCatalogHomepageHeroBannerOverrides(signal), ...catalogRefreshOptions });
}

export function useCatalogHomeSectionsQuery() {
  return useQuery({ queryKey: catalogQueryKeys.homeSections, queryFn: ({ signal }) => fetchCatalogHomeProductSections(signal), ...catalogRefreshOptions });
}

export function useCatalogTopSellingQuery() {
  return useQuery<CatalogHomeTopSelling>({ queryKey: catalogQueryKeys.topSelling, queryFn: ({ signal }) => fetchCatalogHomeTopSelling(signal), ...catalogRefreshOptions });
}
