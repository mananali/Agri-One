export type MarketplaceProduct = {
  id: string;
  offerId?: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  pack: string;
  price: number;
  mrp: number;
  taxRate?: number;
  taxInclusivePrice?: boolean;
  rating: number;
  reviews: string;
  badge: string;
  art: "bag" | "seed" | "bottle" | "tractor";
  tone: string;
  image: string;
  images?: string[];
  imageAlt: string;
  imageFit?: "cover" | "contain";
  description: string;
  createdAt?: string;
  variants?: MarketplaceProductVariant[];
};

export type MarketplaceProductVariant = {
  offerId: string;
  pack: string;
  price: number;
  mrp: number;
  availableStock: number;
  minimumOrderQuantity: number;
  imageUrl?: string | null;
  piecesPerCase?: number | null;
};

export const marketplaceCategories = [
  { name: "Fertilizers", icon: "🛍️", tone: "mint" },
  { name: "Seeds", icon: "🌱", tone: "sage" },
  { name: "Pesticides", icon: "🧴", tone: "peach" },
  { name: "Equipment", icon: "🚜", tone: "sky" },
  { name: "Organic Products", icon: "🍃", tone: "lime" },
  { name: "All Products", icon: "▦", tone: "lilac" },
];

export const marketplaceProducts: MarketplaceProduct[] = [];

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatRupees = (amount: number) => inrFormatter.format(amount);
