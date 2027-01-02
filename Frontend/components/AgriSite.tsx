"use client";

import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { marketplaceCategories, formatRupees, type MarketplaceProduct } from "@/lib/agri-data";
import { optimizeCloudinaryImage, toMarketplaceProduct, type CatalogBrand, type CatalogCategory, type CatalogHomeOfferPoster, type CatalogHomepageHeroBannerOverride, type CatalogOffer, type CatalogRecord, type CatalogPromotion } from "@/lib/catalog-api";
import { useCatalogBrandsQuery, useCatalogCategoriesQuery, useCatalogDeliveryPricingQuery, useCatalogHeroOverridesQuery, useCatalogHomeCategoryImagesQuery, useCatalogHomePostersQuery, useCatalogHomeSectionsQuery, useCatalogProductQuery, useCatalogProductsQuery, useCatalogPromotionsQuery, useCatalogTopSellingQuery } from "@/lib/catalog-queries";
import { BrandMark } from "@/components/BrandMark";
import { getApiBase, getApiOrigin } from "@/lib/api-base";

const AuthForm = dynamic(() => import("@/components/AuthForm").then((module) => module.AuthForm), {
  loading: () => <div className="agri-auth-loading" role="status">Loading account form…</div>,
});

const EMPTY_MARKETPLACE_PRODUCTS: MarketplaceProduct[] = [];
const EMPTY_CATALOG_CATEGORIES: CatalogCategory[] = [];
const EMPTY_CATALOG_BRANDS: CatalogBrand[] = [];
const EMPTY_HOME_POSTERS: CatalogHomeOfferPoster[] = [];
const EMPTY_HERO_OVERRIDES: CatalogHomepageHeroBannerOverride[] = [];

function mergeMarketplaceProducts(current: MarketplaceProduct[], incoming: MarketplaceProduct[]) {
  const products = new Map(current.map((product) => [product.id, product]));
  for (const product of incoming) products.set(product.id, product);
  return [...products.values()];
}

type CartLine = { id: string; quantity: number };
type ServerCartEntry = { offerId: string; quantity: number; product: Omit<CatalogRecord, "offers">; offer: CatalogOffer };
const API_BASE = getApiBase;
const API_ORIGIN = getApiOrigin;
type CommunityStats = { farmers: number; retailers: number; suppliers: number };
function useCommunityStats() {
  const query = useQuery({
    queryKey: ["public-catalog", "community-stats"],
    queryFn: async ({ signal }) => {
      const response = await fetch(`${API_BASE()}/catalog/homepage/community-stats`, { cache: "no-store", signal });
      if (!response.ok) throw new Error("Could not load community counts");
      const value = await response.json() as Partial<CommunityStats>;
      return {
        farmers: Number.isSafeInteger(value.farmers) && Number(value.farmers) >= 0 ? Number(value.farmers) : 0,
        retailers: Number.isSafeInteger(value.retailers) && Number(value.retailers) >= 0 ? Number(value.retailers) : 0,
        suppliers: Number.isSafeInteger(value.suppliers) && Number(value.suppliers) >= 0 ? Number(value.suppliers) : 0,
      };
    },
    refetchInterval: 120_000,
  });
  return query.data ?? { farmers: 0, retailers: 0, suppliers: 0 };
}

function AnimatedCommunityCount({ value, showPlus = false }: { value: number; showPlus?: boolean }) {
  const [counter, setCounter] = useState({ target: value, shown: 0 });
  const shown = counter.target === value ? counter.shown : 0;
  useEffect(() => {
    if (value <= 0) return;
    const updateCount = (count: number) => setCounter({ target: value, shown: count });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = window.requestAnimationFrame(() => updateCount(value));
      return () => window.cancelAnimationFrame(frame);
    }
    const countDuration = 1500;
    const pauseDuration = 850;
    let cycleStartedAt = performance.now();
    let frame = 0;
    const animate = (now: number) => {
      const elapsed = now - cycleStartedAt;
      if (elapsed < countDuration) updateCount(Math.min(value, Math.floor((elapsed / countDuration) * value)));
      else if (elapsed < countDuration + pauseDuration) updateCount(value);
      else { cycleStartedAt = now; updateCount(0); }
      frame = window.requestAnimationFrame(animate);
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [value]);
  return <span aria-label={value.toLocaleString("en-IN") + (showPlus ? "+" : "")}>{shown.toLocaleString("en-IN")}{showPlus ? "+" : ""}</span>;
}

const HOME_BANNERS = [
  { src: "/agri-one-banner.png", alt: "Agri-One smart farming solutions with a farmer and field" },
  { src: "/agri-one-banner1.png", alt: "Agri-One agriculture marketplace with fertilizer products" },
  { src: "/agri-one-banner2.png", alt: "Agri-One agriculture marketplace with crop protection products" },
  { src: "/agri-one-banner3.png", alt: "Agri-One agriculture marketplace with seeds and crop products" },
] as const;
const HOME_CATEGORY_CARDS = [
  { name: "Fertilizers", slug: "fertilizers", bengali: "\u09B8\u09BE\u09B0", description: "Urea, DAP, NPK and more", image: "", alt: "Fertilizer bags" },
  { name: "Seeds", slug: "seeds", bengali: "\u09AC\u09C0\u099C", description: "Rice, corn, vegetable and other seeds", image: "", alt: "Vegetable seed packets" },
  { name: "Pesticides", slug: "pesticides", bengali: "\u0995\u09C0\u099F\u09A8\u09BE\u09B6\u0995", description: "Insecticide, fungicide and herbicide", image: "", alt: "Crop protection bottle" },
  { name: "Equipment", slug: "equipment", bengali: "\u0995\u09C3\u09B7\u09BF \u09AF\u09A8\u09CD\u09A4\u09CD\u09B0\u09AA\u09BE\u09A4\u09BF", description: "Sprayers, irrigation and more", image: "", alt: "Farmers using crop sprayers" },
] as const;
const CART_KEY = "agri-one-cart-v2";
const CART_PRODUCTS_KEY = "agri-one-cart-products-v1";
const WISHLIST_KEY = "agri-one-wishlist-v1";
const EMPTY_CART: CartLine[] = [];
const EMPTY_WISHLIST: MarketplaceProduct[] = [];
let cartSnapshot = EMPTY_CART;
let cartInitialized = false;
let wishlistSnapshot = EMPTY_WISHLIST;
let wishlistInitialized = false;
let remoteCartSyncTimer: number | null = null;
let serverCartRefreshAt = 0;
let serverCartRefreshPromise: Promise<void> | null = null;

function getCart(): CartLine[] {
  return getCartSnapshot();
}

function getCartSnapshot(): CartLine[] {
  if (typeof window === "undefined") return EMPTY_CART;
  if (!cartInitialized) {
    try { cartSnapshot = JSON.parse(window.localStorage.getItem(CART_KEY) ?? "[]") as CartLine[]; } catch { cartSnapshot = EMPTY_CART; }
    if (!Array.isArray(cartSnapshot)) cartSnapshot = EMPTY_CART;
    else cartSnapshot = cartSnapshot.filter((line): line is CartLine =>
      Boolean(line && typeof line.id === "string" && line.id && Number.isSafeInteger(line.quantity) && line.quantity > 0),
    );
    cartInitialized = true;
  }
  return cartSnapshot;
}

function subscribeCart(callback: () => void) {
  window.addEventListener("agri-cart-change", callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener("agri-cart-change", callback); window.removeEventListener("storage", callback); };
}

function useCart() {
  return useSyncExternalStore(subscribeCart, getCartSnapshot, () => EMPTY_CART);
}

function getWishlistSnapshot(): MarketplaceProduct[] {
  if (typeof window === "undefined") return EMPTY_WISHLIST;
  if (!wishlistInitialized) {
    try {
      const value = JSON.parse(window.localStorage.getItem(WISHLIST_KEY) ?? "[]") as unknown;
      wishlistSnapshot = Array.isArray(value) ? value.filter((product): product is MarketplaceProduct =>
        Boolean(product && typeof product === "object" && typeof (product as MarketplaceProduct).id === "string" && typeof (product as MarketplaceProduct).slug === "string" && typeof (product as MarketplaceProduct).name === "string"),
      ) : EMPTY_WISHLIST;
    } catch { wishlistSnapshot = EMPTY_WISHLIST; }
    wishlistInitialized = true;
  }
  return wishlistSnapshot;
}

function subscribeWishlist(callback: () => void) {
  const onLocalChange = () => callback();
  const onStorageChange = (event: StorageEvent) => {
    if (event.key !== null && event.key !== WISHLIST_KEY) return;
    wishlistInitialized = false;
    callback();
  };
  window.addEventListener("agri-wishlist-change", onLocalChange);
  window.addEventListener("storage", onStorageChange);
  return () => {
    window.removeEventListener("agri-wishlist-change", onLocalChange);
    window.removeEventListener("storage", onStorageChange);
  };
}

function useWishlist() {
  return useSyncExternalStore(subscribeWishlist, getWishlistSnapshot, () => EMPTY_WISHLIST);
}

function toggleWishlistProduct(product: MarketplaceProduct) {
  const current = getWishlistSnapshot();
  wishlistSnapshot = current.some((item) => item.id === product.id)
    ? current.filter((item) => item.id !== product.id)
    : [...current, product];
  wishlistInitialized = true;
  try { window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlistSnapshot)); } catch { /* Keep the current tab's wishlist usable if storage is unavailable. */ }
  window.dispatchEvent(new Event("agri-wishlist-change"));
}

function queueRemoteCartSync() {
  if (typeof window === "undefined") return;
  const token = window.sessionStorage.getItem("agri-one-access-token");
  if (!token) return;
  if (remoteCartSyncTimer !== null) window.clearTimeout(remoteCartSyncTimer);
  remoteCartSyncTimer = window.setTimeout(() => {
    remoteCartSyncTimer = null;
    const items = cartSnapshot.flatMap((line) => {
      const offerId = getCartProduct(line.id)?.offerId;
      return offerId ? [{ offerId, quantity: line.quantity }] : [];
    });
    void fetch(`${API_BASE()}/orders/cart`, {
      method: "PUT",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ items }),
    }).catch(() => undefined);
  }, 300);
}

function saveCart(lines: CartLine[], syncRemote = true) {
  cartSnapshot = lines;
  cartInitialized = true;
  window.localStorage.setItem(CART_KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event("agri-cart-change"));
  if (syncRemote) queueRemoteCartSync();
}

function addCartItem(id: string, quantity = 1, product?: MarketplaceProduct) {
  const cartId = product?.offerId ?? id;
  if (product && typeof window !== "undefined") {
    try {
      const cached = JSON.parse(window.localStorage.getItem(CART_PRODUCTS_KEY) ?? "{}") as Record<string, MarketplaceProduct>;
      cached[cartId] = product;
      window.localStorage.setItem(CART_PRODUCTS_KEY, JSON.stringify(cached));
    } catch { window.localStorage.setItem(CART_PRODUCTS_KEY, JSON.stringify({ [cartId]: product })); }
  }
  const current = getCart();
  const found = current.find((line) => line.id === cartId);
  saveCart(found ? current.map((line) => line.id === cartId ? { ...line, quantity: line.quantity + quantity } : line) : [...current, { id: cartId, quantity }]);
}

function getCartProduct(id: string): MarketplaceProduct | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const cached = JSON.parse(window.localStorage.getItem(CART_PRODUCTS_KEY) ?? "{}") as Record<string, MarketplaceProduct>;
    return cached[id];
  } catch { return undefined; }
}

function syncCartProductSnapshots(products: MarketplaceProduct[], pruneUnavailable = false) {
  if (typeof window === "undefined") return;
  try {
    const cached = JSON.parse(window.localStorage.getItem(CART_PRODUCTS_KEY) ?? "{}") as Record<string, MarketplaceProduct>;
    for (const product of products) {
      cached[product.id] = product;
      if (product.offerId) cached[product.offerId] = product;
    }
    window.localStorage.setItem(CART_PRODUCTS_KEY, JSON.stringify(cached));
    if (pruneUnavailable) {
      const availableIds = new Set(products.flatMap((product) => product.offerId ? [product.id, product.offerId] : [product.id]));
      const current = getCart();
      const remaining = current.filter((line) => availableIds.has(line.id));
      if (remaining.length !== current.length) saveCart(remaining);
    } else {
      window.dispatchEvent(new Event("agri-cart-change"));
    }
  } catch { /* Leave the current cart intact when local storage is unavailable. */ }
}

