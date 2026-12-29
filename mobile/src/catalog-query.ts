import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { apiRequest, type Product } from "./api";

type CatalogPage = { data: Product[]; pagination?: { page?: number; totalPages?: number; total?: number } };

export const mobileCatalogKeys = {
  products: (category = "", search = "") => ["mobile-catalog", "products", category, search.trim().toLowerCase()] as const,
  product: (slug: string) => ["mobile-catalog", "product", slug] as const,
  bulkOrderContact: ["mobile-catalog", "bulk-order-contact"] as const,
};

export function useCatalogProductsQuery(options: {
  category?: string;
  search?: string;
  initialProducts?: Product[];
}) {
  const category = options.category ?? "";
  const search = options.search?.trim() ?? "";
  const localProducts = options.initialProducts;
  return useInfiniteQuery({
    queryKey: mobileCatalogKeys.products(category, search),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ page: String(pageParam), pageSize: "20" });
      if (category) params.set("category", category);
      if (search) params.set("search", search);
      return apiRequest<CatalogPage>(`/catalog/products?${params.toString()}`, null, { signal });
    },
    getNextPageParam: (lastPage, pages) => {
      const totalPages = Math.max(1, lastPage.pagination?.totalPages ?? 1);
      return pages.length < totalPages ? pages.length + 1 : undefined;
    },
    initialData: localProducts?.length && !category && !search ? {
      pages: [{ data: localProducts.slice(0, 20), pagination: { page: 1, totalPages: Math.max(2, Math.ceil(localProducts.length / 20)), total: localProducts.length } }],
      pageParams: [1],
    } : undefined,
  });
}

export function useCatalogProductQuery(slug: string, initialData?: Product) {
  return useQuery({
    queryKey: mobileCatalogKeys.product(slug),
    queryFn: ({ signal }) => apiRequest<Product>(`/catalog/products/${encodeURIComponent(slug)}`, null, { signal }),
    initialData,
    enabled: Boolean(slug),
    staleTime: 60_000,
    retry: (failureCount, error) => !(error instanceof Error && "status" in error && error.status === 404) && failureCount < 1,
  });
}

export function useBulkOrderContactQuery() {
  return useQuery({
    queryKey: mobileCatalogKeys.bulkOrderContact,
    queryFn: ({ signal }) => apiRequest<{ phone: string }>("/catalog/bulk-order-contact", null, { signal }),
    staleTime: 5 * 60_000,
  });
}
