import type { MarketplaceProduct } from "./agri-data";
import { getApiBase, getApiOrigin } from "./api-base";

export type CatalogOffer = {
  id: string;
  source?: string;
  packSize?: string | null;
  unit?: string | null;
  price: number | string;
  mrp?: number | string | null;
  availableStock?: number;
  minimumOrderQuantity?: number;
  seller?: { name: string };
};

export type CatalogRecord = {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  packSize?: string | null;
  unit?: string | null;
  category: { name: string; slug: string };
  brand?: { name: string } | null;
  offers: CatalogOffer[];
  createdAt?: string;
  imageUrl?: string | null;
  images?: string[];
};

type CatalogResponse = {
  data: CatalogRecord[];
  pagination?: { total: number; totalPages: number };
};

const catalogCacheTtlMs = 20_000;
const catalogResponseCache = new Map<string, { expiresAt: number; value: unknown }>();
const catalogRequestsInFlight = new Map<string, Promise<unknown>>();

/** Ask Cloudinary for a browser-friendly, correctly sized image variant. */
export function optimizeCloudinaryImage(url: string, width: number): string {
  try {
    const imageUrl = new URL(url);
    if (imageUrl.hostname !== "res.cloudinary.com") return url;
    const uploadMarker = "/image/upload/";
    const uploadIndex = imageUrl.pathname.indexOf(uploadMarker);
    if (uploadIndex < 0) return url;

    const transformation = `f_auto,q_auto,c_limit,w_${width}`;
    const pathAfterUpload = imageUrl.pathname.slice(uploadIndex + uploadMarker.length);
    if (pathAfterUpload.startsWith(`${transformation}/`)) return url;
    imageUrl.pathname = `${imageUrl.pathname.slice(0, uploadIndex + uploadMarker.length)}${transformation}/${pathAfterUpload}`;
    return imageUrl.toString();
  } catch {
    return url;
  }
}

async function cachedCatalogRequest<T>(key: string, signal: AbortSignal, load: () => Promise<T>): Promise<T> {
  const cacheKey = `${getApiBase()}${key}`;
  const cached = catalogResponseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value as T;
  if (cached) catalogResponseCache.delete(cacheKey);
  const pending = catalogRequestsInFlight.get(cacheKey);
  if (pending) return pending as Promise<T>;

  const request = load().then((value) => {
    if (!signal.aborted) {
      if (catalogResponseCache.size >= 80) {
        for (const [oldKey, entry] of catalogResponseCache) {
          if (entry.expiresAt <= Date.now() || catalogResponseCache.size >= 60) catalogResponseCache.delete(oldKey);
        }
      }
      catalogResponseCache.set(cacheKey, { expiresAt: Date.now() + catalogCacheTtlMs, value });
    }
    return value;
  }).finally(() => {
    if (catalogRequestsInFlight.get(cacheKey) === request) catalogRequestsInFlight.delete(cacheKey);
  });
  catalogRequestsInFlight.set(cacheKey, request);
  return request;
}

const categoryMedia: Record<string, Pick<MarketplaceProduct, "art" | "tone" | "image" | "imageAlt" | "imageFit">> = {
  fertilizers: { art: "bag", tone: "green", image: "", imageAlt: "Fertilizer product", imageFit: "contain" },
  seeds: { art: "seed", tone: "green", image: "", imageAlt: "Crop seed products", imageFit: "contain" },
  pesticides: { art: "bottle", tone: "green", image: "", imageAlt: "Crop protection product", imageFit: "contain" },
  equipment: { art: "tractor", tone: "yellow", image: "", imageAlt: "Farm equipment", imageFit: "contain" },
};

export function toMarketplaceProduct(record: CatalogRecord): MarketplaceProduct {
  const sortedOffers = [...(record.offers ?? [])].sort((a, b) => Number(a.price) - Number(b.price));
  const inStockOffers = sortedOffers.filter((item) => (item.availableStock ?? 0) >= (item.minimumOrderQuantity ?? 1));
  const availableOffer = inStockOffers[0];
  const offer = availableOffer ?? sortedOffers[0];
  const price = Number(offer?.price ?? 0);
  const mrp = Number(offer?.mrp ?? price);
  const media = categoryMedia[record.category.slug] ?? categoryMedia.equipment;
  const imageUrls = (record.images?.length ? record.images : record.imageUrl ? [record.imageUrl] : []).map((url) =>
    optimizeCloudinaryImage(url.startsWith("http") ? url : `${getApiOrigin()}${url}`, 800));

  return {
    id: record.id,
    offerId: availableOffer?.id,
    slug: record.slug,
    name: record.name,
    brand: record.brand?.name ?? offer?.seller?.name ?? "Agri-One",
    category: record.category.name,
    pack: [record.packSize, record.unit].filter(Boolean).join(" ") || "Available pack",
    price,
    mrp,
    rating: 0,
    reviews: "New",
    badge: availableOffer ? "In stock" : "Unavailable",
    ...media,
    images: imageUrls,
    image: imageUrls[0] ?? media.image,
    imageAlt: `${record.name} product image`,
    description: record.description ?? "Approved product from the Agri-One catalogue.",
    createdAt: record.createdAt,
  };
}