function applyServerCart(entries: ServerCartEntry[]) {
  const cached = JSON.parse(window.localStorage.getItem(CART_PRODUCTS_KEY) ?? "{}") as Record<string, MarketplaceProduct>;
  const lines = entries.map((entry) => {
    const product = toMarketplaceProduct({ ...entry.product, offers: [entry.offer] });
    product.offerId = entry.offerId;
    product.pack = [entry.offer.packSize || entry.product.packSize, entry.offer.unit || entry.product.unit].filter(Boolean).join(" ") || product.pack;
    cached[entry.offerId] = product;
    cached[entry.product.id] = product;
    return { id: entry.offerId, quantity: entry.quantity };
  });
  window.localStorage.setItem(CART_PRODUCTS_KEY, JSON.stringify(cached));
  saveCart(lines, false);
}

async function refreshServerCart() {
  if (typeof window === "undefined") return;
  const token = window.sessionStorage.getItem("agri-one-access-token");
  if (!token) return;
  if (serverCartRefreshPromise) return serverCartRefreshPromise;
  if (Date.now() - serverCartRefreshAt < 30_000) return;
  serverCartRefreshAt = Date.now();
  const refresh = (async () => {
    const headers = { Authorization: `Bearer ${token}` };
    const response = await fetch(`${API_BASE()}/orders/cart`, { headers, cache: "no-store" });
    if (!response.ok) return;
    const serverEntries = await response.json() as ServerCartEntry[];
    if (serverEntries.length) { applyServerCart(serverEntries); return; }

    const localItems = getCart().flatMap((line) => {
      const product = getCartProduct(line.id);
      return product?.offerId ? [{ offerId: product.offerId, quantity: line.quantity }] : [];
    });
    if (!localItems.length) { applyServerCart([]); return; }
    const upload = await fetch(`${API_BASE()}/orders/cart`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ items: localItems }),
    });
    if (upload.ok) applyServerCart(await upload.json() as ServerCartEntry[]);
    else applyServerCart([]);
  })();
  serverCartRefreshPromise = refresh;
  try { await refresh; }
  finally { if (serverCartRefreshPromise === refresh) serverCartRefreshPromise = null; }
}

function removeUnavailableCartProduct(slug: string, fallback?: MarketplaceProduct) {
  if (typeof window === "undefined") return;
  try {
    const cached = JSON.parse(window.localStorage.getItem(CART_PRODUCTS_KEY) ?? "{}") as Record<string, MarketplaceProduct>;
    const ids = new Set(Object.entries(cached).filter(([, product]) => product.slug === slug).map(([id]) => id));
    if (fallback?.slug === slug) ids.add(fallback.id);
    for (const id of ids) delete cached[id];
    window.localStorage.setItem(CART_PRODUCTS_KEY, JSON.stringify(cached));
    const current = getCart();
    const remaining = current.filter((line) => !ids.has(line.id));
    if (remaining.length !== current.length) saveCart(remaining);
  } catch { /* Keep the current cart intact if local storage is unavailable. */ }
}

export function AgriHeader() {
  const cart = useCart();
  const wishlist = useWishlist();
  const router = useRouter();
  const pathname = usePathname();
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const wishlistCount = wishlist.length;
  const [search, setSearch] = useState("");
  const accountRef = useRef<HTMLDivElement>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const refresh = () => { void refreshServerCart().catch(() => undefined); };
    refresh();
    const timer = window.setInterval(refresh, 120_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("agri-auth-change", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); window.removeEventListener("agri-auth-change", refresh); };
  }, [pathname]);
  useEffect(() => {
    if (!loginOpen) return;
    const closeOutside = (event: MouseEvent) => { if (!accountRef.current?.contains(event.target as Node)) setLoginOpen(false); };
    const closeEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setLoginOpen(false); };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => { document.removeEventListener("mousedown", closeOutside); document.removeEventListener("keydown", closeEscape); };
  }, [loginOpen]);
  return <>
    <div className="agri-topbar"><div className="agri-container agri-topbar-inner"><span>⌖ <b>Balarampur Bazar, Cooch Behar, WB</b></span><a href="tel:+919933329102">☎ <b>9933329102</b></a><div className="agri-toplinks"><Link href="/farmer">Farmer Helpline</Link><i/> <Link href="/retailer">Track Order</Link><i/> <Link href="/contact">Support</Link><span className="agri-social-mini">f&nbsp; ▶&nbsp;◎</span></div></div></div>
    <header className="agri-header"><div className="agri-container agri-header-inner"><Link href="/" className="agri-logo"><BrandMark className="agri-logo-mark"/><span><strong>Agri-<b>One</b></strong><small>Smart Farming Solutions</small></span></Link><button className="agri-menu-toggle" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><span className="agri-menu-icon" aria-hidden="true"/></button><nav className={menuOpen ? "agri-reference-nav is-open" : "agri-reference-nav"}><Link href="/" className={`agri-reference-nav-link ${pathname === "/" ? "is-active" : ""}`} onClick={() => setMenuOpen(false)}><svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="m2 9 8-7 8 7v9h-6v-6H8v6H2z" fill="currentColor"/></svg>Home</Link><Link href="/products" className={`agri-reference-nav-link has-menu ${pathname.startsWith("/products") ? "is-active" : ""}`} onClick={() => setMenuOpen(false)}>Products</Link><Link href="/categories" className={`agri-reference-nav-link has-menu ${pathname === "/categories" ? "is-active" : ""}`} onClick={() => setMenuOpen(false)}>Categories</Link><Link href="/about" className={`agri-reference-nav-link ${pathname === "/about" ? "is-active" : ""}`} onClick={() => setMenuOpen(false)}>About Us</Link><Link href="/contact" className={`agri-reference-nav-link ${pathname === "/contact" ? "is-active" : ""}`} onClick={() => setMenuOpen(false)}>Contact</Link><Link href="/login" className="agri-reference-nav-link agri-mobile-account-link" onClick={() => setMenuOpen(false)}>Login</Link></nav><form className="agri-search" onSubmit={(event) => { event.preventDefault(); router.push(`/products?search=${encodeURIComponent(search)}`); }}><svg className="agri-search-leading" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input aria-label="Search products" placeholder="Search products..." value={search} onFocus={() => router.prefetch("/products")} onChange={(event) => setSearch(event.target.value)}/><button aria-label="Search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg></button></form><div className="agri-account-wrap" ref={accountRef}><button type="button" className="agri-account" onClick={() => setLoginOpen(value => !value)} aria-haspopup="dialog" aria-expanded={loginOpen} aria-controls="agri-auth-popover"><svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="8" r="5"/><path d="M4 25v-3a10 10 0 0 1 20 0v3z"/></svg><span><small>For Retailer</small>Login</span></button>{loginOpen && <section id="agri-auth-popover" className="agri-auth-popover" role="dialog" aria-label="Sign in or create an account"><div className="agri-auth-tabs" role="tablist" aria-label="Account options"><button type="button" role="tab" aria-selected={authMode === "login"} className={authMode === "login" ? "is-active" : ""} onClick={() => setAuthMode("login")}><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="9" r="6"/><path d="M4 29c0-7 5-12 12-12s12 5 12 12"/></svg>Sign in</button><button type="button" role="tab" aria-selected={authMode === "register"} className={authMode === "register" ? "is-active" : ""} onClick={() => setAuthMode("register")}><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="11" cy="9" r="6"/><path d="M1 29c0-7 4-12 10-12 3 0 6 1 8 4M25 16v12M19 22h12"/></svg>Sign up</button></div><div className="agri-auth-heading"><BrandMark className="agri-auth-brand-mark"/><span/><div><h2>{authMode === "login" ? "Sign in to your account" : "Create your business account"}</h2></div></div><AuthForm key={authMode} mode={authMode}/><div className="agri-auth-decoration" aria-hidden="true"/></section>}</div><Link href="/wishlist" className={pathname === "/wishlist" ? "agri-wishlist-link is-active" : "agri-wishlist-link"} aria-label={`Favorite products, ${wishlistCount} saved`} title="Favorite products"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.2-8.8 11-8.8 11S3.2 14 3.2 8.8A4.8 4.8 0 0 1 12 5.9a4.8 4.8 0 0 1 8.8 2.9Z"/></svg>{wishlistCount > 0 && <b>{wishlistCount > 99 ? "99+" : wishlistCount}</b>}</Link><Link href="/cart" className="agri-cart-link" aria-label={`Shopping cart, ${cartCount} items`}><svg viewBox="0 0 30 30" aria-hidden="true"><path d="M2 4h4l3.2 15.2a2 2 0 0 0 2 1.6h12.5a2 2 0 0 0 1.9-1.4L29 9H8"/><circle cx="12" cy="25" r="1.8"/><circle cx="23" cy="25" r="1.8"/></svg><b>{cartCount}</b></Link></div></header>
  </>;
}

export function AgriFooter() {
  const [subscribed, setSubscribed] = useState(false);
  return <footer className="agri-footer"><div className="agri-container agri-footer-grid"><div className="agri-footer-brand"><Link href="/" className="agri-logo agri-logo-light"><BrandMark className="agri-logo-mark"/><span><strong>Agri-<b>One</b></strong><small>Smart Farming Solutions</small></span></Link><div className="agri-socials"><a href="https://www.facebook.com/share/1ANV7GTqry/" aria-label="Facebook" target="_blank" rel="noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 21v-8h2.8l.4-3.1h-3.2v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.4-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H7.4V13h2.8v8z" fill="currentColor"/></svg></a><a href="#youtube" aria-label="YouTube"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 8a3 3 0 0 0-2.1-2.1C18 5.4 12 5.4 12 5.4s-6 0-7.9.5A3 3 0 0 0 2 8a31 31 0 0 0-.5 4 31 31 0 0 0 .5 4 3 3 0 0 0 2.1 2.1c1.9.5 7.9.5 7.9.5s6 0 7.9-.5A3 3 0 0 0 22 16a31 31 0 0 0 .5-4 31 31 0 0 0-.5-4M10 15.2V8.8l5.5 3.2z" fill="currentColor"/></svg></a><a href="#instagram" aria-label="Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2.3"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="2.3"/><circle cx="17.8" cy="6.5" r="1.2" fill="currentColor"/></svg></a><a href="https://wa.me/919933329102" aria-label="WhatsApp" target="_blank" rel="noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.7a8.4 8.4 0 0 1-12.4 7.4L3 20.4l1.3-4.9a8.4 8.4 0 1 1 16.2-3.8Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M8.4 7.7c-.3.3-.8.8-.8 1.8s.8 2.2 1 2.5c.2.3 1.7 2.7 4.1 3.6 2 .8 2.4.6 2.9.5.4-.1 1.4-.6 1.6-1.2.2-.6.2-1.1.1-1.2-.1-.1-.3-.2-.7-.4l-1.5-.7c-.2-.1-.4-.1-.6.2l-.7.9c-.2.2-.3.2-.6.1-.3-.1-1.1-.4-2.1-1.3-.8-.7-1.3-1.6-1.5-1.9-.2-.3 0-.4.1-.6l.5-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.7-1.7c-.2-.4-.4-.4-.6-.4z" fill="currentColor"/></svg></a></div></div><div><h3>Quick Links</h3><Link href="/">Home</Link><Link href="/products">Products</Link><Link href="/about">About Us</Link><Link href="/contact">Contact</Link></div><div><h3>Our Services</h3><Link href="/products">Online Purchase</Link><Link href="/retailer">Wholesale Supply</Link><Link href="/farmer">Farmer Support</Link><Link href="/about">Crop Advisory</Link></div><div><h3>Contact Us</h3><p>☎ &nbsp;+91 9933329102</p><p>⌖ &nbsp;Balarampur Bazar,<br/> &nbsp;&nbsp;&nbsp; Cooch Behar, WB</p><a href="mailto:support@agri-one.in">✉ &nbsp;support@agri-one.in</a></div><div className="agri-subscribe"><h3>Subscribe for Updates</h3><p>Get latest offers &amp; farming tips.</p>{subscribed ? <div className="agri-subscribe-success">Thanks for subscribing!</div> : <form onSubmit={(event) => { event.preventDefault(); setSubscribed(true); }}><input aria-label="Your email address" type="email" required placeholder="Your Email Address"/><button aria-label="Subscribe">➤</button></form>}</div></div><div className="agri-footer-bottom"><div className="agri-container"><span>© 2026 Agri-One. All Rights Reserved.</span><span>Made with <b>♥</b> for Farmers of India</span></div></div></footer>;
}

