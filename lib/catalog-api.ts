import { marketplaceProducts, type MarketplaceProduct } from "./agri-data";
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

const categoryMedia: Record<string, Pick<MarketplaceProduct, "art" | "tone" | "image" | "imageAlt" | "imageFit">> = {
  fertilizers: { art: "bag", tone: "green", image: "/products/fertilizer-urea.webp", imageAlt: "Fertilizer product", imageFit: "contain" },
  seeds: { art: "seed", tone: "green", image: "/products/seed-variety.webp", imageAlt: "Crop seed products", imageFit: "contain" },
  pesticides: { art: "bottle", tone: "green", image: "/products/pesticide-hamla.webp", imageAlt: "Crop protection product", imageFit: "contain" },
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
  const imageUrls = (record.images?.length ? record.images : record.imageUrl ? [record.imageUrl] : []).map((url) => url.startsWith("http") ? url : `${getApiOrigin()}${url}`);

  return {
    id: marketplaceProducts.find((product) => product.slug === record.slug)?.id ?? record.id,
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
  const response = await fetch(`${getApiBase()}${path}`, { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json() as Promise<T>;
}

export async function fetchCatalogCategories(signal: AbortSignal): Promise<CatalogCategory[]> {
  const response = await fetch(`${getApiBase()}/catalog/categories`, { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`Category request failed (${response.status})`);
  const categories = (await response.json()) as CatalogCategory[];
  if (!Array.isArray(categories)) throw new Error("Category response is invalid");
  return categories;
}

export async function fetchCatalogPromotions(signal: AbortSignal): Promise<CatalogPromotion[]> {
  const response = await fetch(`${getApiBase()}/catalog/promotions`, { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`Promotion request failed (${response.status})`);
  const promotions = (await response.json()) as CatalogPromotion[];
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
  const response = await fetch(`${getApiBase()}/catalog/brands`, { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`Brand request failed (${response.status})`);
  const brands = (await response.json()) as CatalogBrand[];
  if (!Array.isArray(brands)) throw new Error("Brand response is invalid");
  return brands;
}

export async function fetchCatalogProducts(options: {
  category?: string;
  search?: string;
  signal: AbortSignal;
}): Promise<MarketplaceProduct[]> {
  const params = new URLSearchParams({ pageSize: "100" });
  if (options.category) params.set("category", options.category);
  if (options.search?.trim()) params.set("search", options.search.trim());
  const requestPage = async (page: number) => {
    const pageParams = new URLSearchParams(params);
    pageParams.set("page", String(page));
    const response = await fetch(`${getApiBase()}/catalog/products?${pageParams}`, {
      signal: options.signal,
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Catalogue request failed (${response.status})`);
    return (await response.json()) as CatalogResponse;
  };

  const payload = await requestPage(1);
  if (!Array.isArray(payload.data)) throw new Error("Catalogue response is invalid");
  const totalPages = Math.max(1, payload.pagination?.totalPages ?? 1);
  const laterPages = await Promise.all(Array.from({ length: totalPages - 1 }, (_, index) => requestPage(index + 2)));
  return [payload, ...laterPages].flatMap((page) => page.data).map(toMarketplaceProduct);
}

export async function fetchCatalogProduct(slug: string, signal: AbortSignal): Promise<MarketplaceProduct> {
  const response = await fetch(`${getApiBase()}/catalog/products/${encodeURIComponent(slug)}`, {
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Product request failed (${response.status})`);
  return toMarketplaceProduct((await response.json()) as CatalogRecord);
}
