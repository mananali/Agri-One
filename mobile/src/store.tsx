import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Platform } from "react-native";
import { apiRequest, ApiRequestError, type Offer, type Product, type Session, type User, type Organization } from "./api";

const TOKEN_KEY = "agri-one-session-token";
const CART_KEY = "agri-one-retailer-cart";
const SAVED_KEY = "agri-one-saved-products";
const RECENTLY_VIEWED_KEY = "agri-one-recently-viewed";
const SESSION_PROFILE_KEY = "agri-one-session-profile";
const CATALOG_CACHE_KEY = "agri-one-catalog-cache";

export type CartLine = { offerId: string; productId: string; slug: string; name: string; brand: string; pack: string; categorySlug: string; imageUrl?: string | null; price: number; mrp?: number | null; quantity: number; minimumOrderQuantity: number; stock: number };
export type Promotion = { id: string; title: string; body: string; startsAt: string; endsAt: string; type: "FESTIVAL" | "BULK" | "REWARDS"; discountPercent: number | string | null; minimumOrderQuantity: number | null; coinsPer100: number };
export type InboxNotification = { id: string; readAt: string | null; notification: { id: string; title: string; body: string; createdAt: string } };
type StoreValue = {
  token: string | null;
  user: User | null;
  organization: Organization;
  products: Product[];
  categories: Array<{ id: string; name: string; slug: string }>;
  promotions: Promotion[];
  notifications: InboxNotification[];
  cart: CartLine[];
  savedProductIds: string[];
  recentlyViewedIds: string[];
  loadingSession: boolean;
  loadingCatalog: boolean;
  catalogError: string;
  loadCatalog: (silent?: boolean) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  signIn: (email: string, password: string, allowedRoles?: User["role"][]) => Promise<void>;
  signInWithTestPhone: (phoneNumber: string) => Promise<void>;
  register: (details: { name: string; email: string; password: string; phone?: string; organizationName: string; accountType: "RETAILER" | "SUPPLIER" }) => Promise<void>;
  updateProfile: (details: { name: string; organizationName?: string; phone: string | null; businessEntityType?: "PROPRIETOR" | "PRIVATE_LIMITED" | "PARTNERSHIP" }) => Promise<void>;
  uploadProfilePhoto: (photo: { uri: string; name: string; mimeType: string; file?: Blob }) => Promise<void>;
  signOut: () => Promise<void>;
  addToCart: (product: Product, offer: Offer, quantity?: number) => void;
  updateQuantity: (offerId: string, quantity: number) => void;
  removeFromCart: (offerId: string) => void;
  clearCart: () => void;
  toggleSavedProduct: (productId: string) => void;
  recordRecentlyViewed: (productId: string) => void;
};
type ServerCartEntry = { offerId: string; quantity: number; product: Omit<Product, "offers">; offer: Offer };
type CachedSessionProfile = { user: User; organization: Organization };
type CachedCatalog = { products: Product[]; categories: StoreValue["categories"]; promotions: Promotion[] };

function toCartLine(entry: ServerCartEntry): CartLine {
  const { product, offer } = entry;
  return {
    offerId: entry.offerId, productId: product.id, slug: product.slug, name: product.name,
    brand: product.brand?.name ?? offer.seller?.name ?? "Agri-One",
    pack: [offer.packSize || product.packSize, offer.unit || product.unit].filter(Boolean).join(" "), categorySlug: product.category.slug,
    imageUrl: product.imageUrl, price: Number(offer.price), mrp: offer.mrp == null ? null : Number(offer.mrp),
    quantity: entry.quantity, minimumOrderQuantity: offer.minimumOrderQuantity, stock: offer.availableStock,
  };
}
const StoreContext = createContext<StoreValue | null>(null);

async function readToken() {
  if (Platform.OS === "web") return typeof localStorage === "undefined" ? null : localStorage.getItem(TOKEN_KEY);
  return SecureStore.getItemAsync(TOKEN_KEY);
}
async function saveToken(token: string) {
  if (Platform.OS === "web") { localStorage.setItem(TOKEN_KEY, token); return; }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}