export function AgriSite({ children }: { children: React.ReactNode }) {
  return <div className="agri-site"><AgriHeader/>{children}<AgriFooter/></div>;
}

export function ProductArt({ product, compact = false, variant = "card", imageOverride, imageOnly = false, onImageStatus }: { product: MarketplaceProduct; compact?: boolean; variant?: "card" | "detail"; imageOverride?: string; imageOnly?: boolean; onImageStatus?: (status: "loaded" | "failed") => void }) {
  const image = imageOverride ?? product.image;
  const [failedImage, setFailedImage] = useState("");
  const visibleImage = imageOnly
    ? image && failedImage !== image ? image : ""
    : image && failedImage !== image ? image : "";
  if (visibleImage) {
    const imageWidth = variant === "detail" ? 800 : compact ? 160 : 300;
    const optimizedImage = optimizeCloudinaryImage(visibleImage, imageWidth);
    return <div className={`agri-product-art has-photo art-${product.tone} ${product.imageFit === "cover" ? "photo-cover" : "photo-contain"} ${compact ? "is-compact" : ""}`}>
      <Image className="agri-product-photo" src={optimizedImage} alt={product.imageAlt || product.name} fill sizes={variant === "detail" ? "(max-width: 760px) 92vw, 600px" : compact ? "72px" : "(max-width: 760px) 45vw, 300px"} loading={variant === "detail" ? "eager" : "lazy"} fetchPriority={variant === "detail" ? "high" : "auto"} decoding="async" unoptimized={optimizedImage.startsWith("http")} onLoad={() => onImageStatus?.("loaded")} onError={() => { setFailedImage(visibleImage); onImageStatus?.("failed"); }} />
    </div>;
  }
  if (imageOnly) return null;
  return <div className={`agri-product-art art-${product.art} art-${product.tone} ${compact ? "is-compact" : ""}`} aria-label={`${product.name} product illustration`}>
    {product.art === "bag" && <div className="art-bag"><div className="art-brand">{product.brand}</div><strong>{product.name.split(" ").slice(0, 2).join(" ")}</strong><span>{product.name.includes("Urea") ? "46% N" : "18:46:0"}</span><small>AGRICULTURE GRADE</small></div>}
    {product.art === "seed" && <div className="art-packet"><div className="art-brand">{product.brand.split(" ")[0]}</div><span>🌿</span><strong>{product.name.replace("Hybrid ", "")}</strong><small>HYBRID SEEDS</small></div>}
    {product.art === "bottle" && <div className="art-bottle"><i/><div><b>{product.brand}</b><strong>{product.name.split(" ").slice(-1)[0]}</strong><small>CROP CARE</small></div></div>}
    {product.art === "tractor" && <div className="art-machine">🚜<small>AGRI PRO</small></div>}
    {!compact && <span className="agri-art-spark">✳</span>}
  </div>;
}