export type CatalogBrand = { id: string; name: string; slug: string; description?: string | null; imageUrl?: string | null };
export type CatalogCategory = { id: string; name: string; slug: string; description?: string | null };
export type CatalogPromotion = { id: string; title: string; body: string; startsAt: string; endsAt: string };
export type CatalogHomeOfferPoster = { id: string; imageUrl: string; title?: string };
export type CatalogHomepageHeroBannerOverride = { id: string; imageUrl: string };
export type CatalogHomeProductSection = { enabled: boolean; title: string; productIds: string[] };
export type CatalogHomeProductSections = Record<"pesticides" | "equipment" | "fertilizers" | "seeds", CatalogHomeProductSection>;
export type CatalogHomeTopSelling = { enabled: boolean; title: string; subtitle: string; products: MarketplaceProduct[] };

async function fetchJson<T>(path: string, signal: AbortSignal): Promise<T> {
  return cachedCatalogRequest(path, signal, async () => {
    const response = await fetch(`${getApiBase()}${path}`, { signal, cache: "no-store" });
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    return response.json() as Promise<T>;
  });
}

export async function fetchCatalogCategories(signal: AbortSignal): Promise<CatalogCategory[]> {
  const categories = await fetchJson<CatalogCategory[]>("/catalog/categories", signal);
  if (!Array.isArray(categories)) throw new Error("Category response is invalid");
  return categories;
}

export async function fetchCatalogPromotions(signal: AbortSignal): Promise<CatalogPromotion[]> {
  const promotions = await fetchJson<CatalogPromotion[]>("/catalog/promotions", signal);
  if (!Array.isArray(promotions)) throw new Error("Promotion response is invalid");
  return promotions;
}

export async function fetchCatalogHomeOfferPosters(signal: AbortSignal): Promise<CatalogHomeOfferPoster[]> {
  const posters = await fetchJson<CatalogHomeOfferPoster[]>("/catalog/home-offer-posters", signal);
  if (!Array.isArray(posters)) throw new Error("Homepage poster response is invalid");
  return posters;
}

export async function fetchCatalogHomepageHeroBannerOverrides(signal: AbortSignal): Promise<CatalogHomepageHeroBannerOverride[]> {
  const banners = await fetchJson<CatalogHomepageHeroBannerOverride[]>("/catalog/homepage/hero-banners", signal);
  if (!Array.isArray(banners)) throw new Error("Homepage banner response is invalid");
  return banners;
}

export async function fetchCatalogHomeProductSections(signal: AbortSignal): Promise<CatalogHomeProductSections> {
  return fetchJson<CatalogHomeProductSections>("/catalog/homepage/product-sections", signal);
}

export async function fetchCatalogHomeTopSelling(signal: AbortSignal): Promise<CatalogHomeTopSelling> {
  const section = await fetchJson<Omit<CatalogHomeTopSelling, "products"> & { products: CatalogRecord[] }>("/catalog/homepage/top-selling", signal);
  if (!Array.isArray(section.products)) throw new Error("Homepage product response is invalid");
  return { ...section, products: section.products.map(toMarketplaceProduct) };
}

export async function fetchCatalogBrands(signal: AbortSignal): Promise<CatalogBrand[]> {
  const brands = await fetchJson<CatalogBrand[]>("/catalog/brands", signal);
  if (!Array.isArray(brands)) throw new Error("Brand response is invalid");
  return brands;
}

export async function fetchCatalogProducts(options: {
  category?: string;
  search?: string;
  signal: AbortSignal;
  onProgress?: (products: MarketplaceProduct[]) => void;
}): Promise<MarketplaceProduct[]> {
  // Keep the first response light so the visible product cards can render sooner.
  // Remaining pages are fetched concurrently and streamed through onProgress.
  const params = new URLSearchParams({ pageSize: "24" });
  if (options.category) params.set("category", options.category);
  if (options.search?.trim()) params.set("search", options.search.trim());
  const requestPage = async (page: number) => {
    const pageParams = new URLSearchParams(params);
    pageParams.set("page", String(page));
    return cachedCatalogRequest(`/catalog/products?${pageParams}`, options.signal, async () => {
      const response = await fetch(`${getApiBase()}/catalog/products?${pageParams}`, { signal: options.signal, cache: "no-store" });
      if (!response.ok) throw new Error(`Catalogue request failed (${response.status})`);
      return response.json() as Promise<CatalogResponse>;
    });
  };

  const payload = await requestPage(1);
  if (!Array.isArray(payload.data)) throw new Error("Catalogue response is invalid");
  const firstProducts = payload.data.map(toMarketplaceProduct);
  options.onProgress?.(firstProducts);
  const totalPages = Math.max(1, payload.pagination?.totalPages ?? 1);
  const laterPages = await Promise.all(Array.from({ length: totalPages - 1 }, (_, index) => requestPage(index + 2).then((page) => {
    if (Array.isArray(page.data)) options.onProgress?.(page.data.map(toMarketplaceProduct));
    return page;
  })));
  return [payload, ...laterPages].flatMap((page) => page.data).map(toMarketplaceProduct);
}

export async function fetchCatalogProduct(slug: string, signal: AbortSignal): Promise<MarketplaceProduct> {
  const record = await fetchJson<CatalogRecord>(`/catalog/products/${encodeURIComponent(slug)}`, signal);
  return toMarketplaceProduct(record);
}