async function deleteToken() {
  if (Platform.OS === "web") { localStorage.removeItem(TOKEN_KEY); return; }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export function AppStore({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [organization, setOrganization] = useState<Organization>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<StoreValue["categories"]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [savedProductIds, setSavedProductIds] = useState<string[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);
  const [loadingSession, setLoadingSession] = useState(true);
  const [storageReady, setStorageReady] = useState(false);
  const [serverCartReady, setServerCartReady] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const hasLiveCatalog = useRef(false);
  const catalogRequest = useRef<Promise<void> | null>(null);
  const lastCatalogRefresh = useRef(0);

  const acceptSession = useCallback(async (session: Session) => {
    await saveToken(session.accessToken);
    void AsyncStorage.setItem(SESSION_PROFILE_KEY, JSON.stringify({ user: session.user, organization: session.organization })).catch(() => undefined);
    setToken(session.accessToken);
    setUser(session.user);
    setOrganization(session.organization);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      readToken().catch(() => null),
      AsyncStorage.getItem(CART_KEY).catch(() => null),
      AsyncStorage.getItem(SAVED_KEY).catch(() => null),
      AsyncStorage.getItem(RECENTLY_VIEWED_KEY).catch(() => null),
      AsyncStorage.getItem(SESSION_PROFILE_KEY).catch(() => null),
      AsyncStorage.getItem(CATALOG_CACHE_KEY).catch(() => null),
    ]).then(([savedToken, savedCart, savedProducts, savedRecent, savedProfile, savedCatalog]) => {
      if (!active) return;
      if (savedCart) {
        try { setCart(JSON.parse(savedCart) as CartLine[]); } catch { void AsyncStorage.removeItem(CART_KEY); }
      }
      if (savedProducts) { try { setSavedProductIds(JSON.parse(savedProducts) as string[]); } catch { void AsyncStorage.removeItem(SAVED_KEY); } }
      if (savedRecent) { try { setRecentlyViewedIds(JSON.parse(savedRecent) as string[]); } catch { void AsyncStorage.removeItem(RECENTLY_VIEWED_KEY); } }
      if (savedCatalog) {
        try {
          const cached = JSON.parse(savedCatalog) as CachedCatalog;
          if (Array.isArray(cached.products) && Array.isArray(cached.categories) && Array.isArray(cached.promotions)) {
            setProducts(cached.products);
            setCategories(cached.categories);
            setPromotions(cached.promotions);
            hasLiveCatalog.current = true;
            setLoadingCatalog(false);
          }
        } catch { void AsyncStorage.removeItem(CATALOG_CACHE_KEY); }
      }
      if (savedToken) {
        setToken(savedToken);
        try {
          const profile = savedProfile ? JSON.parse(savedProfile) as CachedSessionProfile : null;
          if (profile?.user) { setUser(profile.user); setOrganization(profile.organization ?? null); }
        } catch { void AsyncStorage.removeItem(SESSION_PROFILE_KEY); }
        // Open the app from saved state first; validate and refresh the profile in the background.
        void apiRequest<{ user: User; organization: Organization }>("/auth/me", savedToken).then(current => {
          if (!active) return;
          setUser(current.user);
          setOrganization(current.organization);
          void AsyncStorage.setItem(SESSION_PROFILE_KEY, JSON.stringify(current)).catch(() => undefined);
        }).catch(async cause => {
          if (!active || !(cause instanceof ApiRequestError) || cause.status !== 401) return;
          await deleteToken().catch(() => undefined);
          await AsyncStorage.removeItem(SESSION_PROFILE_KEY).catch(() => undefined);
          if (active) { setToken(null); setUser(null); setOrganization(null); }
        });
      } else {
        setUser(null);
        setOrganization(null);
        void AsyncStorage.removeItem(SESSION_PROFILE_KEY);
      }
      setLoadingSession(false);
      setStorageReady(true);
    }).catch(() => {
      if (active) {
        setLoadingSession(false);
        setStorageReady(true);
        setLoadingCatalog(false);
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (storageReady) void AsyncStorage.setItem(CART_KEY, JSON.stringify(cart)).catch(() => undefined);
  }, [cart, storageReady]);
  useEffect(() => { if (storageReady) void AsyncStorage.setItem(SAVED_KEY, JSON.stringify(savedProductIds)).catch(() => undefined); }, [savedProductIds, storageReady]);
  useEffect(() => { if (storageReady) void AsyncStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(recentlyViewedIds)).catch(() => undefined); }, [recentlyViewedIds, storageReady]);

  useEffect(() => {
    if (!storageReady || !token || user?.role !== "RETAILER") { setServerCartReady(true); return; }
    let active = true;
    setServerCartReady(false);
    void apiRequest<ServerCartEntry[]>("/orders/cart", token).then(entries => {
      if (!active) return;
      const remoteLines = entries.map(toCartLine);
      setCart(localLines => {
        const merged = new Map(remoteLines.map(line => [line.offerId, line]));
        for (const line of localLines) if (!line.offerId.startsWith("demo-offer-")) merged.set(line.offerId, line);
        return [...merged.values()];
      });
    }).catch(() => undefined).finally(() => { if (active) setServerCartReady(true); });
    return () => { active = false; };
  }, [storageReady, token, user?.role]);

  useEffect(() => {
    if (!storageReady || !serverCartReady || !token || user?.role !== "RETAILER") return;
    const items = cart.filter(line => !line.offerId.startsWith("demo-offer-")).map(({ offerId, quantity }) => ({ offerId, quantity }));
    const timer = setTimeout(() => {
      void apiRequest("/orders/cart", token, { method: "PUT", body: JSON.stringify({ items }) }).catch(() => undefined);
    }, 350);
    return () => clearTimeout(timer);
  }, [storageReady, serverCartReady, token, user?.role, cart]);

  const loadCatalog = useCallback(async (silent = false) => {
    if (catalogRequest.current) return catalogRequest.current;
    const now = Date.now();
    if (silent && now - lastCatalogRefresh.current < 120_000) return;
    lastCatalogRefresh.current = now;
    if (!silent && !hasLiveCatalog.current) setLoadingCatalog(true);
    const request = (async () => {
      setCatalogError("");
      try {
        const [firstPage, categoryList, promotionList] = await Promise.all([
          apiRequest<{ data: Product[]; pagination?: { totalPages: number } }>("/catalog/products?page=1&pageSize=100"),
          apiRequest<StoreValue["categories"]>("/catalog/categories"),
          apiRequest<Promotion[]>("/catalog/promotions"),
        ]);
        const liveCategories = [{ id: "all", name: "All products", slug: "" }, ...categoryList];
        hasLiveCatalog.current = true;
        setProducts(firstPage.data);
        setCategories(liveCategories);
        setPromotions(promotionList);
        setLoadingCatalog(false);
        void AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ products: firstPage.data, categories: liveCategories, promotions: promotionList } satisfies CachedCatalog)).catch(() => undefined);

        const totalPages = Math.max(1, firstPage.pagination?.totalPages ?? 1);
        const laterPages = await Promise.all(Array.from({ length: totalPages - 1 }, (_, index) => apiRequest<{ data: Product[] }>(`/catalog/products?page=${index + 2}&pageSize=100`)));
        const liveProducts = [firstPage, ...laterPages].flatMap(page => page.data);
        setProducts(liveProducts);
        setCart(previous => previous.flatMap(line => {
          const product = liveProducts.find(item => item.id === line.productId);
          const currentOffer = product?.offers.find(item => item.id === line.offerId);
          const offer = currentOffer && currentOffer.availableStock >= currentOffer.minimumOrderQuantity ? currentOffer : product?.offers
            .filter(item => item.availableStock >= item.minimumOrderQuantity)
            .sort((a, b) => Number(a.price) - Number(b.price))[0];
          if (!product || !offer) return [];
          const quantity = Math.min(line.quantity, offer.availableStock);
          if (quantity < offer.minimumOrderQuantity) return [];
          return [{ ...line, offerId: offer.id, slug: product.slug, name: product.name, brand: product.brand?.name ?? offer.seller?.name ?? "Agri-One", pack: [offer.packSize || product.packSize, offer.unit || product.unit].filter(Boolean).join(" "), categorySlug: product.category.slug, imageUrl: product.imageUrl, price: Number(offer.price), mrp: offer.mrp == null ? null : Number(offer.mrp), quantity, minimumOrderQuantity: offer.minimumOrderQuantity, stock: offer.availableStock }];
        }));
        void AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ products: liveProducts, categories: liveCategories, promotions: promotionList } satisfies CachedCatalog)).catch(() => undefined);
        if (liveProducts.length === 0) setCatalogError("No approved products are available yet.");
      } catch (error) {
        if (!hasLiveCatalog.current) {
          setProducts([]);
          setCategories([{ id: "all", name: "All products", slug: "" }]);
          setPromotions([]);
          setCatalogError(error instanceof Error ? `Live catalogue could not load. ${error.message}` : "Live catalogue is temporarily unavailable.");
        } else {
          setCatalogError(error instanceof Error ? `Live catalogue could not refresh. Showing the last loaded products. ${error.message}` : "Live catalogue could not refresh. Showing the last loaded products.");
        }
      } finally { setLoadingCatalog(false); }
    })();
    catalogRequest.current = request;
    try { await request; }
    finally { if (catalogRequest.current === request) catalogRequest.current = null; }
  }, []);  useEffect(() => { void loadCatalog(); }, [loadCatalog]);

  useEffect(() => {
    if (!token) { setNotifications([]); return; }
    let active = true;
    const refresh = () => void apiRequest<InboxNotification[]>("/notifications", token).then((items) => { if (active) setNotifications(items); }).catch(() => undefined);
    refresh();
    const timer = setInterval(refresh, 120_000);
    return () => { active = false; clearInterval(timer); };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    let inFlight = false;
    const refreshSession = async () => {
      if (!active || inFlight || (AppState.currentState !== null && AppState.currentState !== "active")) return;
      inFlight = true;
      try {
        const current = await apiRequest<{ user: User; organization: Organization }>("/auth/me", token);
        if (active) { setUser(current.user); setOrganization(current.organization); }
      } catch (cause) {
        if (active && cause instanceof ApiRequestError && cause.status === 401) {
          await deleteToken().catch(() => undefined);
          setToken(null);
          setUser(null);
          setOrganization(null);
        }
      } finally {
        inFlight = false;
      }
    };
    void refreshSession();
    const timer = setInterval(() => void refreshSession(), 300_000);
    const subscription = AppState.addEventListener("change", state => { if (state === "active") void refreshSession(); });
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, [token]);

  useEffect(() => {
    const timer = setInterval(() => { if (AppState.currentState === "active") void loadCatalog(true); }, 120_000);
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") void loadCatalog(true); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [loadCatalog]);

  const signIn = useCallback(async (email: string, password: string, allowedRoles?: User["role"][]) => {
    const session = await apiRequest<Session>("/auth/login", null, { method: "POST", body: JSON.stringify({ email, password }) });
    if (allowedRoles && !allowedRoles.includes(session.user.role)) throw new Error("This sign-in is for supplier and staff accounts. Please use the retailer sign-in.");
    await acceptSession(session);
  }, [acceptSession]);

  const signInWithTestPhone = useCallback(async (phoneNumber: string) => {
    const session = await apiRequest<Session>("/auth/test-retailer-login", null, { method: "POST", body: JSON.stringify({ phoneNumber }) });
    await acceptSession(session);
  }, [acceptSession]);

  const register = useCallback(async (details: { name: string; email: string; password: string; phone?: string; organizationName: string; accountType: "RETAILER" | "SUPPLIER" }) => {
    const session = await apiRequest<Session>("/auth/register", null, { method: "POST", body: JSON.stringify({ ...details, phone: details.phone || undefined }) });
    await acceptSession(session);
  }, [acceptSession]);

  const updateProfile = useCallback(async (details: { name: string; organizationName?: string; phone: string | null; businessEntityType?: "PROPRIETOR" | "PRIVATE_LIMITED" | "PARTNERSHIP" }) => {
    if (!token) throw new Error("Sign in to update your business profile.");
    const current = await apiRequest<{ user: User; organization: Organization }>("/auth/me", token, { method: "PATCH", body: JSON.stringify(details) });
    setUser(current.user);
    setOrganization(current.organization);
  }, [token]);

  const uploadProfilePhoto = useCallback(async (photo: { uri: string; name: string; mimeType: string; file?: Blob }) => {
    if (!token) throw new Error("Sign in to upload a profile photo.");
    const data = new FormData();
    const extension = photo.mimeType === "image/png" ? "png" : photo.mimeType === "image/webp" ? "webp" : "jpg";
    const filename = `profile-photo.${extension}`;
    if (photo.file) data.append("file", photo.file, filename);
    else data.append("file", { uri: photo.uri, name: filename, type: photo.mimeType } as unknown as Blob);
    const result = await apiRequest<{ profilePhotoUrl: string }>("/auth/me/profile-photo", token, { method: "POST", body: data });
    setUser(current => current ? { ...current, profilePhotoUrl: result.profilePhotoUrl } : current);
  }, [token]);

  const signOut = useCallback(async () => {
    await Promise.all([deleteToken().catch(() => undefined), AsyncStorage.removeItem(SESSION_PROFILE_KEY).catch(() => undefined)]);
    setToken(null);
    setUser(null);
    setOrganization(null);
  }, []);
  const markNotificationRead = useCallback(async (id: string) => {
    if (!token) return;
    await apiRequest(`/notifications/${id}/read`, token, { method: "PATCH" });
    setNotifications((items) => items.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
  }, [token]);
  const addToCart = useCallback((product: Product, offer: Offer, requestedQuantity?: number) => {
    setCart(previous => {
      const existing = previous.find(line => line.offerId === offer.id);
      const quantity = Math.min((existing?.quantity ?? 0) + Math.max(offer.minimumOrderQuantity, requestedQuantity ?? offer.minimumOrderQuantity), offer.availableStock);
      if (quantity < offer.minimumOrderQuantity) return previous;
      const line: CartLine = { offerId: offer.id, productId: product.id, slug: product.slug, name: product.name, brand: product.brand?.name ?? offer.seller?.name ?? "Agri-One", pack: [offer.packSize || product.packSize, offer.unit || product.unit].filter(Boolean).join(" "), categorySlug: product.category.slug, imageUrl: product.imageUrl, price: Number(offer.price), mrp: offer.mrp == null ? null : Number(offer.mrp), quantity, minimumOrderQuantity: offer.minimumOrderQuantity, stock: offer.availableStock };
      return existing ? previous.map(item => item.offerId === offer.id ? { ...line } : item) : [...previous, line];
    });
  }, []);
  const updateQuantity = useCallback((offerId: string, quantity: number) => setCart(previous => previous.map(line => line.offerId === offerId ? { ...line, quantity: Math.max(line.minimumOrderQuantity, Math.min(line.stock, quantity)) } : line)), []);
  const removeFromCart = useCallback((offerId: string) => setCart(previous => previous.filter(line => line.offerId !== offerId)), []);
  const clearCart = useCallback(() => setCart([]), []);
  const toggleSavedProduct = useCallback((productId: string) => setSavedProductIds(previous => previous.includes(productId) ? previous.filter(id => id !== productId) : [...previous, productId]), []);
  const recordRecentlyViewed = useCallback((productId: string) => setRecentlyViewedIds(previous => [productId, ...previous.filter(id => id !== productId)].slice(0, 12)), []);

  const value = useMemo(() => ({ token, user, organization, products, categories, promotions, notifications, cart, savedProductIds, recentlyViewedIds, loadingSession, loadingCatalog, catalogError, loadCatalog, markNotificationRead, signIn, signInWithTestPhone, register, updateProfile, uploadProfilePhoto, signOut, addToCart, updateQuantity, removeFromCart, clearCart, toggleSavedProduct, recordRecentlyViewed }), [token, user, organization, products, categories, promotions, notifications, cart, savedProductIds, recentlyViewedIds, loadingSession, loadingCatalog, catalogError, loadCatalog, markNotificationRead, signIn, signInWithTestPhone, register, updateProfile, uploadProfilePhoto, signOut, addToCart, updateQuantity, removeFromCart, clearCart, toggleSavedProduct, recordRecentlyViewed]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useAppStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useAppStore must be used inside AppStore");
  return store;
}