function ProductCard({ product, onAdded, imageOnly = false, onImageStatus }: { product: MarketplaceProduct; onAdded?: () => void; imageOnly?: boolean; onImageStatus?: (status: "loaded" | "failed") => void }) {
  const wishlist = useWishlist();
  const liked = wishlist.some((item) => item.id === product.id);
  const outOfStock = ["out of stock", "unavailable"].includes(product.badge.toLowerCase());
  const discountPercent = product.mrp > product.price && product.mrp > 0 ? Math.round((1 - product.price / product.mrp) * 100) : 0;
  const priceNumber = (amount: number) => amount.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const money = (amount: number) => <span className="agri-money" aria-label={`INR ${priceNumber(amount)}`}><span className="agri-money-symbol" aria-hidden="true">₹</span><span>{priceNumber(amount)}</span></span>;
  const shareProduct = async () => {
    const productUrl = new URL(`/products/${encodeURIComponent(product.slug)}`, window.location.origin).toString();
    const message = `Check out ${product.name} on Agri-One:`;
    const shareData = { title: `${product.name} | Agri-One`, text: message, url: productUrl };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${message}\n${productUrl}`);
      window.alert("Product link copied. You can share it anywhere.");
    } catch {
      window.prompt("Copy this product link to share it", productUrl);
    }
  };
  return <article className={outOfStock ? "agri-product-card is-out-of-stock" : "agri-product-card"}><div className="agri-product-card-image"><Link href={"/products/" + product.slug}><ProductArt product={product} imageOnly={imageOnly} onImageStatus={onImageStatus}/></Link>{outOfStock ? <span className="agri-product-discount is-unavailable">Out of stock</span> : discountPercent > 0 && <span className="agri-product-discount">{discountPercent}% OFF</span>}<button className={liked ? "agri-favorite is-favorite" : "agri-favorite"} onClick={() => toggleWishlistProduct(product)} aria-label={liked ? "Remove from wishlist" : "Add to wishlist"}>{liked ? "\u2665" : "\u2661"}</button><button type="button" className="agri-product-share" onClick={(event) => { event.stopPropagation(); void shareProduct(); }} aria-label={`Share ${product.name}`} title="Share product"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 12 8-5M8 12l8 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><circle cx="6" cy="12" r="3" fill="currentColor"/><circle cx="18" cy="5" r="3" fill="currentColor"/><circle cx="18" cy="19" r="3" fill="currentColor"/></svg></button>
</div><div className="agri-product-info"><Link href={"/products/" + product.slug}><h3>{product.name}</h3></Link><div className="agri-card-details"><span className="agri-card-brand"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6.1 8 2l6 4.1v7.4H2zM5 13.5V8h6v5.5M5 5.5h.01M8 5.5h.01M11 5.5h.01"/></svg>{product.brand}</span><span className="agri-card-pack">{product.pack}</span></div><div className="agri-card-prices"><strong className="agri-card-price">{money(product.price)}</strong>{product.mrp > 0 && product.mrp >= product.price && <del>{money(product.mrp)}</del>}</div><button className="agri-outline-button agri-add-button" disabled={outOfStock} onClick={() => { if (outOfStock) return; addCartItem(product.id, 1, product); onAdded?.(); }}>{outOfStock ? "Out of stock" : "\u{1F6D2}  Add to Cart"}</button></div></article>;
}

function SectionHeading({ icon, title, href, action, titleAddon }: { icon: string; title: string; href?: string; action?: string; titleAddon?: string }) {
  const iconContent = icon === "category" ? <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg> : icon;
  return <div className="agri-section-heading"><h2>{icon && <span className={icon === "category" ? "agri-heading-category-icon" : undefined}>{iconContent}</span>}{title}{titleAddon && <span className="agri-section-heading-addon" lang="bn">({titleAddon})</span>}</h2>{href && <Link className="agri-section-heading-action" href={href}><span>{action ?? "View All"}</span><b aria-hidden="true">→</b></Link>}</div>;
}

const SHARED_HOME_CATEGORY_ORDER = ["seeds", "fertilizers", "pesticides", "equipment"] as const;
const SHARED_HOME_SECTION_ORDER = ["pesticides", "equipment", "fertilizers", "seeds"] as const;
const HOME_SECTION_CATEGORY_PATTERN: Record<(typeof SHARED_HOME_SECTION_ORDER)[number], RegExp> = {
  pesticides: /pesticid|insecticid|fungicid|herbicid|crop.?protect/i,
  equipment: /equipment|tool|implement|irrigation/i,
  fertilizers: /fertiliz|manure/i,
  seeds: /seed/i,
};

function HomeProductRow({ title, products, onAdded, categoryKey, uploadedPhotosOnly = false }: { title: string; products: MarketplaceProduct[]; onAdded: () => void; categoryKey?: (typeof SHARED_HOME_SECTION_ORDER)[number]; uploadedPhotosOnly?: boolean }) {
  const [failedPhotoIds, setFailedPhotoIds] = useState<string[]>([]);
  const visibleProducts = uploadedPhotosOnly ? products.filter((product) => Boolean(product.image) && !failedPhotoIds.includes(product.id)) : products;
  if (!visibleProducts.length) return null;
  const compactTitle = title.replace(/\s*\([^)]*\)/g, " ").replace(/\s+products\s*$/i, "").replace(/\s+/g, " ").trim();
  const bengaliTitle = categoryKey ? HOME_CATEGORY_CARDS.find((category) => category.slug === categoryKey)?.bengali : undefined;
  return <section className="agri-home-section agri-home-products"><SectionHeading icon="" title={compactTitle} titleAddon={bengaliTitle} href="/products" action="View All"/><div className="agri-product-grid">{visibleProducts.map((product) => <ProductCard key={product.id} product={product} onAdded={onAdded} imageOnly={uploadedPhotosOnly} onImageStatus={uploadedPhotosOnly ? (status) => { if (status === "failed") setFailedPhotoIds((current) => current.includes(product.id) ? current : [...current, product.id]); } : undefined}/>)}</div></section>;
}

function HomeSidebar({ categories, promotions }: { categories: Array<{ slug: string; name: string }>; promotions: CatalogPromotion[] }) {
  const promotion = promotions[0];
  return <aside className="agri-home-sidebar" aria-label="Shop highlights">
    <article className="agri-home-side-offer">
      <span className="agri-home-side-eyebrow">{promotion ? "CURRENT OFFER" : "AGRI-ONE PICKS"}</span>
      <h3>{promotion?.title ?? "Good products for every season"}</h3>
      <p>{promotion?.body ?? "Explore trusted farm inputs and equipment, all in one place."}</p>
      {promotion ? <small>Offer ends {new Date(promotion.endsAt).toLocaleDateString("en-IN")}</small> : <small>Browse products selected for your business</small>}
      <Link href="/products">{promotion ? "Shop this offer" : "Explore products"} <b>→</b></Link>
    </article>
    <section className="agri-home-side-categories">
      <header><span>QUICK SHOP</span><h3>Popular categories</h3></header>
      {categories.slice(0, 4).map((category) => <Link href={`/products?category=${category.slug}`} key={category.slug}><span>{category.name}</span><b>→</b></Link>)}
      <Link className="agri-home-side-all" href="/categories">All categories <b>→</b></Link>
    </section>

  </aside>;
}

export function MarketplaceHome({ initialProducts }: { initialProducts?: MarketplaceProduct[] }) {
  const communityStats = useCommunityStats();
  const [heroSlide, setHeroSlide] = useState(0);
  const [toast, setToast] = useState("");
  const [progressProducts, setProgressProducts] = useState<MarketplaceProduct[]>([]);
  const homeProductsQuery = useCatalogProductsQuery({ initialData: initialProducts, onProgress: (items) => setProgressProducts((current) => mergeMarketplaceProducts(current, items)) });
  const homeProducts = homeProductsQuery.data ?? progressProducts;
  const homeCategoryImages = useCatalogHomeCategoryImagesQuery().data ?? {};
  const activeCategories = useCatalogCategoriesQuery().data ?? EMPTY_CATALOG_CATEGORIES;
  const promotions = useCatalogPromotionsQuery().data ?? [];
  const homeBrands = useCatalogBrandsQuery().data ?? EMPTY_CATALOG_BRANDS;
  const homePosters = useCatalogHomePostersQuery().data ?? EMPTY_HOME_POSTERS;
  const heroBannerOverrides = useCatalogHeroOverridesQuery().data ?? EMPTY_HERO_OVERRIDES;
  const homeProductSections = useCatalogHomeSectionsQuery().data ?? null;
  const topSelling = useCatalogTopSellingQuery().data ?? null;
  const catalogError = homeProductsQuery.error instanceof Error ? homeProductsQuery.error.message : "";
  const heroBanners = useMemo(() => homePosters.length
    ? homePosters.map((poster) => ({ src: poster.imageUrl.startsWith("http") ? poster.imageUrl : `${API_ORIGIN()}${poster.imageUrl}`, alt: poster.title || "Agri-One offer", id: poster.id }))
    : HOME_BANNERS.map((banner, index) => {
      const override = heroBannerOverrides.find((item) => item.id === `banner-${index + 1}`);
      const src = override ? (override.imageUrl.startsWith("http") ? override.imageUrl : `${API_ORIGIN()}${override.imageUrl}`) : banner.src;
      return { ...banner, src, id: banner.src };
    }), [heroBannerOverrides, homePosters]);
  const activeHeroSlide = heroBanners.length ? heroSlide % heroBanners.length : 0;
  useEffect(() => {
    if (heroBanners.length < 2) return;
    const timer = window.setInterval(() => setHeroSlide((current) => (current + 1) % heroBanners.length), 4200);
    return () => window.clearInterval(timer);
  }, [heroBanners.length]);
  useEffect(() => {
    if (homeProductsQuery.data) syncCartProductSnapshots(homeProductsQuery.data, true);
  }, [homeProductsQuery.data]);
  const added = () => { setToast("Added to your cart"); window.setTimeout(() => setToast(""), 1800); };
  const moveHero = (offset: number) => setHeroSlide((current) => (current + offset + heroBanners.length) % heroBanners.length);
  const latestProducts = useMemo(() => {
    const popularIds = new Set(homeProducts.slice(0, 8).map((product) => product.id));
    return [...homeProducts]
      .sort((a, b) => (Date.parse(b.createdAt ?? "") || 0) - (Date.parse(a.createdAt ?? "") || 0))
      .filter((product) => !popularIds.has(product.id) && Boolean(product.image));
  }, [homeProducts]);
  const homeCategories = useMemo(() => SHARED_HOME_CATEGORY_ORDER.flatMap((slug) => {
    const category = activeCategories.find((item) => item.slug === slug);
    if (!category) return [];
    const media = HOME_CATEGORY_CARDS.find((item) => item.slug === category.slug);
    const productImage = homeProducts.find((product) => product.category === category.name && product.image)?.image ?? "";
    return [{
      slug: category.slug,
      name: slug === "equipment" ? "Agro Tools" : category.name,
      bengali: media?.bengali ?? "",
      description: category.description || media?.description || `Explore ${category.name.toLowerCase()} products`,
      image: slug === "equipment" ? productImage || media?.image || "" : media?.image || productImage,
      alt: media?.alt ?? `${category.name} products`,
    }];
  }), [activeCategories, homeProducts]);
  const featuredRows = useMemo(() => homeProductSections ? SHARED_HOME_SECTION_ORDER.flatMap((key) => {
    const config = homeProductSections[key];
    if (!config.enabled) return [];
    const products = config.productIds.length
      ? config.productIds.map((id) => homeProducts.find((product) => product.id === id)).filter((product): product is MarketplaceProduct => Boolean(product))
      : homeProducts.filter((product) => HOME_SECTION_CATEGORY_PATTERN[key].test(`${product.category} ${product.name}`));
    return [{ key, title: config.title, products }];
  }) : [], [homeProductSections, homeProducts]);
  const primaryFeaturedRow = featuredRows.find((row) => row.products.length > 0);
  const secondaryFeaturedRows = featuredRows.filter((row) => row !== primaryFeaturedRow);
  const primaryHomeTitle = primaryFeaturedRow?.title ?? (topSelling?.enabled ? topSelling.title : "");
  const primaryHomeProducts = primaryFeaturedRow?.products ?? (topSelling?.enabled ? topSelling.products : []);
  return <AgriSite><main>
    <section className="agri-hero"><div className="agri-hero-carousel" role="region" aria-roledescription="carousel" aria-label="Agri-One featured banners"><div className="agri-hero-track" style={{ transform: `translateX(-${activeHeroSlide * 100}%)` }}>{heroBanners.map((banner, index) => <div className={`agri-hero-slide ${activeHeroSlide === index ? "is-active" : ""}`} key={banner.id} aria-hidden={activeHeroSlide !== index}><Link className="agri-hero-banner" href="/products" tabIndex={activeHeroSlide === index ? 0 : -1} aria-label={`Shop products from banner ${index + 1}`}><Image src={optimizeCloudinaryImage(banner.src, 1600)} alt={banner.alt} width={1600} height={500} priority={index === 0} unoptimized={!banner.src.startsWith("/")} /></Link></div>)}</div>{heroBanners.length > 1 && <><button className="agri-carousel-arrow agri-carousel-prev" type="button" aria-label="Previous banner" onClick={() => moveHero(-1)}>&#8249;</button><button className="agri-carousel-arrow agri-carousel-next" type="button" aria-label="Next banner" onClick={() => moveHero(1)}>&#8250;</button><div className="agri-carousel-dots" aria-label="Choose a banner">{heroBanners.map((banner, index) => <button key={banner.id} type="button" className={activeHeroSlide === index ? "is-active" : ""} aria-label={`Show banner ${index + 1}`} aria-current={activeHeroSlide === index ? "true" : undefined} onClick={() => setHeroSlide(index)} />)}</div></>}</div></section>
    <div className="agri-container agri-home-content">{catalogError && <div className="agri-empty" role="alert">Live products could not load. Check the API connection and refresh the page. ({catalogError})</div>}<section className="agri-home-section agri-home-category-section"><div className="agri-home-category-heading"><SectionHeading icon="category" title="All Categories"/><Link className="agri-category-all-products" href="/products">All Products <b aria-hidden="true">→</b></Link></div><div className="agri-category-feature-grid">{homeCategories.map((category) => { const uploadedImage = homeCategoryImages[category.slug]; const image = uploadedImage ? (uploadedImage.startsWith("http") ? uploadedImage : `${API_ORIGIN()}${uploadedImage}`) : category.image; const displayedImage = image ? optimizeCloudinaryImage(image, 700) : ""; return <Link className="agri-category-feature-card" href={`/products?category=${category.slug}`} key={category.slug}><span className="agri-category-feature-art">{image ? <><Image className="agri-category-feature-backdrop" src={displayedImage} alt="" aria-hidden="true" fill sizes="(max-width: 760px) 90vw, (max-width: 1050px) 46vw, 25vw" unoptimized={image.startsWith("http")}/><Image className="agri-category-feature-main" src={displayedImage} alt={category.alt} fill sizes="(max-width: 760px) 90vw, (max-width: 1050px) 46vw, 25vw" unoptimized={image.startsWith("http")} onError={(event) => { if (category.image && event.currentTarget.src !== new URL(category.image, window.location.href).href) event.currentTarget.src = category.image; else event.currentTarget.style.visibility = "hidden"; }}/></> : <span aria-hidden="true">🚜</span>}</span><span className="agri-category-feature-copy"><span className="agri-category-bengali" lang="bn">{category.bengali}</span><strong>{category.name}</strong><span className="agri-category-view-all">View All <b aria-hidden="true">→</b></span></span></Link>; })}</div></section>
    {(primaryHomeProducts.length > 0 || secondaryFeaturedRows.length > 0) && <div className="agri-home-feature-layout"><div className="agri-home-feature-main">{primaryHomeProducts.length > 0 && <HomeProductRow title={primaryHomeTitle} products={primaryHomeProducts} onAdded={added} categoryKey={primaryFeaturedRow?.key} uploadedPhotosOnly/>}{secondaryFeaturedRows.map((row) => <HomeProductRow key={row.key} title={row.title} products={row.products} onAdded={added} categoryKey={row.key} uploadedPhotosOnly/>)}{primaryFeaturedRow && topSelling?.enabled && <HomeProductRow title={topSelling.title} products={topSelling.products} onAdded={added} uploadedPhotosOnly/>}</div><HomeSidebar categories={homeCategories} promotions={promotions}/></div>}<section className="agri-home-section agri-home-brand-section"><SectionHeading icon="" title="Shop by Trusted Brand" href="/brands" action="View All Brands"/><div className="agri-home-brand-grid">{homeBrands.slice(0, 10).map((brand) => { const logo = brand.imageUrl ? (brand.imageUrl.startsWith("http") ? brand.imageUrl : `${API_ORIGIN()}${brand.imageUrl}`) : ""; return <Link className="agri-home-brand-card" href={`/products?search=${encodeURIComponent(brand.name)}`} key={brand.id}><span className={logo ? "has-image" : ""}>{logo ? <Image src={optimizeCloudinaryImage(logo, 160)} alt={`${brand.name} logo`} width={72} height={72} unoptimized/> : brand.name.slice(0, 1)}</span><div><strong>{brand.name}</strong>{brand.description && <small>{brand.description}</small>}</div></Link>; })}</div></section><section className="agri-home-section agri-home-products"><SectionHeading icon="" title="New Arrivals" href="/products" action="Explore All"/><div className="agri-product-grid">{latestProducts.map((product) => <ProductCard key={`new-${product.id}`} product={product} onAdded={added} imageOnly/>)}</div></section><section className="agri-home-wholesale-section"><aside className="agri-wholesale-promo"><div className="agri-wholesale-copy"><span>FOR RETAILERS &amp; DEALERS</span><h3>Get <em>Wholesale<br/>Price</em></h3><p>Better margins for your business.</p><Link href="/retailer">Apply Now</Link></div><div className="agri-wholesale-map-panel"><div className="agri-wholesale-map-heading"><div><span>AGRI-ONE SERVICE AREA</span><strong>Cooch Behar &amp; Alipurduar</strong></div><a href={"https://www.google.com/maps/search/?api=1&query=Cooch+Behar%2C+West+Bengal"} target="_blank" rel="noreferrer">Open map ↗</a></div><iframe title="Agri-One service area map near Cooch Behar, West Bengal" src={"https://www.google.com/maps?q=Cooch+Behar%2C+West+Bengal&output=embed"} loading="lazy" referrerPolicy="no-referrer-when-downgrade"/></div></aside></section><div className="agri-home-all-products"><Link className="agri-primary-button" href="/products">Browse All Products</Link></div></div>

    <section className="agri-container agri-community-counts" aria-label="Our community"><div className="agri-community-counts-heading"><span>GROWING TOGETHER</span><h3>Our community</h3></div><div className="agri-community-counts-grid"><article><strong><AnimatedCommunityCount value={communityStats.farmers} showPlus/></strong><span>Farmers with us</span></article><article><strong><AnimatedCommunityCount value={communityStats.retailers} showPlus/></strong><span>Retailers with us</span></article><article><strong><AnimatedCommunityCount value={communityStats.suppliers} showPlus/></strong><span>Suppliers with us</span></article></div></section>
  </main>{toast && <div className="agri-toast" role="status">✓ {toast}</div>}</AgriSite>;
}

export function ProductsListingPage({ initialCategory = "All Products", initialSearch = "", initialProducts }: { initialCategory?: string; initialSearch?: string; initialProducts?: MarketplaceProduct[] }) {
  const [category, setCategory] = useState(initialCategory);
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [sort, setSort] = useState("Popular");
  const [priceLimit, setPriceLimit] = useState(2500);
  const [priceFilterTouched, setPriceFilterTouched] = useState(false);
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState("");
  const [progressProducts, setProgressProducts] = useState<MarketplaceProduct[]>([]);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 100);
    return () => window.clearTimeout(timer);
  }, [search]);
  const categorySlug = category === "All Products" ? undefined : category.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const initialCategorySlug = initialCategory === "All Products" ? undefined : initialCategory?.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const productsQuery = useCatalogProductsQuery({
    category: categorySlug,
    search: debouncedSearch,
    initialData: categorySlug === initialCategorySlug && debouncedSearch.trim() === initialSearch.trim() ? initialProducts : undefined,
    onProgress: (items) => setProgressProducts((current) => mergeMarketplaceProducts(current, items)),
  });
  const categoriesQuery = useCatalogCategoriesQuery();
  const catalogProducts = productsQuery.data ?? progressProducts;
  const catalogCategories = categoriesQuery.data ?? EMPTY_CATALOG_CATEGORIES;
  const catalogError = productsQuery.error instanceof Error ? productsQuery.error.message : "";
  useEffect(() => {
    if (productsQuery.data) syncCartProductSnapshots(productsQuery.data, !categorySlug && !debouncedSearch.trim());
  }, [productsQuery.data, categorySlug, debouncedSearch]);
  const sourceProducts = catalogProducts ?? EMPTY_MARKETPLACE_PRODUCTS;
  const visible = useMemo(() => {
    const categorySlug = category.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const applyPriceFilter = !search.trim() || priceFilterTouched;
    const rows = sourceProducts.filter((product) => (category === "All Products" || product.category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") === categorySlug) && (!applyPriceFilter || product.price <= priceLimit) && `${product.name} ${product.brand} ${product.category}`.toLowerCase().includes(search.trim().toLowerCase()));
    if (sort === "Price: Low to High") rows.sort((a, b) => a.price - b.price);
    if (sort === "Price: High to Low") rows.sort((a, b) => b.price - a.price);
    return rows;
  }, [category, priceFilterTouched, priceLimit, search, sort, sourceProducts]);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const paged = visible.slice((page - 1) * pageSize, page * pageSize);
  const categoryNames = catalogCategories.map((item) => item.name);
  return <AgriSite><main className="agri-container agri-listing-page"><PageBanner title="Our Products" subtitle="Premium quality agricultural products for every farm" showEyebrow={false} showSubtitle={false}/><div className="agri-listing-layout"><aside className="agri-filter-panel"><h3>Categories</h3>{["All Products", ...categoryNames].map((name) => <button key={name} className={(category === "All Products" ? name === "All Products" : category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") === name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")) ? "is-active" : ""} onClick={() => { setCategory(name); setPage(1); }}><span>◉</span>{name}</button>)}<hr/><h3>Price up to {formatRupees(priceLimit)}</h3><input type="range" min="100" max="2500" step="50" value={priceLimit} onChange={(event) => { setPriceFilterTouched(true); setPriceLimit(Number(event.target.value)); setPage(1); }}/><div className="agri-price-range"><span>₹100</span><span>₹2,500+</span></div></aside><section className="agri-listing-results"><div className="agri-listing-toolbar"><label>⌕ <input placeholder="Search products..." value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }}/></label><span>{visible.length} products</span><select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}><option>Popular</option><option>Price: Low to High</option><option>Price: High to Low</option></select></div>{catalogError && <div className="agri-empty" role="alert">Live catalogue could not load. Refresh the page after the API reconnects. ({catalogError})</div>}{catalogProducts === null && <div className="admin-loading">Loading live products...</div>}<div className="agri-product-grid">{paged.map((product) => <ProductCard key={product.id} product={product} onAdded={() => { setToast("Added to your cart"); window.setTimeout(() => setToast(""), 1600); }}/>)}</div>{catalogProducts !== null && !catalogError && visible.length === 0 && <div className="agri-empty">No live products found. Try another search or category.</div>}<div className="agri-pagination"><button disabled={page === 1} onClick={() => setPage(Math.max(1, page - 1))}>&#8249;</button>{Array.from({ length: pageCount }, (_, index) => <button key={index + 1} className={page === index + 1 ? "is-current" : ""} onClick={() => setPage(index + 1)}>{index + 1}</button>)}<button disabled={page === pageCount} onClick={() => setPage(Math.min(pageCount, page + 1))}>&#8250;</button></div></section></div></main>{toast && <div className="agri-toast">✓ {toast}</div>}</AgriSite>;
}

export function CategoriesLandingPage() {
  const liveCategories = useCatalogCategoriesQuery().data ?? EMPTY_CATALOG_CATEGORIES;
  const [progressProducts, setProgressProducts] = useState<MarketplaceProduct[]>([]);
  const categoryProducts = useCatalogProductsQuery({ onProgress: (items) => setProgressProducts((current) => mergeMarketplaceProducts(current, items)) }).data ?? progressProducts;
  const homeCategoryImages = useCatalogHomeCategoryImagesQuery().data ?? {};
  const normalizeCategory = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const categories = [...liveCategories.map((category) => {
    const match = marketplaceCategories.find((item) => item.name.toLowerCase() === category.name.toLowerCase());
    const uploadedImage = homeCategoryImages[category.slug];
    const categoryCardImage = uploadedImage ? (uploadedImage.startsWith("http") ? uploadedImage : `${API_ORIGIN()}${uploadedImage}`) : "";
    const matchesCategory = (product: MarketplaceProduct) => normalizeCategory(product.category) === category.slug;
    const productImage = categoryProducts.find((product) => matchesCategory(product) && product.images?.length)?.images?.[0] ?? categoryProducts.find((product) => matchesCategory(product) && product.image)?.image ?? "";
    return { name: category.name, slug: category.slug, icon: match?.icon ?? "🌱", tone: match?.tone ?? "mint", image: categoryCardImage || productImage };
  }), { name: "All Products", slug: "", icon: "▦", tone: "sky", image: "" }];
  return <AgriSite><main className="agri-container"><PageBanner title="Categories" subtitle="Find the right products for your farm" variant="category" showEyebrow={false}/><section className="agri-category-page"><aside><h3>All Categories</h3>{categories.map((item) => <Link key={item.slug || item.name} href={!item.slug ? "/products" : `/products?category=${encodeURIComponent(item.slug)}`}>◉ &nbsp;{item.name}</Link>)}</aside><div><div className="agri-category-grid">{categories.map((item) => <Link className={`agri-category-large tone-${item.tone}`} key={item.slug || item.name} href={!item.slug ? "/products" : `/products?category=${encodeURIComponent(item.slug)}`}><span className={item.image ? "agri-category-card-image" : ""}>{item.image ? <Image src={optimizeCloudinaryImage(item.image, 300)} alt={`${item.name} products`} width={110} height={84} sizes="(max-width: 760px) 40vw, 110px" unoptimized={item.image.startsWith("http")}/> : item.icon}</span><strong>{item.name}</strong><small>Explore products →</small></Link>)}</div><div className="agri-smart-banner"><span>🍃</span><strong>Smart Farming for a Better Tomorrow</strong><Link href="/products">Shop Now →</Link></div></div></section></main></AgriSite>;
}

export function BrandsLandingPage() {
  const brandsQuery = useCatalogBrandsQuery();
  const brands = brandsQuery.data ?? EMPTY_CATALOG_BRANDS;
  const error = brandsQuery.error instanceof Error ? brandsQuery.error.message : "";
  return <AgriSite><main className="agri-container"><PageBanner title="Trusted Brands" subtitle="Live brands from the Agri-One catalogue" variant="brands"/>{error && <div className="agri-empty" role="alert">Live brands could not load. Refresh the page after the API reconnects. ({error})</div>}{brands.length ? <section className="agri-home-section"><div className="agri-home-brand-grid">{brands.map((brand) => { const logo = brand.imageUrl ? (brand.imageUrl.startsWith("http") ? brand.imageUrl : `${API_ORIGIN()}${brand.imageUrl}`) : ""; return <Link className="agri-home-brand-card" href={`/products?search=${encodeURIComponent(brand.name)}`} key={brand.id}><span className={logo ? "has-image" : ""}>{logo ? <Image src={optimizeCloudinaryImage(logo, 160)} alt={`${brand.name} logo`} width={72} height={72} unoptimized/> : brand.name.slice(0, 1)}</span><div><strong>{brand.name}</strong>{brand.description && <small>{brand.description}</small>}</div></Link>; })}</div></section> : !error && <div className="agri-empty">No active brands are in the live catalogue yet.</div>}</main></AgriSite>;
}

function PageBanner({ title, subtitle, variant = "products", showEyebrow = true, showSubtitle = true }: { title: string; subtitle: string; variant?: string; showEyebrow?: boolean; showSubtitle?: boolean }) {
  return <section className={`agri-page-banner banner-${variant}`}><div>{showEyebrow && <span>AGRI-ONE MARKETPLACE</span>}<h1>{title}</h1>{showSubtitle && <p>{subtitle}</p>}</div></section>;
}

export function ProductDetailsPage({ slug, initialProduct }: { slug: string; initialProduct?: MarketplaceProduct }) {
  const router = useRouter();
  const productQuery = useCatalogProductQuery(slug, initialProduct);
  const relatedQuery = useCatalogProductsQuery({});
  const catalogProduct = productQuery.data ?? null;
  const relatedProducts = relatedQuery.data?.filter((product) => product.slug !== slug).slice(0, 4) ?? [];
  const catalogLoading = productQuery.isPending;
  const catalogError = productQuery.error instanceof Error ? productQuery.error.message : "";
  const catalogUnavailable = catalogError.includes("(404)");
  const [selectedOfferId, setSelectedOfferId] = useState("");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedCase, setSelectedCase] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [deliveryAddress, setDeliveryAddress] = useState({ district: "", shopName: "", village: "", mobile: "", pinCode: "" });
  const [isAddressFormOpen, setIsAddressFormOpen] = useState(false);
  const [isAddressSaved, setIsAddressSaved] = useState(false);
  const [deliveryMessage, setDeliveryMessage] = useState("");
  const [tab, setTab] = useState("Description");
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!catalogProduct) return;
    setSelectedOfferId(catalogProduct.offerId ?? catalogProduct.variants?.[0]?.offerId ?? "");
    setSelectedImageIndex(0);
    setSelectedCase(false);
    setQuantity(1);
  }, [catalogProduct?.id, catalogProduct?.variants?.length]);
  useEffect(() => {
    try {
      const rawAddress = window.sessionStorage.getItem("agri-one-checkout-address");
      if (!rawAddress) return;
      const address = JSON.parse(rawAddress) as { district?: unknown; shopName?: unknown; village?: unknown; mobile?: unknown; pinCode?: unknown };
      if (![address.district, address.shopName, address.village, address.mobile, address.pinCode].every((value) => typeof value === "string" && value.trim())) return;
      if (typeof address.pinCode !== "string" || !/^\d{6}$/.test(address.pinCode)) return;
      if (typeof address.mobile !== "string" || address.mobile.replace(/\D/g, "").length < 10) return;
      setDeliveryAddress({ district: address.district as string, shopName: address.shopName as string, village: address.village as string, mobile: address.mobile as string, pinCode: address.pinCode });
      setIsAddressSaved(true);
    } catch { /* Keep the address form empty if saved details cannot be read. */ }
  }, []);
  useEffect(() => {
    if (productQuery.data) syncCartProductSnapshots([productQuery.data]);
  }, [productQuery.data]);
  useEffect(() => {
    if (catalogUnavailable) removeUnavailableCartProduct(slug);
  }, [catalogUnavailable, slug]);

  if (catalogLoading) return <AgriSite><main className="agri-container agri-details-page"><div className="admin-loading">Loading live product details...</div></main></AgriSite>;
  if (catalogUnavailable) return <AgriSite><main className="agri-container agri-details-page"><div className="agri-empty"><h1>Product unavailable</h1><p>This product is no longer available in the Agri-One catalogue.</p><Link className="agri-primary-button" href="/products">Browse products</Link></div></main></AgriSite>;
  if (catalogError || !catalogProduct) return <AgriSite><main className="agri-container agri-details-page"><div className="agri-empty" role="alert"><h1>Product details are unavailable</h1><p>{catalogError || "This product could not be loaded from the live catalogue."}</p><button className="agri-outline-button" onClick={() => void productQuery.refetch()}>Retry</button></div></main></AgriSite>;

  const variants = catalogProduct.variants ?? [];
  const selectedVariant = variants.find((variant) => variant.offerId === selectedOfferId)
    ?? variants.find((variant) => variant.offerId === catalogProduct.offerId)
    ?? variants[0];
  const variantImage = selectedVariant?.imageUrl
    ? selectedVariant.imageUrl.startsWith("http") ? selectedVariant.imageUrl : getApiOrigin() + selectedVariant.imageUrl
    : "";
  const product: MarketplaceProduct = selectedVariant ? {
    ...catalogProduct,
    offerId: selectedVariant.offerId,
    pack: selectedVariant.pack,
    price: selectedVariant.price,
    mrp: selectedVariant.mrp,
    badge: selectedVariant.availableStock >= selectedVariant.minimumOrderQuantity ? "In stock" : "Unavailable",
    image: variantImage || catalogProduct.image,
  } : catalogProduct;
  const productDescription = product.description?.trim();
  const hasUsefulProductDescription = Boolean(productDescription && !/^approved product from the agri-one catalogue\.?$/i.test(productDescription));
  const productImages = [...new Set([...(variantImage ? [variantImage] : []), ...(product.images?.length ? product.images : product.image ? [product.image] : [])])];
  const selectedImage = productImages[selectedImageIndex] ?? productImages[0];
  const casePackCount = selectedVariant?.piecesPerCase && selectedVariant.piecesPerCase > 0 ? selectedVariant.piecesPerCase : 0;
  const minQuantity = selectedVariant?.minimumOrderQuantity ?? 1;
  const orderMultiplier = selectedCase && casePackCount ? casePackCount : 1;
  const outOfStock = selectedVariant
    ? selectedVariant.availableStock < minQuantity * orderMultiplier
    : ["out of stock", "unavailable"].includes(product.badge.toLowerCase());
  const priceNumber = (amount: number) => formatRupees(amount);
  const changeDeliveryAddress = (field: keyof typeof deliveryAddress, value: string) => {
    setDeliveryAddress((current) => ({ ...current, [field]: value }));
    setIsAddressSaved(false);
    setDeliveryMessage("");
  };
  const addSelectedToCart = () => {
    if (outOfStock) return;
    addCartItem(product.id, quantity * orderMultiplier, product);
    setToast("Added to your cart");
    window.setTimeout(() => setToast(""), 1600);
  };
  const buy = () => {
    if (outOfStock) return;
    if (!isAddressSaved || isAddressFormOpen) {
      setIsAddressFormOpen(true);
      setDeliveryMessage("Add and save your delivery address before continuing to checkout.");
      return;
    }
    addCartItem(product.id, quantity * orderMultiplier, product);
    router.push("/checkout");
  };

  return <AgriSite>
    <main className="agri-container agri-details-page">
      <button className="agri-back-button" type="button" onClick={() => { if (window.history.length > 1) router.back(); else router.push("/products"); }}><span aria-hidden="true">&#8592;</span> Back</button>
      <section className="agri-detail-card">
        <div className={`agri-detail-gallery ${productImages.length > 1 ? "has-thumbnails" : "is-single-image"}`}>
          {productImages.length > 1 && <div className="agri-detail-thumb-rail" aria-label="Product photos">
            {productImages.map((image, index) => {
              const thumb = optimizeCloudinaryImage(image, 140);
              return <button className={selectedImageIndex === index ? "is-selected" : ""} type="button" key={image + index} aria-label={"View product photo " + (index + 1)} aria-pressed={selectedImageIndex === index} onClick={() => setSelectedImageIndex(index)}>
                <Image src={thumb} alt={product.name + " photo " + (index + 1)} width={88} height={88} sizes="88px" loading="lazy" unoptimized={thumb.startsWith("http")}/>
              </button>;
            })}
          </div>}
          <div className="agri-detail-main-image">
            {selectedImage ? <Image key={`${product.id}-${selectedVariant?.offerId ?? "product"}-${selectedImage}`} className="agri-detail-full-photo" src={optimizeCloudinaryImage(selectedImage, 1200)} alt={product.imageAlt || product.name} width={1200} height={1200} sizes="(max-width: 1100px) 96vw, 48vw" priority unoptimized={selectedImage.startsWith("http")}/> : <ProductArt product={product} variant="detail"/>}
            {productImages.length > 1 && <>
              <button className="agri-detail-image-arrow is-prev" type="button" aria-label="Previous product image" onClick={() => setSelectedImageIndex((selectedImageIndex - 1 + productImages.length) % productImages.length)}>&#8249;</button>
              <button className="agri-detail-image-arrow is-next" type="button" aria-label="Next product image" onClick={() => setSelectedImageIndex((selectedImageIndex + 1) % productImages.length)}>&#8250;</button>
            </>}
          </div>
        </div>
        <div className="agri-detail-copy">
          <h1>{product.name}</h1>
          <p className="agri-detail-brand">{product.brand}</p>
          {hasUsefulProductDescription && <p className="agri-detail-description">{productDescription}</p>}
          <form className="agri-delivery-check" onSubmit={(event) => {
            event.preventDefault();
            const complete = Object.values(deliveryAddress).every((value) => value.trim()) && deliveryAddress.mobile.replace(/\D/g, "").length >= 10 && /^\d{6}$/.test(deliveryAddress.pinCode);
            if (complete) {
              setIsAddressSaved(true);
              setIsAddressFormOpen(false);
              setDeliveryMessage("Address saved.");
              try { window.sessionStorage.setItem("agri-one-checkout-address", JSON.stringify(deliveryAddress)); } catch { /* Keep this form usable when storage is unavailable. */ }
            } else setDeliveryMessage("Enter all address details, a valid 10-digit mobile number and a 6-digit PIN code.");
          }}>
            <details className="agri-address-details" open={isAddressFormOpen} onToggle={(event) => { const nextOpen = event.currentTarget.open; setIsAddressFormOpen(nextOpen); if (nextOpen) setDeliveryMessage(""); }}>
              <summary className="agri-delivery-heading"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg> Check delivery address</span><b>{isAddressSaved ? "Edit Address" : "Add Address"}</b></summary>
            <div className="agri-delivery-fields">
              <label>District<input required minLength={2} maxLength={100} placeholder="Enter district" value={deliveryAddress.district} onChange={(event) => changeDeliveryAddress("district", event.target.value)}/></label>
              <label>Shop name<input required minLength={2} maxLength={120} placeholder="Enter shop name" value={deliveryAddress.shopName} onChange={(event) => changeDeliveryAddress("shopName", event.target.value)}/></label>
              <label>Village<input required minLength={2} maxLength={100} placeholder="Enter village" value={deliveryAddress.village} onChange={(event) => changeDeliveryAddress("village", event.target.value)}/></label>
              <label>Mobile number<input required type="tel" inputMode="tel" minLength={10} maxLength={15} autoComplete="tel" placeholder="Enter mobile number" value={deliveryAddress.mobile} onChange={(event) => changeDeliveryAddress("mobile", event.target.value.replace(/[^\d+ -]/g, ""))}/></label>
              <label>PIN Code<input required inputMode="numeric" autoComplete="postal-code" maxLength={6} pattern="[0-9]{6}" placeholder="Enter 6-digit PIN code" value={deliveryAddress.pinCode} onChange={(event) => setDeliveryAddress({ ...deliveryAddress, pinCode: event.target.value.replace(/\D/g, "").slice(0, 6) })}/></label>
            </div>
            {isAddressFormOpen && <button className="agri-address-save" type="submit">Save Address</button>}
            {deliveryMessage && <small role="status">{deliveryMessage}</small>}
            </details>
            {isAddressSaved && !isAddressFormOpen && <div className="agri-delivery-saved" role="status"><span><small>District</small><b title={deliveryAddress.district}>{deliveryAddress.district}</b></span><span><small>Shop name</small><b title={deliveryAddress.shopName}>{deliveryAddress.shopName}</b></span><span><small>Village</small><b title={deliveryAddress.village}>{deliveryAddress.village}</b></span><span><small>Mobile number</small><b title={deliveryAddress.mobile}>{deliveryAddress.mobile}</b></span><span><small>PIN Code</small><b title={deliveryAddress.pinCode}>{deliveryAddress.pinCode}</b></span></div>}
          </form>
          {variants.length > 0 && <section className="agri-detail-size-section" aria-label="Choose product size">
            <h2>SIZE</h2>
            <div className="agri-detail-size-grid">
              {variants.map((variant) => {
                const available = variant.availableStock >= variant.minimumOrderQuantity;
                return <button className={variant.offerId === selectedVariant?.offerId ? "is-selected" : ""} type="button" key={variant.offerId} disabled={!available} aria-pressed={variant.offerId === selectedVariant?.offerId} onClick={() => { setSelectedOfferId(variant.offerId); setSelectedCase(false); setQuantity(variant.minimumOrderQuantity); setSelectedImageIndex(0); }}>
                  <strong>{variant.pack}</strong><b>{priceNumber(variant.price)}</b>
                  {!available && <small>Out of stock</small>}
                </button>;
              })}
            </div>
          </section>}
          {casePackCount > 0 && <section className="agri-detail-case-section" aria-label="Choose case pack">
            <h2>CASE</h2>
            <button className={selectedCase ? "is-selected" : ""} type="button" onClick={() => { setSelectedCase(!selectedCase); setQuantity(1); }} disabled={selectedVariant!.availableStock < casePackCount}>
              <strong>{casePackCount + " Nos"}</strong><b>{priceNumber(product.price * casePackCount)}</b>
            </button>
          </section>}
          <div className="agri-detail-purchase-row">
            <div className="agri-detail-quantity"><span>Quantity</span><button type="button" aria-label="Decrease quantity" onClick={() => setQuantity(Math.max(minQuantity, quantity - 1))}>&#8722;</button><b>{quantity}</b><button type="button" aria-label="Increase quantity" onClick={() => setQuantity(quantity + 1)}>+</button></div>
            <div className="agri-detail-actions">
              <button className="agri-primary-button agri-detail-add" type="button" disabled={outOfStock} onClick={addSelectedToCart}>{outOfStock ? "Out of stock" : "Add to Cart"}</button>
              <button className="agri-outline-button agri-buy-button" type="button" disabled={outOfStock || !isAddressSaved || isAddressFormOpen} onClick={buy}>Buy Now</button>
            </div>
            {!isAddressSaved && <small className="agri-checkout-address-message">Save your delivery address above to enable Buy Now.</small>}
          </div>
          <div className="agri-detail-promises"><span><b aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg></b><strong>Genuine Product</strong><small>100% original</small></span><span><b aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6z"/><path d="m9 12 2 2 4-4"/></svg></b><strong>Secure Payments</strong><small>Multiple payment options</small></span><span><b aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 6h11v12H3zM14 10h4l3 3v5h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg></b><strong>Fast Delivery</strong><small>Across India</small></span></div>
        </div>
      </section>
      <section className="agri-product-tabs">
        <div className="agri-tab-buttons">{["Description", "Specifications", "Reviews"].map((name) => <button className={tab === name ? "is-selected" : ""} key={name} onClick={() => setTab(name)}>{name}</button>)}</div>
        <div className="agri-tab-content">{tab === "Description" ? <p>{product.description} Agri-One sources products from verified sellers for a more confident shopping experience.</p> : tab === "Specifications" ? <div className="agri-spec-table"><span>Brand</span><b>{product.brand}</b><span>Pack size</span><b>{product.pack}</b><span>Category</span><b>{product.category}</b><span>Availability</span><b>{outOfStock ? "Out of stock" : "In stock"}</b></div> : <p>Rated {product.rating} out of 5 by {product.reviews} shoppers. Customer reviews will appear here.</p>}</div>
      </section>
      <section className="agri-home-section"><SectionHeading icon="??" title="You May Also Like" href="/products"/><div className="agri-product-grid agri-related-grid">{relatedProducts.map((item) => <ProductCard key={item.id} product={item}/>)}</div></section>
    </main>
    {toast && <div className="agri-toast">? {toast}</div>}
  </AgriSite>;
}

export function WishlistPage() {
  const products = useWishlist();
  return <AgriSite><main className="agri-container agri-wishlist-page"><header className="agri-wishlist-heading"><Link href="/" className="agri-cart-back-link" aria-label="Back to home" title="Back to home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6M9 12h12"/></svg></Link></header>{products.length ? <div className="agri-product-grid agri-wishlist-grid">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <section className="agri-wishlist-empty"><span aria-hidden="true">♡</span><h2>No favorite products yet</h2><p>Tap the heart on a product to save it here.</p><Link className="agri-primary-button" href="/products">Browse Products</Link></section>}</main></AgriSite>;
}

export function CartPage() {
  const cart = useCart();
  const items = cart.map((line) => ({ line, product: getCartProduct(line.id) })).filter((item): item is { line: CartLine; product: MarketplaceProduct } => Boolean(item.product));
  const deliveryPricingQuery = useCatalogDeliveryPricingQuery(); const subtotal = items.reduce((sum, item) => sum + item.product.price * item.line.quantity, 0); const deliveryFee = deliveryPricingQuery.data ? (subtotal > 0 && deliveryPricingQuery.data.enabled && (deliveryPricingQuery.data.freeAbove === null || subtotal < deliveryPricingQuery.data.freeAbove) ? deliveryPricingQuery.data.flatFee : 0) : null; const taxBreakdown = items.reduce((totals, { line, product }) => { const rate = Number(product.taxRate ?? 0); if (!Number.isFinite(rate) || rate <= 0) return totals; const gross = product.price * line.quantity; const tax = product.taxInclusivePrice ? gross - gross / (1 + rate / 100) : gross * rate / 100; const roundedTax = Math.round(tax * 100) / 100; return { tax: totals.tax + roundedTax, addedTax: totals.addedTax + (product.taxInclusivePrice ? 0 : roundedTax) }; }, { tax: 0, addedTax: 0 });
  const updateQuantity = (id: string, quantity: number) => { const next = cart.map((line) => line.id === id ? { ...line, quantity } : line).filter((line) => line.quantity > 0); saveCart(next); };
  return <AgriSite><main className="agri-container agri-cart-page"><div className="agri-breadcrumb agri-cart-breadcrumb"><Link href="/" className="agri-cart-back-link" aria-label="Back to home" title="Back to home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6M9 12h12" /></svg></Link></div><h1 className="agri-cart-title"><span>Your Cart</span><small>{items.length} {items.length === 1 ? "item" : "items"}</small></h1>{items.length === 0 ? <section className="agri-cart-empty-state" aria-label="Empty shopping cart"><span className="agri-cart-empty-icon" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M7 9h5l4.3 21.2a3 3 0 0 0 3 2.4h17.1a3 3 0 0 0 2.9-2.2L43 16H14"/><circle cx="20" cy="39" r="2.5"/><circle cx="35" cy="39" r="2.5"/><path d="M23 21h12m-6-6v12"/></svg></span><div><span className="agri-cart-empty-eyebrow">YOUR CART</span><h2>Your cart is empty</h2><p>Explore trusted farm products and find what you need for the season.</p><Link className="agri-cart-empty-action" href="/products">Explore Products <b aria-hidden="true">&#8594;</b></Link></div></section> : <div className="agri-cart-layout"><section className="agri-cart-lines">{items.map(({ line, product }) => <article className="agri-cart-line" key={line.id}><Link href={`/products/${product.slug}`}><ProductArt product={product} compact/></Link><div className="agri-cart-product"><Link href={`/products/${product.slug}`}><strong>{product.name}</strong></Link><small>{product.brand} · {product.pack}</small><span>In Stock</span></div><div className="agri-quantity"><button onClick={() => updateQuantity(line.id, line.quantity - 1)} aria-label={`Decrease ${product.name} quantity`}>−</button><b>{line.quantity}</b><button onClick={() => updateQuantity(line.id, line.quantity + 1)} aria-label={`Increase ${product.name} quantity`}>+</button></div><strong className="agri-cart-price">{formatRupees(product.price * line.quantity)}</strong><button className="agri-remove" onClick={() => updateQuantity(line.id, 0)} aria-label={`Remove ${product.name}`}>×</button></article>)}</section><aside className="agri-order-summary"><h2>Order Summary</h2><div><span>Subtotal</span><b>{formatRupees(subtotal)}</b></div><div><span>Delivery</span><b>{deliveryFee === null ? (deliveryPricingQuery.isError ? "Unavailable" : "Loading…") : deliveryFee === 0 ? "Free" : formatRupees(deliveryFee)}</b></div><div><span>Estimated GST</span><b>{formatRupees(taxBreakdown.tax)}</b></div><hr/><div className="agri-summary-total"><strong>Estimated total</strong><strong>{deliveryFee === null ? "—" : formatRupees(subtotal + deliveryFee + taxBreakdown.addedTax)}</strong></div><Link className="agri-primary-button" href="/checkout">Proceed to Checkout &#8594;</Link><small>GST uses admin product rates; discounts can adjust the estimate.</small></aside></div>}</main></AgriSite>;
}
function createCheckoutIdempotencyKey() {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function CheckoutPage() {
  const cart = useCart();
  const [placed, setPlaced] = useState("");
  const [placedOrderId, setPlacedOrderId] = useState("");
  const [placedTotal, setPlacedTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deliveryName, setDeliveryName] = useState("");
  const [deliveryPhone, setDeliveryPhone] = useState("");
  const [deliveryArea, setDeliveryArea] = useState("");
  const [deliveryDistrict, setDeliveryDistrict] = useState("");
  const [deliveryPinCode, setDeliveryPinCode] = useState("");
  const [hasCheckoutAddress, setHasCheckoutAddress] = useState(false);
  const [isCheckoutAddressEditing, setIsCheckoutAddressEditing] = useState(true);
  const [checkoutAddressMessage, setCheckoutAddressMessage] = useState("");

  const orderAttempt = useRef<{ signature: string; key: string } | null>(null);
  useEffect(() => {
    try {
      const rawAddress = window.sessionStorage.getItem("agri-one-checkout-address");
      if (!rawAddress) return;
      const address = JSON.parse(rawAddress) as { district?: unknown; shopName?: unknown; village?: unknown; mobile?: unknown; pinCode?: unknown };
      if (typeof address.shopName === "string") setDeliveryName(address.shopName);
      if (typeof address.mobile === "string") setDeliveryPhone(address.mobile);
      if (typeof address.village === "string") setDeliveryArea(address.village);
      if (typeof address.district === "string") setDeliveryDistrict(address.district);
      if (typeof address.pinCode === "string") setDeliveryPinCode(address.pinCode);
      const completeAddress = [address.shopName, address.mobile, address.village, address.district, address.pinCode].every((value) => typeof value === "string" && value.trim())
        && typeof address.mobile === "string" && address.mobile.replace(/\D/g, "").length >= 10
        && typeof address.pinCode === "string" && /^\d{6}$/.test(address.pinCode);
      setHasCheckoutAddress(completeAddress);
      setIsCheckoutAddressEditing(!completeAddress);
    } catch { /* Leave address fields empty if the saved checkout details are invalid. */ }
  }, []);
  const items = cart.map((line) => ({ line, product: getCartProduct(line.id) })).filter((item): item is { line: CartLine; product: MarketplaceProduct } => Boolean(item.product));
  const deliveryPricingQuery = useCatalogDeliveryPricingQuery();
  const promotionsQuery = useCatalogPromotionsQuery();
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.line.quantity, 0);
  const orderQuantity = items.reduce((sum, item) => sum + item.line.quantity, 0);
  const discountPercent = (promotionsQuery.data ?? [])
    .filter((promotion) => promotion.discountPercent && (promotion.type === "FESTIVAL" || (promotion.type === "BULK" && orderQuantity >= (promotion.minimumOrderQuantity ?? Number.MAX_SAFE_INTEGER))))
    .reduce((best, promotion) => Math.max(best, Number(promotion.discountPercent ?? 0)), 0);
  const estimate = items.reduce((totals, { line, product }) => {
    const gross = product.price * line.quantity;
    const net = gross * (1 - discountPercent / 100);
    const rate = Number(product.taxRate ?? 0);
    const taxable = product.taxInclusivePrice && rate > 0 ? net / (1 + rate / 100) : net;
    const tax = rate > 0 ? (product.taxInclusivePrice ? net - taxable : taxable * rate / 100) : 0;
    return { discountedSubtotal: totals.discountedSubtotal + net, tax: totals.tax + tax };
  }, { discountedSubtotal: 0, tax: 0 });
  const deliveryFee = deliveryPricingQuery.data
    ? (subtotal > 0 && deliveryPricingQuery.data.enabled && (deliveryPricingQuery.data.freeAbove === null || subtotal < deliveryPricingQuery.data.freeAbove) ? deliveryPricingQuery.data.flatFee : 0)
    : null;
  const canShowEstimate = deliveryPricingQuery.isSuccess && promotionsQuery.isSuccess;
  const orderTotal = estimate.discountedSubtotal + estimate.tax + (deliveryFee ?? 0);

  const saveCheckoutAddress = () => {
    if (deliveryName.trim().length < 2 || deliveryArea.trim().length < 2 || deliveryDistrict.trim().length < 2 || deliveryPhone.replace(/\D/g, "").length < 10 || !/^\d{6}$/.test(deliveryPinCode)) {
      setCheckoutAddressMessage("Enter all address details, a valid 10-digit mobile number and a 6-digit PIN code.");
      return;
    }
    setHasCheckoutAddress(true);
    setIsCheckoutAddressEditing(false);
    setCheckoutAddressMessage("");
    try { window.sessionStorage.setItem("agri-one-checkout-address", JSON.stringify({ shopName: deliveryName, mobile: deliveryPhone, village: deliveryArea, district: deliveryDistrict, pinCode: deliveryPinCode })); } catch { /* Keep checkout available when storage is unavailable. */ }
  };

  const placeOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!hasCheckoutAddress || isCheckoutAddressEditing) { setError("Save your delivery address before confirming the order."); setCheckoutAddressMessage("Save the address to continue."); return; }
    if (!items.length) { setError("Your cart is empty. Add a product before confirming the order."); return; }
    if (items.some(({ product }) => !product.offerId)) { setError("Some cart items are no longer linked to an active catalogue offer. Remove them and add the live products again."); return; }
    const payload = { items: items.map(({ line, product }) => ({ offerId: product.offerId!, quantity: line.quantity })), deliveryName, deliveryPhone, deliveryArea, deliveryDistrict, deliveryPinCode };
    const signature = JSON.stringify(payload);
    const attempt = orderAttempt.current?.signature === signature ? orderAttempt.current : { signature, key: createCheckoutIdempotencyKey() };
    orderAttempt.current = attempt;
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE()}/orders/guest-checkout`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", "Idempotency-Key": attempt.key }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(Array.isArray(result.message) ? result.message.join(" ") : result.message ?? `Checkout failed (${response.status})`);
      if (typeof result.orderNumber !== "string" || !result.orderNumber.trim() || typeof result.confirmationCode !== "string" || !/^\d{5}$/.test(result.confirmationCode)) throw new Error("The order was created, but its confirmation ID is missing. Retry to retrieve the same order.");
      setPlaced(result.orderNumber);
      setPlacedOrderId(result.confirmationCode);
      setPlacedTotal(Number(result.total));
      orderAttempt.current = null;
      saveCart([]);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not place your order. Please try again.";
      setError(message);
    }
    finally { setBusy(false); }
  };

  return <AgriSite><main className="agri-container agri-checkout-page"><div className="agri-breadcrumb agri-checkout-breadcrumb"><Link href="/cart" className="agri-cart-back-link" aria-label="Back to cart" title="Back to cart"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6M9 12h12" /></svg></Link></div>{!placed && <h1>Review and confirm your order</h1>}{placed && <h1>Order Successful</h1>}{placed ? <section className="agri-order-success"><span>✓</span><h2>Thank you for your order!</h2><p>Your order is confirmed.</p><div className="agri-checkout-order-id"><span>Your Order ID</span><strong>{placedOrderId}</strong></div><p className="agri-checkout-order-reference">Order reference: {placed}</p><p>Order total: {formatRupees(placedTotal)}. Pay cash when your order is delivered.</p><Link className="agri-primary-button" href="/products">Continue Shopping →</Link></section> : <form className="agri-checkout-layout" onSubmit={placeOrder}><div className="agri-checkout-main"><section className="agri-checkout-panel"><div className="agri-panel-title"><h2>Delivery Address</h2>{hasCheckoutAddress && !isCheckoutAddressEditing && <button type="button" onClick={() => { setCheckoutAddressMessage(""); setIsCheckoutAddressEditing(true); }}>Edit Address</button>}</div>{hasCheckoutAddress && !isCheckoutAddressEditing ? <div className="agri-checkout-address-review" aria-label="Saved delivery address"><span><small>Shop name</small><b>{deliveryName}</b></span><span><small>Phone number</small><b>{deliveryPhone}</b></span><span><small>Village / Area</small><b>{deliveryArea}</b></span><span><small>District</small><b>{deliveryDistrict}</b></span><span><small>PIN Code</small><b>{deliveryPinCode}</b></span></div> : <><div className="agri-checkout-fields"><label>Shop name<input id="delivery-name" required minLength={2} maxLength={120} value={deliveryName} onChange={(event) => setDeliveryName(event.target.value)}/></label><label>Phone Number<input required type="tel" autoComplete="tel" minLength={10} maxLength={15} placeholder="+91 98765 43210" value={deliveryPhone} onChange={(event) => setDeliveryPhone(event.target.value.replace(/[^\d+ -]/g, ""))}/></label><label>Village / Area<input required minLength={2} maxLength={100} value={deliveryArea} onChange={(event) => setDeliveryArea(event.target.value)}/></label><label>District<input required minLength={2} maxLength={100} value={deliveryDistrict} onChange={(event) => setDeliveryDistrict(event.target.value)}/></label><label>PIN Code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="postal-code" value={deliveryPinCode} onChange={(event) => setDeliveryPinCode(event.target.value.replace(/\D/g, "").slice(0, 6))}/></label></div><button className="agri-checkout-address-save" type="button" onClick={saveCheckoutAddress}>Save Address</button>{checkoutAddressMessage && <small className="agri-checkout-address-message" role="alert">{checkoutAddressMessage}</small>}</>}</section>{error && <div className="admin-error" role="alert">{error}</div>}</div><aside className="agri-order-summary"><h2>Order Summary</h2><div className="agri-payment-choice"><span aria-hidden="true">₹</span><div><strong>Cash on Delivery</strong><small>Pay when your order arrives</small></div><b>Selected</b></div>{items.map(({ line, product }) => <div className="agri-checkout-item" key={line.id}><ProductArt product={product} compact/><span>{product.name}<small>Qty: {line.quantity}</small></span><b>{formatRupees(product.price * line.quantity)}</b></div>)}{items.length === 0 && <p>Your cart is empty. <Link href="/products">Browse products</Link></p>}<div><span>Items subtotal</span><b>{formatRupees(subtotal)}</b></div>{discountPercent > 0 && <div><span>Promotion discount</span><b>−{formatRupees(subtotal - estimate.discountedSubtotal)}</b></div>}<div><span>GST</span><b>{canShowEstimate ? formatRupees(estimate.tax) : "—"}</b></div><div><span>Delivery</span><b>{deliveryFee === null ? "—" : deliveryFee === 0 ? "Free" : formatRupees(deliveryFee)}</b></div><hr/><div className="agri-summary-total"><strong>Order total</strong><strong>{canShowEstimate ? formatRupees(orderTotal) : "—"}</strong></div><button className="agri-primary-button" disabled={!items.length || busy || !hasCheckoutAddress || isCheckoutAddressEditing}>{busy ? "Placing order…" : "Confirm Order"}</button><small>No account needed. Confirm your order to pay cash on delivery.</small></aside></form>}</main></AgriSite>;
}

const ABOUT_PRODUCT_GROUPS = [
  { number: "01", name: "Seeds", detail: "Field and vegetable seed varieties for different crops and growing seasons.", category: "seeds", image: "", alt: "A range of vegetable seed packets" },
  { number: "02", name: "Fertilizers & crop nutrition", detail: "Fertilizers, micronutrients, bio-inputs and plant-growth products.", category: "fertilizers", image: "", alt: "Fertilizer products for crop nutrition" },
  { number: "03", name: "Crop protection", detail: "Pesticides, insecticides, fungicides and herbicides for crop care.", category: "pesticides", image: "", alt: "Crop protection product" },
  { number: "04", name: "Farm tools & irrigation", detail: "Agricultural equipment, sprayers and irrigation supplies.", category: "equipment", image: "", alt: "Farmers spraying crops in a field" },
] as const;

export function AboutLandingPage() {
  const communityStats = useCommunityStats();
  const homeCategoryImages = useCatalogHomeCategoryImagesQuery().data ?? {};
  const [progressProducts, setProgressProducts] = useState<MarketplaceProduct[]>([]);
  const productCatalog = useCatalogProductsQuery({ onProgress: (items) => setProgressProducts((current) => mergeMarketplaceProducts(current, items)) }).data ?? progressProducts;
  const normalizeCategory = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const aboutProductGroups = ABOUT_PRODUCT_GROUPS.map((group) => {
    const uploadedImage = homeCategoryImages[group.category];
    const categoryProduct = productCatalog.find((product) => normalizeCategory(product.category) === group.category && (product.images?.length || product.image));
    const productImage = categoryProduct?.images?.[0] ?? categoryProduct?.image ?? "";
    const image = uploadedImage ? (uploadedImage.startsWith("http") ? uploadedImage : `${API_ORIGIN()}${uploadedImage}`) : productImage;
    return { ...group, image, imageFit: uploadedImage ? "cover" : "contain" };
  });
  const hasCommunityStats = communityStats.farmers + communityStats.retailers + communityStats.suppliers > 0;
  return <AgriSite><main className="agri-container agri-about-page"><PageBanner title="About Agri-One" subtitle="Farm inputs, crop care and equipment in one place" variant="about"/><section className="agri-about-intro"><div><span className="agri-eyebrow">OUR STORY</span><h2>Practical farm supplies.<br/>A simpler way to <em>source.</em></h2><p>Based in Cooch Behar, Agri-One brings farmers, retailers and agricultural suppliers together through one online catalogue.</p><p>Browse products for planting, crop nutrition, crop protection and irrigation, with product details available to help you choose what suits your farm.</p><Link className="agri-primary-button" href="/products">Browse the catalogue <b aria-hidden="true">&#8594;</b></Link></div><div className="agri-about-image"><span aria-hidden="true">&#127793;</span><b>From planting to harvest</b></div></section><section className="agri-about-range" aria-labelledby="agri-about-range-title"><div className="agri-about-range-heading"><span>WHAT YOU CAN FIND</span><h2 id="agri-about-range-title">Farm essentials for every season</h2><p>Explore the main product groups available through the Agri-One marketplace.</p></div><div className="agri-about-range-grid" role="region" aria-label="Scrollable product categories" tabIndex={0}>{aboutProductGroups.map((group) => <Link className="agri-about-range-card" href={`/products?category=${group.category}`} key={group.category}><div className={group.imageFit === "contain" ? "agri-about-range-media is-product-image" : "agri-about-range-media"}>{group.image && <Image src={optimizeCloudinaryImage(group.image, 900)} alt={group.alt} width={480} height={260} sizes="(max-width: 760px) 100vw, (max-width: 900px) 45vw, 25vw" unoptimized={group.image.startsWith("http")} onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}/>}<span>{group.number}</span></div><div className="agri-about-range-copy"><h3>{group.name}</h3><p>{group.detail}</p><b>Explore category <span aria-hidden="true">&#8594;</span></b></div></Link>)}</div></section>{hasCommunityStats && <section className="agri-about-stats" aria-label="Agri-One community"><div><strong><AnimatedCommunityCount value={communityStats.farmers}/></strong><span>Farmers with us</span></div><div><strong><AnimatedCommunityCount value={communityStats.retailers}/></strong><span>Retailers with us</span></div><div><strong><AnimatedCommunityCount value={communityStats.suppliers}/></strong><span>Suppliers with us</span></div></section>}<section className="agri-current-location" aria-label="Current location"><span className="agri-current-location-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/></svg></span><div><strong>Balarampur Bazar</strong><small>Cooch Behar, West Bengal</small></div><iframe className="agri-current-location-map" title="Google Map of Balarampur Bazar, Cooch Behar" src="https://maps.google.com/maps?q=Balarampur%20Bazar%2C%20Cooch%20Behar%2C%20West%20Bengal&z=14&output=embed" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen/></section><section className="agri-about-values"><h2>How we support growers</h2><div><article><b aria-hidden="true">01</b><h3>Local understanding</h3><p>Rooted in Cooch Behar and focused on the needs of the agricultural community.</p></article><article><b aria-hidden="true">02</b><h3>Useful product choice</h3><p>Find seeds, crop nutrition, crop-care products, tools and irrigation in one catalogue.</p></article><article><b aria-hidden="true">03</b><h3>Clear information</h3><p>Review product, pack-size and supplier details before deciding what to source.</p></article></div></section></main></AgriSite>;
}
export function ContactLandingPage() {
  type ComplaintStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  type ComplaintProgress = { status: ComplaintStatus; createdAt: string; updatedAt: string };
  type ComplaintSubmitResult = ComplaintProgress & { trackingToken: string; message?: string | string[] };
  const statusLabels: Record<ComplaintStatus, string> = { OPEN: "Received", IN_PROGRESS: "In progress", RESOLVED: "Resolved", CLOSED: "Closed" };
  const statuses: ComplaintStatus[] = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];
  const trackingStorageKey = "agri-one-latest-complaint-token";
  const [trackingToken, setTrackingToken] = useState("");
  const [complaintProgress, setComplaintProgress] = useState<ComplaintProgress | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [statusError, setStatusError] = useState("");
  const [statusRefreshCounter, setStatusRefreshCounter] = useState(0);

  useEffect(() => {
    try {
      const storedToken = window.localStorage.getItem(trackingStorageKey);
      if (storedToken && /^[a-f0-9]{64}$/i.test(storedToken)) setTrackingToken(storedToken);
    } catch { /* The complaint can still be tracked while this page stays open. */ }
  }, []);

  useEffect(() => {
    if (!trackingToken) return;
    let active = true;
    const refreshStatus = async () => {
      try {
        const response = await fetch(`${API_BASE()}/support/contact/${encodeURIComponent(trackingToken)}`, { cache: "no-store" });
        if (!response.ok) throw new Error("Status could not be refreshed");
        const progress = await response.json() as ComplaintProgress;
        if (active) { setComplaintProgress(progress); setStatusError(""); }
      } catch {
        if (active) setStatusError("Could not refresh the latest status. Try again in a moment.");
      }
    };
    void refreshStatus();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshStatus();
    }, 15000);
    return () => { active = false; window.clearInterval(interval); };
  }, [trackingToken, statusRefreshCounter]);

  const submitComplaint = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setSubmitting(true);
    setSubmitError("");
    try {
      const response = await fetch(`${API_BASE()}/support/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(formData.get("name") ?? ""),
          email: String(formData.get("email") ?? ""),
          phone: String(formData.get("phone") ?? ""),
          message: String(formData.get("message") ?? ""),
        }),
      });
      const result = await response.json().catch(() => null) as ComplaintSubmitResult | null;
      if (!response.ok) {
        const message = Array.isArray(result?.message) ? result.message[0] : result?.message;
        throw new Error(message ?? "Could not submit your complaint. Please try again.");
      }
      if (!result?.trackingToken) throw new Error("Complaint submitted, but the tracking link was not returned.");
      try { window.localStorage.setItem(trackingStorageKey, result.trackingToken); } catch { /* Keep tracking active for this page session. */ }
      form.reset();
      setComplaintProgress(result);
      setTrackingToken(result.trackingToken);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Could not submit your complaint. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const clearTrackingAndStartAgain = () => {
    window.localStorage.removeItem(trackingStorageKey);
    setTrackingToken("");
    setComplaintProgress(null);
    setStatusError("");
    setSubmitError("");
  };
  const currentStatusIndex = complaintProgress ? statuses.indexOf(complaintProgress.status) : -1;

  return <AgriSite><main className="agri-container agri-contact-page"><PageBanner title="Contact Us" subtitle="We&apos;re here to help you!" variant="contact"/><div className="agri-contact-layout"><section className="agri-contact-details"><span className="agri-eyebrow">GET IN TOUCH</span><h2>Let&apos;s talk about<br/>your next harvest.</h2><p>Our team is ready to help with orders, products and growing your business.</p><a href="tel:+919933329102"><b aria-hidden="true">&#9742;</b><span><strong>+91 9933329102</strong><small>Mon – Sat, 9AM – 7PM</small></span></a><a href="mailto:support@agri-one.in"><b aria-hidden="true">&#9993;</b><span><strong>support@agri-one.in</strong><small>We usually reply within one business day</small></span></a><div className="agri-location-card"><b aria-hidden="true">&#9873;</b><span><strong>Balarampur Bazar</strong><small>Cooch Behar, West Bengal</small></span><div aria-hidden="true">&#128205;</div></div></section><section className="agri-contact-form"><h2>Send Complaint</h2>{trackingToken ? <div className="agri-complaint-tracking" aria-live="polite"><div className="agri-complaint-current"><span>Current complaint status</span><strong className={complaintProgress ? `status-${complaintProgress.status.toLowerCase().replace("_", "-")}` : "is-loading"}>{complaintProgress ? statusLabels[complaintProgress.status] : "Checking status…"}</strong></div><ol className="agri-complaint-steps">{statuses.map((status, index) => <li className={index <= currentStatusIndex ? "is-complete" : ""} aria-current={index === currentStatusIndex ? "step" : undefined} key={status}><b>{index + 1}</b><span>{statusLabels[status]}</span></li>)}</ol>{complaintProgress && <small className="agri-complaint-updated">Last updated {new Date(complaintProgress.updatedAt).toLocaleString()}</small>}{statusError && <p className="agri-contact-submit-error" role="status">{statusError}</p>}<div className="agri-complaint-actions"><button type="button" onClick={() => setStatusRefreshCounter((count) => count + 1)}>Check latest status</button><button type="button" onClick={clearTrackingAndStartAgain}>Send another complaint</button></div><small className="agri-complaint-auto-refresh">Status updates automatically while this page is open.</small></div> : <form onSubmit={submitComplaint}><label>Your Name<input name="name" autoComplete="name" required minLength={2} maxLength={120} placeholder="Your Name"/></label><label>Your Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="Your Email"/></label><label>Your Phone<input name="phone" type="tel" autoComplete="tel" maxLength={30} placeholder="+91"/></label><label>Your Complaint<textarea name="message" required minLength={10} maxLength={3000} rows={4} placeholder="Tell us how we can help..."/></label>{submitError && <p className="agri-contact-submit-error" role="alert">{submitError}</p>}<button className="agri-primary-button" type="submit" disabled={submitting}>{submitting ? "Sending…" : "Send Complaint →"}</button></form>}</section></div></main></AgriSite>;
}