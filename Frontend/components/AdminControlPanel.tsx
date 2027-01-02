"use client";
import { BrandMark } from "@/components/BrandMark";
import { AdminPermissionEditor } from "@/components/AdminPermissionEditor";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatRupees } from "@/lib/agri-data";
import { downloadAdminReportPdf } from "@/lib/admin-report-pdf";
import { downloadOrderReceiptPdf } from "@/lib/order-receipt-pdf";
import { getApiBase, getApiOrigin } from "@/lib/api-base";
import { adminNavigation as nav, adminNavigationGroups as navGroups, adminSubNavigation as legacyNav, legacyAdminMenuPermissions, financeSections, type AdminTab as Tab, type FinanceSection } from "@/components/admin/navigation";

const API_BASE = getApiBase;
const API_ORIGIN = getApiOrigin;
const cleanAdminHeadingTabs = new Set<Tab>([
  "products", "product-catalog", "inventory", "inventory-history", "catalog", "home-cards",
  "orders-all", "orders-new", "orders-confirmed", "orders-cancelled",
  "delivery", "delivery-delivered", "delivery-out-delivery", "delivery-failed", "delivery-returned",
  "returns", "return-all", "return-pending", "return-approved", "return-rejected", "return-replacements", "return-refunds",
  "support-all", "support-new", "support-pending", "support-progress", "support-resolved",
  "report-sales", "report-orders", "report-retailers", "report-products", "report-inventory", "report-purchases",
  "report-finance", "report-delivery", "report-gst", "report-exports",
  "marketing", "promotion-all", "promotion-create", "promotion-discounts", "promotion-coupons", "promotion-banners", "promotion-featured",
  "notifications", "notification-all", "notification-send", "notification-retailers", "notification-orders", "notification-payments", "notification-stock",
  "staff", "staff-all", "staff-add", "staff-admins", "staff-roles", "staff-permissions",
  "activity", "activity-all", "activity-admin", "activity-staff", "activity-finance", "activity-inventory", "activity-login", "activity-security",
  "finance",
  "settings", "settings-advanced", "settings-general", "settings-company", "settings-gst", "settings-payments", "settings-delivery", "settings-orders", "settings-invoice", "settings-notifications", "settings-app", "settings-security", "settings-backup",
  "retailers", "retailer-all", "retailer-pending", "retailer-verified", "retailer-rejected", "retailer-documents", "retailer-credit-limit", "retailer-order-history",
  "overview",
  "orders",
]);
const hideDuplicateAdminPanelTitleTabs = new Set<Tab>([
  "delivery-delivered", "delivery-out-delivery", "delivery-failed", "delivery-returned",
  "return-all", "return-pending", "return-approved", "return-rejected", "return-replacements", "return-refunds",
  "support-all", "support-new", "support-pending", "support-progress", "support-resolved",
  "promotion-all", "promotion-discounts", "promotion-coupons", "promotion-featured",
  "notification-all", "notification-send", "notification-retailers", "notification-orders", "notification-payments", "notification-stock",
  "staff-all", "staff-admins", "staff-roles", "staff-permissions",
  "activity-all", "activity-admin", "activity-staff", "activity-finance", "activity-inventory", "activity-login", "activity-security",
]);
const settingsPageMap: Partial<Record<Tab, Tab>> = {
  "settings-general": "settings", "settings-company": "settings",
  "settings-gst": "finance", "settings-payments": "finance", "settings-delivery": "delivery-charges",
  "settings-orders": "orders", "settings-invoice": "settings", "settings-notifications": "notification-all",
  "settings-app": "mobile-home", "settings-security": "settings-advanced", "settings-backup": "backups",
};
const retailerViewMap: Partial<Record<Tab, Tab>> = {
  "retailer-all": "retailer-directory", "retailer-pending": "retailer-kyc", "retailer-verified": "retailer-directory",
  "retailer-rejected": "retailer-directory", "retailer-documents": "retailer-kyc", "retailer-credit-limit": "retailer-dues",
  "retailer-order-history": "retailer-orders",
};
type ProductStatus = "DRAFT" | "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "ARCHIVED";
type AdminOffer = { id: string; sellerSku: string; packSize?: string | null; unit?: string | null; imageUrl?: string | null; piecesPerCase?: number | null; price: number | string; mrp: number | string | null; minimumOrderQuantity: number; stockOnHand: number; reservedQuantity: number; commissionRate: number | string; isActive: boolean; source: string; seller: { id: string; name: string; type: string } };
type AdminProduct = { id: string; name: string; slug: string; description: string | null; imageUrl: string | null; images?: string[]; packSize: string; unit: string; hsnCode?: string | null; taxRate: number | string; taxInclusivePrice?: boolean; status: ProductStatus; category: { id: string; name: string; slug: string }; brand: { id: string; name: string } | null; offers: AdminOffer[] };
type Organization = { id: string; name: string; type: string; email: string | null; phone: string | null; gstin: string | null; businessLicenseNumber: string | null; kycDocuments: { id: string; documentType: string; originalName: string; reviewStatus: string }[]; shopPinCode: string | null; shopCity: string | null; shopDistrict: string | null; shopState: string | null; shopNumber: string | null; shopArea: string | null; shopLandmark: string | null; retailerCreditLimit: number | string | null; verificationStatus: string; verificationReason: string | null; createdAt: string; _count: { users: number; kycDocuments: number } };
type Account = { id: string; name: string; email: string; username?: string | null; phone: string | null; role: string; status: string; adminPermissions?: string[]; supplierPermissions?: string[]; isSuperAdmin?: boolean; createdAt: string; organization: { id: string; name: string; type: string; verificationStatus: string } | null };

function hasMenuPermission(access: { isSuperAdmin: boolean; adminPermissions: string[] }, permission: string) {
  return access.isSuperAdmin || access.adminPermissions.includes(permission) || (legacyAdminMenuPermissions[permission] ?? []).some((legacy) => access.adminPermissions.includes(legacy));
}

function hasModulePermission(access: { isSuperAdmin: boolean; adminPermissions: string[] }, permission: string) {
  const menuForModule: Record<string, string> = { CATALOG: "PRODUCTS", INVENTORY: "PRODUCTS", USERS: "STAFF" };
  return access.isSuperAdmin || access.adminPermissions.includes(permission) || (menuForModule[permission] ? hasMenuPermission(access, menuForModule[permission]) : false);
}
type AccountDetail = Omit<Account, "organization"> & { emailVerifiedAt: string | null; phoneVerifiedAt: string | null; organization: (NonNullable<Account["organization"]> & { verificationReason: string | null; businessEntityType: string | null; gstin: string | null; businessLicenseNumber: string | null; shopPinCode: string | null; shopCity: string | null; shopDistrict: string | null; shopState: string | null; shopNumber: string | null; shopArea: string | null; shopLandmark: string | null; deliveryAddresses: { id: string; shopName: string; phone: string; area: string; district: string; pinCode: string; createdAt: string; updatedAt: string }[]; kycDocuments: { id: string; documentType: string; originalName: string; reviewStatus: string; reviewReason: string | null; createdAt: string }[]; certificateApplications: { id: string; certificate: string; purpose: string | null; status: string; reviewReason: string | null; createdAt: string }[]; wallet: { balance: string | number; coinBalance: number; transactions: { id: string; type: string; amount: string | number; coinDelta: number; description: string; createdAt: string }[] } | null; retailerOrders: { id: string; orderNumber: string; status: string; total: string | number; createdAt: string; fulfillments: { id: string; status: string; seller: { name: string }; lines: { productNameSnapshot: string; quantity: number; lineTotal: string | number }[] }[]; returnRequests: { id: string; status: string; reason: string; reviewReason: string | null }[] }[] }) | null };
type OrderLine = { id: string; productNameSnapshot: string; skuSnapshot: string; sourceSnapshot: string; unitPriceSnapshot: number | string; quantity: number; taxAmount: number | string; lineTotal: number | string; discountAmount?: number | string };
type OrderFulfillment = { id: string; fulfillmentNumber: string; source: string; status: string; subtotal: number | string; taxTotal: number | string; total: number | string; seller: { id: string; name: string }; lines: OrderLine[]; shipment?: { id: string; status: string; trackingNumber: string | null; failureReason: string | null } | null };
type Order = { id: string; orderNumber: string; confirmationCode: string | null; status: string; paymentMethod?: string | null; total: number | string; subtotal: number | string; discountTotal: number | string; taxTotal: number | string; deliveryFee: number | string; rewardPoints: number; createdAt: string; updatedAt: string; deliveryName: string; deliveryPhone: string; deliveryAddress: string | null; deliveryArea: string; deliveryDistrict: string; deliveryState: string | null; deliveryPinCode: string; retailer: { id: string; name: string }; payments?: { id: string; status: string; provider: string | null; amount: number | string; createdAt: string }[]; returnRequests?: { id: string; status: string; reason: string; reviewReason: string | null; requestedAt: string }[]; fulfillments: OrderFulfillment[] };
type OrderDeliveryUpdate = Omit<Pick<Order, "deliveryName" | "deliveryPhone" | "deliveryAddress" | "deliveryArea" | "deliveryDistrict" | "deliveryPinCode">, "deliveryAddress"> & { deliveryAddress: string; deliveryState: string };
type Named = { id: string; name: string; slug: string; description?: string | null; imageUrl?: string | null; isActive?: boolean; _count?: { products: number } };
type AdminHomepageHeroBanner = { id: string; title: string; defaultImageUrl: string; imageUrl: string | null };
type ProductVariantForm = { id?: string; packSize: string; unit: string; imageUrl: string; piecesPerCase: string; sellerSku: string; price: string; mrp: string; minimumOrderQuantity: string; stockOnHand: string };
type ProductForm = { name: string; categoryId: string; brandId: string; description: string; imageUrl: string; images: string[]; packSize: string; unit: string; hsnCode: string; price: string; mrp: string; taxRate: string; taxInclusivePrice: boolean; sellerSku: string; minimumOrderQuantity: string; stockOnHand: string; variants: ProductVariantForm[]; batchNumber: string; expiresAt: string; status: ProductStatus };
type InventoryRecord = { id: string; sellerSku: string; source: string; price: number | string; mrp: number | string | null; minimumOrderQuantity: number; stockOnHand: number; reservedQuantity: number; commissionRate: number | string; isActive: boolean; product: { id: string; name: string; category: { name: string; slug: string } }; seller: { name: string } };
type InventoryMovementRecord = { id: string; type: string; quantity: number; reason: string; referenceId: string | null; batchNumber: string | null; expiresAt: string | null; createdAt: string; actor: { name: string } | null; offer: { sellerSku: string; product: { name: string; category: { name: string; slug: string } }; seller: { name: string } } };
type DeliveryRecord = { id: string; status: string; trackingNumber: string | null; assignedUser: { id: string; name: string } | null; fulfillmentOrder: { fulfillmentNumber: string; lines: { id: string; productNameSnapshot: string; quantity: number; unitPriceSnapshot: number | string; lineTotal: number | string }[]; customerOrder: { orderNumber: string; status: string; deliveryName: string; deliveryPhone: string; deliveryAddress: string | null; deliveryArea: string; deliveryDistrict: string; deliveryState: string | null; deliveryPinCode: string; total: number | string; paymentMethod: string | null } } };
type LedgerRecord = { payments: { id: string; amount: number | string; status: string; provider: string | null; createdAt: string; customerOrder: { orderNumber: string; retailer: { name: string } } }[]; walletTransactions: { id: string; amount: number | string; type: string; description: string; createdAt: string; wallet: { organization: { name: string } } }[] };
type AdminNotification = { id: string; title: string; body: string; audience: string; isActive: boolean; createdAt: string; _count: { recipients: number } };
type AdminSetting = { key: string; value: Record<string, unknown>; updatedAt: string };
type AdminPromotion = { id: string; title: string; body: string; startsAt: string; endsAt: string; isActive: boolean; type: "FESTIVAL" | "BULK" | "REWARDS"; discountPercent: number | string | null; minimumOrderQuantity: number | null; coinsPer100: number };
type HomeOfferPoster = { id: string; imageUrl: string; title: string; startsAt: string | null; endsAt: string | null; isActive: boolean };
type HomeProductSectionKey = "pesticides" | "equipment" | "fertilizers" | "seeds";
type HomeProductSection = { enabled: boolean; title: string; productIds: string[] };
type HomeProductSections = Record<HomeProductSectionKey, HomeProductSection>;
type SupportTicket = { id: string; subject: string; message: string; status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED"; adminReply: string | null; contactName: string | null; contactEmail: string | null; contactPhone: string | null; createdAt: string; updatedAt: string; organization: { id: string; name: string; email: string | null; phone: string | null } | null };
type PurchaseLine = { id: string; productId: string; quantity: number; receivedQuantity: number; unitCost: number | string; product: { id: string; name: string; packSize: string; unit: string } };
type PurchaseOrder = { id: string; orderNumber: string; status: string; total: number | string; note: string | null; supplier: { id: string; name: string; phone?: string | null; email?: string | null }; lines: PurchaseLine[]; createdAt: string };
type FinanceData = { accounts: { id: string; name: string; type: string; bankName: string | null; accountNumberLast4: string | null; currentBalance: number | string; isActive: boolean }[]; transactions: { id: string; type: string; amount: number | string; category: string | null; reference: string | null; note: string | null; transactionDate: string; account: { name: string; type: string }; partyOrganization: { id: string; name: string; type: string } | null; customerOrder: { orderNumber: string } | null; purchaseOrder: { orderNumber: string } | null }[]; retailerDues: { id: string; name: string; due: number | string }[]; supplierDues: { id: string; name: string; due: number | string }[]; retailerInvoices: { orderId: string; orderNumber: string; retailerId: string; retailerName: string; total: number | string; due: number | string }[]; supplierPayables: { purchaseOrderId: string; orderNumber: string; supplierId: string; supplierName: string; payable: number | string; due: number | string }[]; summary: { retailerDue: number; supplierDue: number; cashAndBank: number; expenses: number; collections: number; refunds: number; supplierPayments: number }; monthlySales: { month: string; total: number; orders: number }[] };
type AdminReports = { orders: { status: string; _count: { _all: number } }[]; orderValues: { count: number; revenue: number }; products: { status: string; _count: { _all: number } }[]; inventory: { offers: number; unitsOnHand: number; lowStockOffers: number }; users: { role: string; _count: { _all: number } }[]; paymentTotals: { status: string; _sum: { amount: number | string | null }; _count: { _all: number } }[]; taxTotals: { status: string; _sum: { taxTotal: number | string | null }; _count: { _all: number } }[] };
type AuditRow = { id: string; action: string; entityType: string; entityId: string; before: unknown; after: unknown; ipAddress: string | null; createdAt: string; actor: { id: string; name: string; email: string; role: string } | null };
type ErrorRecord = { id: string; requestId: string; method: string; path: string; statusCode: number; errorType: string; createdAt: string; actor: { id: string; name: string; role: string } | null };
type BackupRecord = { id: string; fileName: string; status: string; sizeBytes: number | null; errorCode: string | null; createdAt: string; finishedAt: string | null; actor: { id: string; name: string } | null };
type ReturnRecord = { id: string; reason: string; status: string; reviewReason: string | null; requestedAt: string; customerOrder: { id: string; orderNumber: string; retailer: { id: string; name: string; phone: string | null }; total: number | string; status: string } };
type BusinessDashboard = { pendingOrders: number; lowStock: number; expiringProducts: number; expiringLots: { id: string; quantity: number; batchNumber: string | null; expiresAt: string | null; offer: { product: { name: string }; seller: { name: string } } }[]; deliveryStatus: { status: string; _count: { _all: number } }[]; monthlySales: { month: string; total: number; orders: number }[]; retailerDue: number; supplierDue: number; supplierPayments: number; cashAndBank: number; expenses: number; collections: number };

const emptyForm = (categoryId = ""): ProductForm => ({ name: "", categoryId, brandId: "", description: "", imageUrl: "", images: [], packSize: "", unit: "", hsnCode: "", price: "", mrp: "", taxRate: "0", taxInclusivePrice: false, sellerSku: "", minimumOrderQuantity: "1", stockOnHand: "0", variants: [], batchNumber: "", expiresAt: "", status: "APPROVED" });
function savedPackSize(packSize?: string | null, unit?: string | null) {
  const size = packSize?.trim() ?? "";
  const unitText = unit?.trim() ?? "";
  if (!unitText) return size;
  if (/\d/.test(unitText)) return unitText;
  return [size, unitText].filter(Boolean).join(" ");
}
function newSellerSku() {
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `AO-${id.replaceAll("-", "").slice(-7).toUpperCase()}`;
}
const HOME_CARD_DEFAULTS: Record<string, string> = {
  fertilizers: "/agri-one-banner1.png",
  seeds: "/agri-one-banner3.png",
  pesticides: "/agri-one-banner2.png",
};
const HOME_CARD_ORDER = ["seeds", "fertilizers", "pesticides", "equipment"];
const HOME_CARD_LABELS: Record<string, string> = { equipment: "Agro Tools" };
const HOME_PRODUCT_SECTION_META: Record<HomeProductSectionKey, { label: string; title: string; category: RegExp }> = {
  pesticides: { label: "Pesticides", title: "Top Pesticide Products (কীটনাশক)", category: /pesticid|insecticid|fungicid/i },
  equipment: { label: "Agri Tools", title: "Agri Tools (কৃষি যন্ত্রপাতি)", category: /equipment|tool|implement/i },
  fertilizers: { label: "Fertilizer", title: "Popular Fertilizer (সার)", category: /fertiliz|manure/i },
  seeds: { label: "Seeds", title: "Top Seeds (বীজ)", category: /seed/i },
};
const HOME_PRODUCT_SECTION_KEYS = Object.keys(HOME_PRODUCT_SECTION_META) as HomeProductSectionKey[];
type AppProductGroupKey = "seeds" | "fertilizers" | "pesticides" | "equipment";
const APP_PRODUCT_GROUPS: { key: AppProductGroupKey; name: string; translation: string; icon: string; description: string }[] = [
  { key: "seeds", name: "Seeds", translation: "বীজ", icon: "🌱", description: "Seeds and planting material" },
  { key: "fertilizers", name: "Fertilizers", translation: "সার", icon: "🌿", description: "Fertilizer and manure" },
  { key: "pesticides", name: "Pesticides", translation: "কীটনাশক", icon: "🛡", description: "Crop protection products" },
  { key: "equipment", name: "Agro Tools", translation: "কৃষি যন্ত্রপাতি", icon: "⚙", description: "Tools and irrigation" },
];
function appProductGroup(category: { name: string; slug: string }): AppProductGroupKey {
  const value = `${category.slug} ${category.name}`.toLowerCase();
  if (/seed/.test(value)) return "seeds";
  if (/pesticid|insecticid|fungicid|herbicid|crop.?protect/.test(value)) return "pesticides";
  if (/equipment|tool|implement|irrigation/.test(value)) return "equipment";
  return "fertilizers";
}
function appGroupCategory(categories: Named[], group?: AppProductGroupKey) {
  if (!group) return "";
  const matches = categories.filter((category) => appProductGroup(category) === group);
  const exact = matches.find((category) => category.slug === group);
  return exact?.id ?? matches[0]?.id ?? "";
}

function homeProductSectionsFrom(value?: Record<string, unknown>): HomeProductSections {
  return Object.fromEntries(HOME_PRODUCT_SECTION_KEYS.map((key) => {
    const raw = value?.[key] && typeof value[key] === "object" && !Array.isArray(value[key]) ? value[key] as Record<string, unknown> : {};
    return [key, {
      enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
      title: typeof raw.title === "string" && raw.title.trim() ? raw.title : HOME_PRODUCT_SECTION_META[key].title,
      productIds: Array.isArray(raw.productIds) ? [...new Set(raw.productIds.filter((id): id is string => typeof id === "string"))].slice(0, 12) : [],
    }];
  })) as HomeProductSections;
}

export function AdminControlPanel() {
  const router = useRouter();
  const [tab, setTabState] = useState<Tab>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedNavGroup, setExpandedNavGroup] = useState<Tab | null>(null);
  const [financeSection, setFinanceSection] = useState<FinanceSection>("overview");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const hasLoadedAdminOnce = useRef(false);
  const adminTabLoadedAt = useRef(new Map<Tab, number>());
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [overview, setOverview] = useState<Record<string, number>>({});
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountDetail, setAccountDetail] = useState<AccountDetail | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [ordersPageIndex, setOrdersPageIndex] = useState(1);
  const ordersQueryCache = useRef(new Map<string, { data: Order[]; total: number; cachedAt: number }>());
  const setTab = (nextTab: Tab) => {
    setTabState(nextTab);
    if (nextTab === "orders" || nextTab.startsWith("orders-")) setOrdersPageIndex(1);
  };
  const [ordersRefreshSignal, setOrdersRefreshSignal] = useState(0);
  const [orderDateRange, setOrderDateRange] = useState({ from: "", to: "" });
  const [categories, setCategories] = useState<Named[]>([]);
  const [brands, setBrands] = useState<Named[]>([]);
  const [homeCategoryCards, setHomeCategoryCards] = useState<Record<string, string>>({});
  const [homeHeroBanners, setHomeHeroBanners] = useState<AdminHomepageHeroBanner[]>([]);
  const [homeOfferPosters, setHomeOfferPosters] = useState<HomeOfferPoster[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovementRecord[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [ledger, setLedger] = useState<LedgerRecord>({ payments: [], walletTransactions: [] });
  const [reports, setReports] = useState<AdminReports>({ orders: [], orderValues: { count: 0, revenue: 0 }, products: [], inventory: { offers: 0, unitsOnHand: 0, lowStockOffers: 0 }, users: [], paymentTotals: [], taxTotals: [] });
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [settings, setSettings] = useState<AdminSetting[]>([]);
  const [promotions, setPromotions] = useState<AdminPromotion[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [financeData, setFinanceData] = useState<FinanceData | null>(null);
  const [staff, setStaff] = useState<Account[]>([]);
  const [activity, setActivity] = useState<AuditRow[]>([]);
  const [errorRecords, setErrorRecords] = useState<ErrorRecord[]>([]);
  const [backupRecords, setBackupRecords] = useState<BackupRecord[]>([]);
  const [returnRecords, setReturnRecords] = useState<ReturnRecord[]>([]);
  const [businessDashboard, setBusinessDashboard] = useState<BusinessDashboard | null>(null);
  const [adminAccess, setAdminAccess] = useState<{ isSuperAdmin: boolean; adminPermissions: string[] }>({ isSuperAdmin: false, adminPermissions: [] });
  const [homeCardFiles, setHomeCardFiles] = useState<Record<string, File>>({});
  const [homeCardPreviews, setHomeCardPreviews] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm());
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [showProductForm, setShowProductForm] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [newBrand, setNewBrand] = useState("");

  const api = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
    const canRetryRead = (init.method ?? "GET").toUpperCase() === "GET";
    let response: Response;
    for (let attempt = 0; ; attempt += 1) {
      response = await fetch(`${API_BASE()}${path}`, { ...init, headers, cache: "no-store" });
      if (!canRetryRead || response.status < 500 || response.status >= 600 || attempt > 0) break;
      await new Promise((resolve) => window.setTimeout(resolve, 250));
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = typeof body.message === "string" ? body.message : `Request failed (${response.status})`;
      const requestId = typeof body.requestId === "string" ? ` (request ID: ${body.requestId})` : "";
      throw new Error(`${message}${requestId}`);
    }
    return body as T;
  }, [token]);

  const refresh = useCallback(async (silent = false) => {
    if (!token) return;
    if (!silent) { setLoading(true); setError(""); }
    try {
      const access = await api<{ isSuperAdmin: boolean; adminPermissions: string[] }>("/admin/access");
      setAdminAccess(access);
      const can = (permission: string) => hasModulePermission(access, permission);
      const dataTab = settingsPageMap[tab] ?? tab;
      const hasTab = (...values: string[]) => values.includes(tab) || values.includes(dataTab);
      const isOverview = tab === "overview";
      const isProductTab = hasTab("products", "product-catalog", "mobile-home", "offers", "marketing", "promotion-banners", "promotion-featured");
      const isRetailerTab = dataTab === "retailers" || dataTab.startsWith("retailer-") || dataTab.startsWith("support-");
      const isSupplierTab = hasTab("suppliers", "purchases", "report-purchases");
      const needsAccounts = tab === "users" || isRetailerTab || isSupplierTab;
      const isStaffTab = dataTab === "staff" || dataTab.startsWith("staff-") || dataTab === "delivery-staff" || dataTab.startsWith("delivery-");
      const isCatalogTab = isProductTab || hasTab("catalog", "home-cards");
      const isInventoryTab = hasTab("inventory", "inventory-history", "offers", "marketing", "promotion-featured", "report-inventory");
      const isDeliveryTab = dataTab === "delivery" || dataTab.startsWith("delivery-");
      const isFinanceTab = dataTab === "finance" || dataTab === "ledger" || dataTab.startsWith("report-finance") || hasTab("settings-gst", "settings-payments", "retailer-dues");
      const isReportTab = dataTab === "reports" || dataTab.startsWith("report-");
      const isNotificationTab = dataTab === "notifications" || dataTab.startsWith("notification-");
      const isSettingsTab = tab === "settings" || tab.startsWith("settings-") || dataTab === "settings" || hasTab("settings-advanced", "backups", "home-cards", "mobile-home", "community-stats", "catalog");
      const isPromotionTab = dataTab === "marketing" || dataTab.startsWith("promotion-");
      const isPurchasingTab = dataTab === "purchases" || dataTab === "suppliers" || dataTab === "report-purchases";
      const isActivityTab = dataTab === "activity" || dataTab.startsWith("activity-");
      const isReturnsTab = dataTab === "returns" || dataTab.startsWith("return-");
      const isSupportTab = dataTab === "support" || dataTab.startsWith("support-");
      const isRetailerOrdersTab = hasTab("retailer-orders", "retailer-order-history");
      const [stats, productPage, retailerOrgs, supplierOrgs, userPage, orderPage, catalog, homeCards, heroBanners, offerPosters, inventoryRows, movementRows, deliveryRows, ledgerRows, reportData, notificationRows, settingRows, promotionRows, purchaseRows, financeRows, staffRows, activityPage, returnRows, businessData, errorRows, backupRows] = await Promise.all([
        (isReportTab && can("REPORTS") || isOverview && can("DASHBOARD")) ? api<Record<string, number>>("/admin/overview") : Promise.resolve({} as Record<string, number>),
        (isProductTab || isOverview && can("REPORTS")) && can("CATALOG") ? api<{ data: AdminProduct[] }>(`/admin/products?pageSize=${isOverview ? 5 : 100}`) : Promise.resolve({ data: [] as AdminProduct[] }),
        (isRetailerTab || isOverview) && can("RETAILERS") ? api<{ data: Organization[] }>("/admin/organizations?page=1&type=RETAILER") : Promise.resolve({ data: [] as Organization[] }),
        (isSupplierTab || isOverview) && can("RETAILERS") ? api<{ data: Organization[] }>("/admin/organizations?page=1&type=SUPPLIER") : isSupplierTab && can("PURCHASING") ? api<{ data: Organization[] }>("/admin/purchases/suppliers") : Promise.resolve({ data: [] as Organization[] }),
        needsAccounts && can("USERS") ? api<{ data: Account[]; pagination: { totalPages: number } }>("/admin/users?pageSize=100") : Promise.resolve({ data: [] as Account[], pagination: { totalPages: 1 } }),
        (isOverview || isRetailerOrdersTab) && can("ORDERS") ? api<{ data: Order[]; pagination: { total: number } }>(`/admin/orders?page=1&pageSize=${isOverview ? 5 : 100}`) : Promise.resolve({ data: [] as Order[], pagination: { total: 0 } }),
        isCatalogTab && can("CATALOG") ? api<{ categories: Named[]; brands: Named[] }>("/admin/catalog-structure") : Promise.resolve({ categories: [] as Named[], brands: [] as Named[] }),
        hasTab("home-cards") && can("CATALOG") ? api<Record<string, string>>("/admin/home-category-cards") : Promise.resolve({}),
        hasTab("home-cards") && can("CATALOG") ? api<AdminHomepageHeroBanner[]>("/admin/homepage/hero-banners") : Promise.resolve([] as AdminHomepageHeroBanner[]),
        hasTab("offers", "marketing", "promotion-banners") && can("PROMOTIONS") ? api<HomeOfferPoster[]>("/admin/promotions/home-posters") : Promise.resolve([] as HomeOfferPoster[]),
        isInventoryTab && can("INVENTORY") ? api<InventoryRecord[]>("/admin/inventory") : Promise.resolve([] as InventoryRecord[]),
        hasTab("inventory-history") && can("INVENTORY") ? api<InventoryMovementRecord[]>("/admin/inventory/movements") : Promise.resolve([] as InventoryMovementRecord[]),
        isDeliveryTab && can("DELIVERY") ? api<DeliveryRecord[]>("/admin/deliveries") : Promise.resolve([] as DeliveryRecord[]),
        isFinanceTab && can("FINANCE") ? api<LedgerRecord>("/admin/ledger") : Promise.resolve({ payments: [], walletTransactions: [] }),
        isReportTab && can("REPORTS") ? api<AdminReports>("/admin/reports") : Promise.resolve({ orders: [], orderValues: { count: 0, revenue: 0 }, products: [], inventory: { offers: 0, unitsOnHand: 0, lowStockOffers: 0 }, users: [], paymentTotals: [], taxTotals: [] } as AdminReports),
        isNotificationTab && can("NOTIFICATIONS") ? api<AdminNotification[]>("/admin/notifications") : Promise.resolve([] as AdminNotification[]),
        isSettingsTab && can("SETTINGS") ? api<AdminSetting[]>("/admin/settings") : Promise.resolve([] as AdminSetting[]),
        isPromotionTab && can("PROMOTIONS") ? api<AdminPromotion[]>("/admin/promotions") : Promise.resolve([] as AdminPromotion[]),
        isPurchasingTab && can("PURCHASING") ? api<PurchaseOrder[]>("/admin/purchases") : Promise.resolve([] as PurchaseOrder[]),
        isFinanceTab && can("FINANCE") ? api<FinanceData>("/admin/finance") : Promise.resolve(null as FinanceData | null),
        isStaffTab && can("STAFF") ? api<Account[]>("/admin/staff") : Promise.resolve([] as Account[]),
        isActivityTab && can("ACTIVITY") ? api<{ data: AuditRow[] }>("/admin/activity?pageSize=100") : Promise.resolve({ data: [] as AuditRow[] }),
        isReturnsTab && can("RETURNS") ? api<ReturnRecord[]>("/admin/returns") : Promise.resolve([] as ReturnRecord[]),
        (isReportTab && can("REPORTS") || isOverview && can("DASHBOARD")) ? api<BusinessDashboard>("/admin/business-dashboard").catch(() => null) : Promise.resolve(null as BusinessDashboard | null),
        isActivityTab && can("ACTIVITY") ? api<ErrorRecord[]>("/admin/errors") : Promise.resolve([] as ErrorRecord[]),
        hasTab("backups", "settings-backup") && can("SETTINGS") ? api<BackupRecord[]>("/admin/backups") : Promise.resolve([] as BackupRecord[]),
      ]);
      if (needsAccounts && can("USERS")) {
        const accountPages = await Promise.all(Array.from({ length: Math.max(0, userPage.pagination.totalPages - 1) }, (_, index) => api<{ data: Account[] }>(`/admin/users?page=${index + 2}&pageSize=100`)));
        setAccounts([ ...userPage.data, ...accountPages.flatMap((page) => page.data) ]);
      }
      if (isOverview && can("DASHBOARD")) { setOverview(stats); setBusinessDashboard(businessData); }
      if (isOverview) { if (can("CATALOG")) setProducts(productPage.data); if (can("RETAILERS")) setOrganizations([...retailerOrgs.data, ...supplierOrgs.data]); if (can("ORDERS")) { setOrders(orderPage.data); setOrdersTotal(orderPage.pagination.total); } }
      else {
        if (isProductTab && can("CATALOG")) setProducts(productPage.data);
        if (isRetailerTab && can("RETAILERS")) setOrganizations(retailerOrgs.data);
        if (isSupplierTab) setOrganizations([...supplierOrgs.data]);
      }
      if (isRetailerOrdersTab && can("ORDERS")) { setOrders(orderPage.data); setOrdersTotal(orderPage.pagination.total); }
      if (isCatalogTab && can("CATALOG")) { setCategories(catalog.categories); setBrands(catalog.brands); }
      if (hasTab("home-cards")) { setHomeCategoryCards(homeCards); setHomeHeroBanners(heroBanners); }
      if (hasTab("offers", "marketing", "promotion-banners")) setHomeOfferPosters(offerPosters);
      if (isInventoryTab) setInventory(inventoryRows);
      if (hasTab("inventory-history")) setInventoryMovements(movementRows);
      if (isDeliveryTab) setDeliveries(deliveryRows);
      if (isFinanceTab) { setLedger(ledgerRows); setFinanceData(financeRows); }
      if (isReportTab) setReports(reportData);
      if (isReportTab || isOverview) setBusinessDashboard(businessData);
      if (isNotificationTab) setNotifications(notificationRows);
      if (isSettingsTab) setSettings(settingRows);
      if (isPromotionTab) setPromotions(promotionRows);
      if (isPurchasingTab) setPurchaseOrders(purchaseRows);
      if (isStaffTab) setStaff(staffRows);
      if (isActivityTab) { setActivity(activityPage.data); setErrorRecords(errorRows); }
      if (isReturnsTab) setReturnRecords(returnRows);
      if (hasTab("backups", "settings-backup")) setBackupRecords(backupRows);
      if (isSupportTab || isRetailerTab) setSupportTickets(await api<SupportTicket[]>("/support/admin/tickets").catch(() => []));
      const loadedAt = Date.now();
      adminTabLoadedAt.current.set(tab, loadedAt);
      if (tab === "orders" || tab.startsWith("orders-")) {
        for (const orderTab of ["orders", "orders-all", "orders-new", "orders-confirmed", "orders-cancelled"] as Tab[]) adminTabLoadedAt.current.set(orderTab, loadedAt);
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not load admin data";
      setError(message);
      if (message.includes("401") || message.toLowerCase().includes("bearer") || message.toLowerCase().includes("expired")) setToken("");
    } finally { if (!silent) setLoading(false); }
  }, [api, tab, token]);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const transferredToken = fragment.get("agriOneAppToken");
    if (transferredToken) {
      window.sessionStorage.setItem("agri-one-access-token", transferredToken);
      window.sessionStorage.setItem("agri-one-app-auth-bootstrap", transferredToken);
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    queueMicrotask(() => setToken(transferredToken ?? window.sessionStorage.getItem("agri-one-access-token") ?? ""));
  }, []);
  useEffect(() => {
    queueMicrotask(() => {
      if (!token) { hasLoadedAdminOnce.current = false; setLoading(false); return; }
      const showInitialLoader = !hasLoadedAdminOnce.current;
      hasLoadedAdminOnce.current = true;
      const tabCacheTtl = tab === "delivery" ? 60_000 : 15_000;
      if (!showInitialLoader && Date.now() - (adminTabLoadedAt.current.get(tab) ?? 0) < tabCacheTtl) return;
      void refresh(!showInitialLoader);
    });
  }, [tab, token, refresh]);
  useEffect(() => {
    if (!token) return;
    const sync = () => { if (document.visibilityState === "visible") { ordersQueryCache.current.clear(); if (tab === "orders" || tab.startsWith("orders-")) setOrdersRefreshSignal((current) => current + 1); void refresh(true); } };
    const timer = window.setInterval(sync, 60_000);
    window.addEventListener("focus", sync);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", sync); };
  }, [token, refresh, tab]);
  useEffect(() => {
    if (!token || loading || !(tab === "orders" || tab.startsWith("orders-")) || !(adminAccess.isSuperAdmin || adminAccess.adminPermissions.includes("ORDERS"))) return;
    const statuses: Record<string, string> = {
      "orders-new": "PLACED,PARTIALLY_ACCEPTED",
      "orders-confirmed": "ACCEPTED,PARTIALLY_DISPATCHED,DISPATCHED,DELIVERED",
      "orders-cancelled": "CANCELLED,PARTIALLY_CANCELLED,REJECTED",
    };
    const makeParams = (status?: string) => {
      const params = new URLSearchParams({ page: String(ordersPageIndex), pageSize: "25" });
      if (status) params.set("status", status);
      if (tab === "orders-confirmed") params.set("confirmedOnly", "true");
      if (search.trim()) params.set("search", search.trim());
      if (orderDateRange.from) params.set("fromDate", orderDateRange.from);
      if (orderDateRange.to) params.set("toDate", orderDateRange.to);
      return params;
    };
    const params = makeParams(statuses[tab]);
    const allParams = makeParams();
    const cacheKey = params.toString();
    const allCacheKey = allParams.toString();
    const cached = ordersQueryCache.current.get(cacheKey);
    if (cached) {
      setOrders(cached.data);
      setOrdersTotal(cached.total);
      if (Date.now() - cached.cachedAt < 60_000) return;
    } else {
      setOrders([]);
      setOrdersTotal(0);
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          let page: { data: Order[]; pagination: { total: number } };
          const canWarmStatusTabs = ordersPageIndex === 1 && !statuses[tab];
          const allPage = canWarmStatusTabs
            ? await api<{ data: Order[]; pagination: { total: number } }>(`/admin/orders?${allParams}`, { signal: controller.signal })
            : null;
          if (allPage && allPage.pagination.total <= 25) {
            const cachedAt = Date.now();
            ordersQueryCache.current.set(allCacheKey, { data: allPage.data, total: allPage.pagination.total, cachedAt });
            for (const status of Object.values(statuses)) {
              const menuParams = makeParams(status);
              const data = allPage.data.filter((order) => status.split(",").includes(order.status));
              ordersQueryCache.current.set(menuParams.toString(), { data, total: data.length, cachedAt });
            }
            const selectedStatuses = statuses[tab];
            const selectedData = selectedStatuses
              ? allPage.data.filter((order) => selectedStatuses.split(",").includes(order.status))
              : allPage.data;
            page = { data: selectedData, pagination: { total: selectedData.length } };
          } else if (allPage && !statuses[tab]) {
            page = allPage;
          } else {
            page = await api<{ data: Order[]; pagination: { total: number } }>(`/admin/orders?${params}`, { signal: controller.signal });
          }
          ordersQueryCache.current.set(cacheKey, { data: page.data, total: page.pagination.total, cachedAt: Date.now() });
          setOrders(page.data);
          setOrdersTotal(page.pagination.total);
        } catch (cause) {
          if (!controller.signal.aborted) { ordersQueryCache.current.delete(cacheKey); setOrders([]); setOrdersTotal(0); setError(cause instanceof Error ? cause.message : "Could not load orders"); }
        }
      })();
    }, search.trim() ? 180 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [adminAccess, api, loading, orderDateRange, ordersPageIndex, ordersRefreshSignal, search, tab, token]);

  const showNotice = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(""), 2600); };
  const run = async (action: () => Promise<void>, success: string): Promise<boolean> => {
    setBusy(true); setError("");
    try { await action(); ordersQueryCache.current.clear(); ["delivery", "delivery-out-delivery", "delivery-delivered", "delivery-failed", "delivery-returned"].forEach((deliveryTab) => adminTabLoadedAt.current.delete(deliveryTab as Tab)); showNotice(success); await refresh(true); if (tab === "orders" || tab.startsWith("orders-")) setOrdersRefreshSignal((current) => current + 1); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Action failed"); return false; }
    finally { setBusy(false); }
  };
  const filteredProducts = useMemo(() => products.filter((item) => `${item.name} ${item.brand?.name ?? ""} ${item.category.name} ${item.status} ${item.offers.map((offer) => offer.sellerSku).join(" ")}`.toLowerCase().includes(search.toLowerCase())), [products, search]);
  const isRetailerTab = tab === "retailers" || tab.startsWith("retailer-");
  const filteredOrgs = useMemo(() => organizations.filter((item) => item.type === (isRetailerTab ? "RETAILER" : "SUPPLIER") && `${item.name} ${item.email ?? ""} ${item.verificationStatus}`.toLowerCase().includes(search.toLowerCase())), [organizations, search, isRetailerTab]);
  const filteredAccounts = useMemo(() => accounts.filter((item) => `${item.name} ${item.username ?? ""} ${item.email} ${item.role} ${item.organization?.name ?? ""} ${item.status}`.toLowerCase().includes(search.toLowerCase())), [accounts, search]);
  const canManageInventory = hasMenuPermission(adminAccess, "PRODUCTS");
  const canAccess = useCallback((permission: string) => hasMenuPermission(adminAccess, permission), [adminAccess]);
  const visibleNav = useMemo(() => nav.filter((item) => canAccess(item.permission)), [canAccess]);
  const activeGroup = nav.some((item) => item.id === tab) ? tab : legacyNav.find((item) => item.id === tab)?.parent ?? "overview";
  const mobileMenuCount = visibleNav.length + legacyNav.filter((item) => canAccess(item.permission)).length + (canAccess("FINANCE") ? financeSections.length : 0);
  const tabLabel = tab === "finance" ? financeSections.find((item) => item.id === financeSection)?.label ?? "Finance overview" : tab === "settings" ? "General settings" : nav.find((item) => item.id === tab)?.label ?? legacyNav.find((item) => item.id === tab)?.label ?? "Dashboard / Overview";
  const pageTab = settingsPageMap[tab] ?? tab;
  const pageFinanceSection: FinanceSection = tab === "settings-gst" ? "gst-management" : tab === "settings-payments" ? "accounts" : financeSection;
  const retailerWorkspaceView = retailerViewMap[tab] ?? tab;
  const retailerWorkspaceOrganizations = tab === "retailer-pending"
    ? filteredOrgs.filter((item) => item.verificationStatus === "PENDING")
    : tab === "retailer-verified"
      ? filteredOrgs.filter((item) => item.verificationStatus === "APPROVED")
      : tab === "retailer-rejected"
        ? filteredOrgs.filter((item) => item.verificationStatus === "REJECTED")
        : filteredOrgs;
  const activeNavGroup = navGroups.find((group) => group.ids.includes(activeGroup))?.label ?? "Workspace";
  useEffect(() => {
    if (loading || !token || visibleNav.length === 0 || visibleNav.some((item) => item.id === tab) || legacyNav.some((item) => item.id === tab && canAccess(item.permission))) return;
    const first = visibleNav[0];
    const fallbackTab = first.id;
    const frame = window.requestAnimationFrame(() => setTab(fallbackTab));
    return () => window.cancelAnimationFrame(frame);
  }, [canAccess, loading, tab, token, visibleNav]);

  const openNewProduct = (group?: AppProductGroupKey) => { const sku = newSellerSku(); const variant = { packSize: "", unit: "", imageUrl: "", piecesPerCase: "", sellerSku: sku, price: "", mrp: "", minimumOrderQuantity: "1", stockOnHand: "0" }; setEditing(null); setForm({ ...emptyForm(appGroupCategory(categories, group)), sellerSku: sku, variants: [variant] }); setImageFiles([]); setShowProductForm(true); };
  const openEditProduct = (item: AdminProduct) => {
    const ownedOffers = item.offers.filter((entry) => entry.source === "AGRI_ONE_STOCK" && (item.status !== "APPROVED" || entry.isActive));
    const offer = ownedOffers[0] ?? item.offers[0];
    const variants: ProductVariantForm[] = ownedOffers.length ? ownedOffers.map((entry) => ({ id: entry.id, packSize: savedPackSize(entry.packSize || item.packSize, entry.unit || item.unit), unit: "", imageUrl: entry.imageUrl ?? "", piecesPerCase: String(entry.piecesPerCase ?? ""), sellerSku: entry.sellerSku, price: String(entry.price), mrp: String(entry.mrp ?? entry.price), minimumOrderQuantity: String(entry.minimumOrderQuantity), stockOnHand: String(entry.stockOnHand) })) : [{ packSize: savedPackSize(item.packSize, item.unit), unit: "", imageUrl: offer?.imageUrl ?? "", piecesPerCase: String(offer?.piecesPerCase ?? ""), sellerSku: newSellerSku(), price: String(offer?.price ?? ""), mrp: String(offer?.mrp ?? offer?.price ?? ""), minimumOrderQuantity: String(offer?.minimumOrderQuantity ?? 1), stockOnHand: String(offer?.stockOnHand ?? 0) }];
    const images = item.images?.length ? item.images : item.imageUrl ? [item.imageUrl] : [];
    setEditing(item); setImageFiles([]);
    setForm({ name: item.name, categoryId: item.category.id, brandId: item.brand?.id ?? "", description: item.description ?? "", imageUrl: images[0] ?? item.imageUrl ?? "", images, packSize: variants[0].packSize, unit: "", hsnCode: item.hsnCode ?? "", price: variants[0].price, mrp: variants[0].mrp, taxRate: String(item.taxRate ?? 0), taxInclusivePrice: item.taxInclusivePrice ?? false, sellerSku: variants[0].sellerSku, minimumOrderQuantity: variants[0].minimumOrderQuantity, stockOnHand: variants[0].stockOnHand, variants, batchNumber: "", expiresAt: "", status: item.status });
    setShowProductForm(true);
  };
  const selectImages = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    if (form.images.length + imageFiles.length + files.length > 8) { setError("A product can have up to 8 images"); event.target.value = ""; return; }
    if (files.some((file) => !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type))) { setError("Choose JPG, PNG, WebP, or AVIF images"); event.target.value = ""; return; }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) { setError("Each image must be smaller than 5 MB"); event.target.value = ""; return; }
    setError(""); setImageFiles((current) => [...current, ...files]); event.target.value = "";
  };
  const saveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (!form.images.length && !imageFiles.length) throw new Error("Upload at least one product photo before saving");
      const first = form.variants[0];
      if (!first || form.variants.some((variant) => !variant.packSize.trim() || !variant.sellerSku.trim() || variant.price === "" || Number(variant.stockOnHand) < 0)) throw new Error("Add a pack size, price, product code and stock for every size");
      let images = [...form.images];
      if (imageFiles.length) {
        const upload = new FormData(); imageFiles.forEach((file) => upload.append("images", file));
        const result = await api<{ imageUrls: string[] }>("/admin/products/images", { method: "POST", body: upload });
        if (!Array.isArray(result.imageUrls) || result.imageUrls.length !== imageFiles.length || result.imageUrls.some((url) => !url.startsWith("https://"))) throw new Error("Image upload did not finish. Please try again.");
        images = [...images, ...result.imageUrls];
      }
      const body = { ...form, images, imageUrl: images[0] ?? "", packSize: first.packSize.trim(), unit: first.unit.trim(), sellerSku: first.sellerSku.trim(), price: Number(first.price), mrp: Number(first.mrp || first.price), minimumOrderQuantity: Number(first.minimumOrderQuantity), stockOnHand: Number(first.stockOnHand), variants: form.variants.map((variant) => ({ ...variant, imageUrl: variant.imageUrl.startsWith("__pending_") ? images[form.images.length + Number(variant.imageUrl.slice("__pending_".length))] ?? images[0] : variant.imageUrl || images[0], piecesPerCase: variant.piecesPerCase ? Number(variant.piecesPerCase) : null, packSize: variant.packSize.trim(), unit: variant.unit.trim(), sellerSku: variant.sellerSku.trim(), price: Number(variant.price), mrp: Number(variant.mrp || variant.price), minimumOrderQuantity: Number(variant.minimumOrderQuantity), stockOnHand: Number(variant.stockOnHand) })), batchNumber: form.batchNumber.trim() || undefined, expiresAt: form.expiresAt || undefined, brandId: form.brandId || null, taxRate: Number(form.taxRate) };
      await api(editing ? `/admin/products/${editing.id}` : "/admin/products", { method: editing ? "PATCH" : "POST", body: JSON.stringify(body) });
      setShowProductForm(false); setImageFiles([]); showNotice(editing ? "Product updated" : "Product added to catalogue"); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save product"); }
    finally { setBusy(false); }
  };
  const verifyOrganization = (id: string, status: "APPROVED" | "REJECTED" | "NEEDS_CORRECTION") => run(async () => { await api(`/admin/organizations/${id}/verification`, { method: "PATCH", body: JSON.stringify({ status, reason: status === "APPROVED" ? undefined : "Please review the business details and submit corrections." }) }); }, `Business ${status.toLowerCase().replaceAll("_", " ")}`);
  const setRetailerCreditLimit = (id: string, creditLimit: number | null) => run(async () => { await api(`/admin/organizations/${id}/credit-limit`, { method: "PATCH", body: JSON.stringify({ creditLimit }) }); }, "Retailer credit limit saved");
  const setAccountStatus = (id: string, status: "ACTIVE" | "DISABLED") => run(async () => { await api(`/admin/users/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); }, `Account ${status.toLowerCase()}`);
  const setStaffStatus = (id: string, status: "ACTIVE" | "DISABLED") => run(async () => { await api(`/admin/staff/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); }, `Staff account ${status.toLowerCase()}`);
  const deleteStaff = (id: string) => run(async () => { await api(`/admin/staff/${id}`, { method: "DELETE" }); }, "Staff account deleted");
  const openAccount = async (id: string) => { setBusy(true); setError(""); try { setAccountDetail(await api<AccountDetail>(`/admin/users/${id}`)); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load user account details"); } finally { setBusy(false); } };
  const reviewUserDocument = (documentId: string, status: string) => run(async () => { if (!accountDetail?.organization) return; await api(`/admin/organizations/${accountDetail.organization.id}/documents/${documentId}/review`, { method: "PATCH", body: JSON.stringify({ status, reason: status === "APPROVED" ? undefined : "Please submit a clearer or corrected document." }) }); setAccountDetail(await api<AccountDetail>(`/admin/users/${accountDetail.id}`)); }, `Document ${status.toLowerCase().replaceAll("_", " ")}`);
  const reviewUserCertificate = (applicationId: string, status: string) => run(async () => { if (!accountDetail?.organization) return; await api(`/admin/organizations/${accountDetail.organization.id}/certificate-applications/${applicationId}/review`, { method: "PATCH", body: JSON.stringify({ status, reason: status === "APPROVED" ? undefined : "Please contact support for the required corrections." }) }); setAccountDetail(await api<AccountDetail>(`/admin/users/${accountDetail.id}`)); }, `Certificate ${status.toLowerCase().replaceAll("_", " ")}`);
  const downloadUserDocument = async (documentId: string) => { if (!accountDetail?.organization) return; try { const response = await fetch(`${API_BASE()}/admin/organizations/${accountDetail.organization.id}/documents/${documentId}/file`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }); if (!response.ok) throw new Error(`File request failed (${response.status})`); const url = URL.createObjectURL(await response.blob()); const link = document.createElement("a"); link.href = url; link.download = "compliance-document"; link.click(); URL.revokeObjectURL(url); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not download document"); } };
  const setAdminPermissions = (id: string, permissions: string[]) => run(async () => { await api(`/admin/users/${id}/permissions`, { method: "PATCH", body: JSON.stringify({ permissions }) }); }, "Admin permissions updated");
  const setSupplierPermissions = (id: string, permissions: string[]) => run(async () => { await api(`/admin/suppliers/${id}/permissions`, { method: "PATCH", body: JSON.stringify({ permissions }) }); }, "Supplier permissions updated");
  const setStaffPermissions = (id: string, permissions: string[]) => run(async () => { await api(`/admin/staff/${id}/permissions`, { method: "PATCH", body: JSON.stringify({ permissions }) }); }, "Staff permissions updated");
  const updateStaffCredentials = (id: string, payload: { name?: string; username?: string; password?: string; phone?: string; role?: string }) => run(async () => { await api(`/admin/staff/${id}/credentials`, { method: "PATCH", body: JSON.stringify(payload) }); }, "Staff account updated");
  const setOrderStatus = (id: string, status: string) => run(async () => { await api(`/admin/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); }, "Order status updated");
  const confirmOrderForDelivery = async (order: Order) => {
    const shipments = order.fulfillments.map((fulfillment) => fulfillment.shipment).filter((shipment): shipment is NonNullable<typeof shipment> => shipment != null && !["OUT_FOR_DELIVERY", "DELIVERED", "RETURNING", "RETURNED"].includes(shipment.status));
    if (!shipments.length) { setError("This order has no shipment ready to move Out for Delivery."); return; }
    const completed = await run(async () => { for (const shipment of shipments) await api(`/admin/deliveries/${shipment.id}/status`, { method: "PATCH", body: JSON.stringify({ status: "OUT_FOR_DELIVERY" }) }); }, "Order moved to Out for Delivery");
    if (completed) setTab("delivery-out-delivery");
  };
  const removeConfirmedOrder = (id: string, orderNumber: string) => { if (!window.confirm(`Remove ${orderNumber} from Confirmed Orders? It will stay in All Orders and Delivery.`)) return; void run(async () => { await api(`/admin/orders/${id}/confirmed-list`, { method: "DELETE" }); }, "Order removed from Confirmed Orders"); };
  const saveOrderDeliveryAddress = (id: string, value: OrderDeliveryUpdate) => run(async () => { await api(`/admin/orders/${id}/delivery-address`, { method: "PATCH", body: JSON.stringify(value) }); }, "Delivery address updated; retailer app and invoice refreshed");
  const reviewOrderReturn = (orderNumber: string, returnId: string, status: string) => run(async () => { await api(`/admin/orders/${encodeURIComponent(orderNumber)}/returns/${returnId}/review`, { method: "PATCH", body: JSON.stringify({ status, reviewReason: status === "REJECTED" ? "Please contact support for return details." : undefined }) }); }, `Return ${status.toLowerCase()}`);
  const setDeliveryStatus = (id: string, status: string, trackingNumber = "") => run(async () => { await api(`/admin/deliveries/${id}/status`, { method: "PATCH", body: JSON.stringify({ status, trackingNumber: trackingNumber || undefined }) }); }, "Delivery status updated");
  const assignDelivery = (id: string, assignedUserId: string | null) => run(async () => { await api(`/admin/deliveries/${id}/assignment`, { method: "PATCH", body: JSON.stringify({ assignedUserId }) }); }, assignedUserId ? "Delivery staff assigned" : "Delivery staff unassigned");
  const setPaymentStatus = (id: string, status: string) => run(async () => { await api(`/admin/payments/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); }, "Payment status updated");
  const createNotification = (title: string, body: string, audience: string) => run(async () => { await api("/admin/notifications", { method: "POST", body: JSON.stringify({ title, body, audience }) }); }, "Notification published");
  const setNotificationStatus = (id: string, isActive: boolean) => run(async () => { await api(`/admin/notifications/${id}/status`, { method: "PATCH", body: JSON.stringify({ isActive }) }); }, "Notification updated");
  const updateSetting = (key: string, value: Record<string, unknown>) => run(async () => { await api(`/admin/settings/${encodeURIComponent(key)}`, { method: "PUT", body: JSON.stringify({ value }) }); }, "Setting saved");
  const createPromotion = (title: string, body: string, startsAt: string, endsAt: string, type: string, discountPercent: number, minimumOrderQuantity: number, coinsPer100: number) => run(async () => { await api("/admin/promotions", { method: "POST", body: JSON.stringify({ title, body, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(), type, ...(type !== "REWARDS" ? { discountPercent } : {}), ...(type === "BULK" ? { minimumOrderQuantity } : {}), ...(type === "REWARDS" ? { coinsPer100 } : {}) }) }); }, "Promotion published");
  const setPromotionStatus = (id: string, isActive: boolean) => run(async () => { await api(`/admin/promotions/${id}/status`, { method: "PATCH", body: JSON.stringify({ isActive }) }); }, "Promotion updated");
  const uploadHomeOfferPosters = (files: File[]) => run(async () => {
    const data = new FormData(); files.forEach((file) => data.append("images", file, file.name));
    const updated = await api<HomeOfferPoster[]>("/admin/promotions/home-posters", { method: "POST", body: data });
    setHomeOfferPosters(updated);
  }, `${files.length} offer poster${files.length === 1 ? "" : "s"} published on the website and app`);
  const deleteHomeOfferPoster = (id: string) => run(async () => {
    await api(`/admin/promotions/home-posters/${encodeURIComponent(id)}`, { method: "DELETE" });
    setHomeOfferPosters((current) => current.filter((poster) => poster.id !== id));
  }, "Offer poster removed from the website and app");
  const updateHomeOfferPoster = (id: string, value: { title: string; startsAt: string | null; endsAt: string | null; isActive: boolean }) => run(async () => {
    const updated = await api<HomeOfferPoster[]>(`/admin/promotions/home-posters/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(value) });
    setHomeOfferPosters(updated);
  }, "Offer poster settings saved");
  const reorderHomeOfferPosters = (ids: string[]) => run(async () => {
    const updated = await api<HomeOfferPoster[]>("/admin/promotions/home-posters/reorder", { method: "POST", body: JSON.stringify({ ids }) });
    setHomeOfferPosters(updated);
  }, "Offer poster order saved");
  const updateSupportTicket = (id: string, status: SupportTicket["status"], adminReply: string) => run(async () => { await api(`/support/admin/tickets/${id}`, { method: "PATCH", body: JSON.stringify({ status, adminReply }) }); }, "Support ticket updated");
  const createPurchaseOrder = (payload: { supplierOrganizationId: string; note: string; lines: { productId: string; quantity: number; unitCost: number }[] }) => run(async () => { await api("/admin/purchases", { method: "POST", body: JSON.stringify(payload) }); }, "Purchase order saved as draft");
  const approvePurchaseOrder = (id: string) => run(async () => { await api(`/admin/purchases/${id}/approve`, { method: "PATCH" }); }, "Purchase order approved");
  const receivePurchaseOrder = (id: string, lines: { lineId: string; quantity: number }[]) => run(async () => { await api(`/admin/purchases/${id}/receive`, { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({ lines }) }); }, "Stock receipt posted");
  const createCashAccount = (payload: { name: string; type: string; bankName?: string; accountNumberLast4?: string; openingBalance: number }) => run(async () => { await api("/admin/finance/accounts", { method: "POST", body: JSON.stringify(payload) }); }, "Cash or bank account created");
  const setCashAccountStatus = (id: string, isActive: boolean) => run(async () => { await api(`/admin/finance/accounts/${id}/status`, { method: "PATCH", body: JSON.stringify({ isActive }) }); }, `Account ${isActive ? "activated" : "deactivated"}`);
  const transferCashBetweenAccounts = (payload: { fromAccountId: string; toAccountId: string; amount: number; reference?: string; note?: string }) => run(async () => { await api("/admin/finance/transfers", { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(payload) }); }, "Account transfer posted");
  const collectRetailerPayment = (payload: { retailerId: string; orderId: string; accountId: string; amount: number; reference?: string; note?: string }) => run(async () => { await api("/admin/finance/collections", { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(payload) }); }, "Retailer payment recorded");
  const paySupplier = (payload: { purchaseOrderId: string; accountId: string; amount: number; reference?: string; note?: string }) => run(async () => { await api("/admin/finance/supplier-payments", { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(payload) }); }, "Supplier payment recorded");
  const refundRetailerReceipt = (payload: { receiptTransactionId: string; accountId: string; amount: number; reason: string }) => run(async () => { await api("/admin/finance/refunds", { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(payload) }); }, "Retailer refund recorded");
  const postExpense = (payload: { accountId: string; category: string; amount: number; note: string; reference?: string; transactionDate?: string }) => run(async () => { await api("/admin/finance/expenses", { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(payload) }); }, "Business expense recorded");
  const createStaff = (payload: { name: string; username: string; phone?: string; password: string; role: string; permissions?: string[] }) => run(async () => { await api("/admin/staff", { method: "POST", body: JSON.stringify(payload) }); }, "Staff account created");
  const adjustInventory = (id: string, payload: { quantityDelta: number; reason: string; batchNumber?: string; expiresAt?: string }) => run(async () => { await api(`/admin/inventory/${id}/adjustment`, { method: "POST", body: JSON.stringify(payload) }); }, "Stock adjustment recorded");
  const createDatabaseBackup = () => run(async () => { await api("/admin/backups", { method: "POST" }); }, "Database backup completed");
  const downloadDatabaseBackup = (id: string) => run(async () => {
    const response = await fetch(`${API_BASE()}/admin/backups/${encodeURIComponent(id)}/download`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.message ?? `Backup download failed (${response.status})`); }
    const file = backupRecords.find((item) => item.id === id);
    if (!file) throw new Error("Backup record was not found. Refresh the list and try again.");
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a"); link.href = url; link.download = file.fileName; document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "Backup downloaded. Keep a copy outside the server.");
  const saveOffer = (id: string, payload: Omit<AdminOffer, "id" | "sellerSku" | "source" | "seller" | "reservedQuantity">) => run(async () => { await api(`/admin/offers/${id}`, { method: "PATCH", body: JSON.stringify(payload) }); }, "Seller offer and stock updated");
  const saveMobileHomeTopSelling = (value: { enabled: boolean; title: string; subtitle: string; productIds: string[] }) => run(async () => { await api("/admin/homepage/top-selling", { method: "PUT", body: JSON.stringify(value) }); }, "Top Selling section updated on website and app");
  const saveMobileHomeProductSections = (value: HomeProductSections) => run(async () => { await api("/admin/homepage/product-sections", { method: "PUT", body: JSON.stringify(value) }); }, "Homepage product rows updated on website and app");
  const deleteProduct = (product: AdminProduct) => { if (!window.confirm(`Permanently delete “${product.name}”? This cannot be undone.`)) return; void run(async () => { await api(`/admin/products/${product.id}`, { method: "DELETE" }); }, "Product deleted"); };
  const addNamed = (kind: "categories" | "brands", name: string, clear: () => void) => run(async () => { await api(`/admin/${kind}`, { method: "POST", body: JSON.stringify({ name }) }); clear(); }, `${kind === "categories" ? "Category" : "Brand"} added`);
  const addProductNamedRecord = async (kind: "categories" | "brands", name: string): Promise<Named | null> => {
    setBusy(true); setError("");
    try {
      const item = await api<Named>(`/admin/${kind}`, { method: "POST", body: JSON.stringify({ name }) });
      if (kind === "categories") setCategories((current) => current.some((record) => record.id === item.id) ? current : [...current, item]);
      else setBrands((current) => current.some((record) => record.id === item.id) ? current : [...current, item]);
      showNotice(`${kind === "categories" ? "Category" : "Brand"} added`);
      await refresh();
      return item;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add catalogue option");
      return null;
    } finally { setBusy(false); }
  };
  const saveBrand = (id: string, details: { name: string; description: string; imageUrl: string }, file?: File) => run(async () => {
    let imageUrl = details.imageUrl;
    if (file) { const data = new FormData(); data.set("image", file); const uploaded = await api<{ imageUrl: string }>("/admin/brands/image", { method: "POST", body: data }); imageUrl = uploaded.imageUrl; }
    await api(`/admin/brands/${id}`, { method: "PATCH", body: JSON.stringify({ ...details, imageUrl }) });
  }, "Brand details published to the homepage");
  const deleteCategory = (category: Named) => {
    if (!window.confirm(`Delete the “${category.name}” category? Categories with products cannot be deleted.`)) return;
    void run(async () => { await api(`/admin/categories/${category.id}`, { method: "DELETE" }); }, `Category “${category.name}” deleted`);
  };
  const deleteBrand = (brand: Named) => {
    if (!window.confirm(`Delete the “${brand.name}” brand? Its products will stay in the catalogue without a brand.`)) return;
    void run(async () => { await api(`/admin/brands/${brand.id}`, { method: "DELETE" }); }, `Brand “${brand.name}” deleted`);
  };
  const selectHomeCardImage = (slug: string, file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type) || file.size > 5 * 1024 * 1024) { setError("Choose a JPG, PNG, WebP, or AVIF image under 5 MB"); return; }
    setError("");
    setHomeCardFiles((current) => ({ ...current, [slug]: file }));
    if (homeCardPreviews[slug]) URL.revokeObjectURL(homeCardPreviews[slug]);
    setHomeCardPreviews((current) => ({ ...current, [slug]: URL.createObjectURL(file) }));
  };
  const uploadHomeCardImage = async (slug: string) => {
    const file = homeCardFiles[slug];
    if (!file) return;
    setBusy(true); setError("");
    try {
      const data = new FormData(); data.set("image", file);
      const result = await api<{ slug: string; imageUrl: string }>(`/admin/home-category-cards/${slug}/image`, { method: "POST", body: data });
      setHomeCategoryCards((current) => ({ ...current, [result.slug]: result.imageUrl }));
      setHomeCardFiles((current) => { const next = { ...current }; delete next[slug]; return next; });
      if (homeCardPreviews[slug]) URL.revokeObjectURL(homeCardPreviews[slug]);
      setHomeCardPreviews((current) => { const next = { ...current }; delete next[slug]; return next; });
      showNotice(`${HOME_CARD_LABELS[slug] ?? categories.find((item) => item.slug === slug)?.name ?? "Category"} image published on website and app`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not upload category image"); }
    finally { setBusy(false); }
  };
  const removeHomeCardImage = async (slug: string) => {
    if (homeCardPreviews[slug]) URL.revokeObjectURL(homeCardPreviews[slug]);
    if (!homeCategoryCards[slug]) {
      setHomeCardFiles((current) => { const next = { ...current }; delete next[slug]; return next; });
      setHomeCardPreviews((current) => { const next = { ...current }; delete next[slug]; return next; });
      return;
    }
    setBusy(true); setError("");
    try {
      await api(`/admin/home-category-cards/${slug}/image`, { method: "DELETE" });
      setHomeCategoryCards((current) => { const next = { ...current }; delete next[slug]; return next; });
      setHomeCardFiles((current) => { const next = { ...current }; delete next[slug]; return next; });
      setHomeCardPreviews((current) => { const next = { ...current }; delete next[slug]; return next; });
      showNotice(`${HOME_CARD_LABELS[slug] ?? categories.find((item) => item.slug === slug)?.name ?? "Category"} image removed; the default image is restored`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not remove category image"); }
    finally { setBusy(false); }
  };
  const uploadHomepageHeroBanner = (id: string, file: File) => run(async () => {
    const data = new FormData(); data.set("image", file, file.name);
    const updated = await api<AdminHomepageHeroBanner[]>(`/admin/homepage/hero-banners/${encodeURIComponent(id)}/image`, { method: "POST", body: data });
    setHomeHeroBanners(updated);
  }, "Homepage banner replaced");
  const resetHomepageHeroBanner = (id: string) => run(async () => {
    const updated = await api<AdminHomepageHeroBanner[]>(`/admin/homepage/hero-banners/${encodeURIComponent(id)}/image`, { method: "DELETE" });
    setHomeHeroBanners(updated);
  }, "Homepage banner restored to its original image");

  if (!token) return <div className="admin-auth-screen"><div><span className="admin-auth-icon"><BrandMark className="admin-auth-mark"/></span><h1>Admin sign-in required</h1><p>Sign in with an administrator account to manage the Agri-One marketplace.</p>{error && <p className="admin-error">{error}</p>}<Link className="agri-primary-button" href="/login?next=%2Fadmin">Go to Admin Login</Link></div></div>;

  return <div className={`admin-console${tab === "orders" || tab.startsWith("orders-") ? " admin-console-orders" : ""}${tab === "retailers" ? " admin-console-retailers" : ""}`}>
    {mobileMenuOpen && <button type="button" className="admin-mobile-menu-backdrop" aria-label="Close admin menu" onClick={() => setMobileMenuOpen(false)}/>}<aside className={`admin-sidebar${mobileMenuOpen ? " is-mobile-open" : ""}`} onClick={(event) => { if ((event.target as HTMLElement).closest(".admin-subnav button") || !(event.target as HTMLElement).closest("[data-nav-parent]")) setMobileMenuOpen(false); }}><Link href="/" className="admin-brand"><BrandMark className="admin-brand-mark"/><b>Agri-One<small>Platform Admin</small></b></Link><div className="admin-mobile-drawer-heading"><div><span>ADMIN WORKSPACE</span><b>Your modules</b><small>{mobileMenuCount} sections enabled for your account</small></div><button type="button" aria-label="Close admin menu" onClick={() => setMobileMenuOpen(false)}>{String.fromCharCode(10005)}</button></div><nav aria-label="Admin sections">{navGroups.map((group) => { const items = visibleNav.filter((item) => group.ids.includes(item.id)); return items.length ? <div className="admin-nav-group" key={group.label}><span className="admin-nav-group-label">{group.label}</span>{items.map((item) => { const childItems = legacyNav.filter((entry) => entry.parent === item.id && canAccess(entry.permission)); return <div className="admin-nav-item" key={item.id}><button className={activeGroup === item.id || expandedNavGroup === item.id ? "is-active" : ""} aria-current={tab === item.id ? "page" : undefined} aria-expanded={item.id === "finance" || childItems.length ? expandedNavGroup === item.id : undefined} data-nav-parent={item.id === "finance" || childItems.length ? "true" : undefined} onClick={() => { setExpandedNavGroup(item.id === "finance" || childItems.length ? (expandedNavGroup === item.id ? null : item.id) : null); if (item.id !== "reports") setTab(item.id === "purchases" && !canAccess("PURCHASING") ? "suppliers" : item.id === "products" && !canAccess("CATALOG") ? "inventory" : item.id === "settings" && !canAccess("SETTINGS") ? "catalog" : item.id === "staff" && !canAccess("STAFF") ? "users" : item.id); if (item.id === "finance") setFinanceSection("overview"); setSearch(""); }}><span aria-hidden="true">{item.icon}</span>{item.label}{item.id === "products" && overview.pendingProducts > 0 && <i>{overview.pendingProducts}</i>}{childItems.length > 0 && <small className="admin-nav-expand-indicator" aria-hidden="true">{expandedNavGroup === item.id ? String.fromCharCode(8963) : String.fromCharCode(8964)}</small>}</button>{expandedNavGroup === item.id && item.id === "finance" && <div className="admin-subnav finance-sidebar-subnav" aria-label="Finance sections">{financeSections.map((entry) => <button type="button" key={entry.id} className={tab === "finance" && financeSection === entry.id ? "is-active" : ""} aria-current={tab === "finance" && financeSection === entry.id ? "page" : undefined} onClick={() => { setTab("finance"); setExpandedNavGroup("finance"); setFinanceSection(entry.id); setSearch(""); }}><span aria-hidden="true">{entry.icon}</span>{entry.label}</button>)}{childItems.map((entry) => <button type="button" key={entry.id} className={tab === entry.id ? "is-active" : ""} aria-current={tab === entry.id ? "page" : undefined} onClick={() => { setTab(entry.id); setExpandedNavGroup(entry.parent); setSearch(""); }}>{entry.label}</button>)}</div>}{expandedNavGroup === item.id && item.id === "settings" && childItems.length > 0 && <div className="admin-subnav finance-sidebar-subnav settings-sidebar-subnav" aria-label="Settings sections">{childItems.map((entry) => <button type="button" key={entry.id} className={tab === entry.id ? "is-active" : ""} aria-current={tab === entry.id ? "page" : undefined} onClick={() => { setTab(entry.id); setExpandedNavGroup(entry.parent); setSearch(""); }}><span aria-hidden="true">{entry.id === "catalog" ? "\u25EB" : entry.id === "home-cards" ? "\u25A3" : entry.id === "mobile-home" ? "\u2302" : entry.id === "settings-advanced" ? "\u2699" : "\u25A4"}</span>{entry.label}</button>)}</div>}{expandedNavGroup === item.id && item.id !== "finance" && item.id !== "settings" && childItems.length > 0 && <div className="admin-subnav admin-nested-nav" aria-label={group.label + " sections"}>{childItems.map((entry) => <button type="button" key={entry.id} className={tab === entry.id ? "is-active" : ""} aria-current={tab === entry.id ? "page" : undefined} onClick={() => { setTab(entry.id); setExpandedNavGroup(entry.parent); setSearch(""); }}>{entry.label}</button>)}</div>}</div>; })}</div> : null; })}</nav><div className="admin-side-bottom"><span className="admin-avatar">AO</span><div><b>Administrator</b><small>{adminAccess.isSuperAdmin ? "Super admin" : "Scoped admin access"}</small></div><button className="admin-signout" onClick={() => { const mobileAppSession = Boolean(window.sessionStorage.getItem("agri-one-app-auth-bootstrap")); window.sessionStorage.removeItem("agri-one-access-token"); window.sessionStorage.removeItem("agri-one-app-auth-bootstrap"); setToken(""); if (mobileAppSession) { const message = JSON.stringify({ type: "agri-one-admin-logout" }); const nativeBridge = (window as Window & { ReactNativeWebView?: { postMessage: (value: string) => void } }).ReactNativeWebView; if (nativeBridge) { nativeBridge.postMessage(message); return; } if (window.parent !== window) { window.parent.postMessage({ type: "agri-one-admin-logout" }, "*"); return; } router.replace("/login?agriOneMobileLogout=1"); return; } router.push("/login"); }}>Sign out</button></div></aside>
    <main className="admin-main"><header className="admin-topbar"><button type="button" className="admin-mobile-menu-toggle" aria-expanded={mobileMenuOpen} aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} onClick={() => setMobileMenuOpen((open) => !open)}><span aria-hidden="true">{String.fromCharCode(9776)}</span><span>Menu</span></button><div><span>Admin / {activeNavGroup} /</span> {tabLabel}</div><div><span className="admin-live-dot"/><span className="admin-live-label">Live</span><button type="button" className="admin-topbar-refresh" aria-label="Refresh admin data" onClick={() => { ordersQueryCache.current.clear(); if (tab === "orders" || tab.startsWith("orders-")) setOrdersRefreshSignal((current) => current + 1); void refresh(); }}>{String.fromCharCode(8635)} Refresh</button></div></header><div className="admin-page">
      <div className="admin-page-heading" data-tab={tab}><div>{!cleanAdminHeadingTabs.has(tab) && <span className="admin-eyebrow">AGRI-ONE CONTROL CENTER</span>}<h1>{tab === "overview" ? "Marketplace overview" : tabLabel}</h1>{!cleanAdminHeadingTabs.has(tab) && <p>{tab === "overview" ? "Manage the entire marketplace from one place." : tab === "finance" && financeSection === "overview" ? "Balances, outstanding dues and key activity from your finance records." : tab === "finance" ? `Manage ${tabLabel.toLowerCase()} in one place.` : tab === "activity" ? "Track platform changes, review before-and-after details, and monitor API errors." : tab === "settings" ? "Set retailer contact details and the business profile used on invoices." : tab === "settings-advanced" ? "Review and manage backend configuration keys." : tab === "backups" ? "Create private database backups and review previous backup jobs." : `Review and manage ${tabLabel.toLowerCase()} across the platform.`}</p>}</div>{tab === "products" && <button className="admin-primary" onClick={() => openNewProduct()}>+ Add Product</button>}</div>
      {error && <div className="admin-error" role="alert">{error}<button onClick={() => setError("")}>×</button></div>}
      {loading && <div className="admin-loading">Loading live marketplace data…</div>}
      {!loading && visibleNav.length === 0 && <section className="admin-panel admin-no-module-access"><PanelTitle title="No modules assigned" caption="Ask your Super Admin to enable the sections you need."/></section>}
      {!loading && tab === "overview" && canAccess("DASHBOARD") && <Overview stats={overview} products={products.slice(0, 5)} orders={orders.slice(0, 5)} organizations={organizations.filter((item) => item.verificationStatus === "PENDING").slice(0, 5)} businessDashboard={businessDashboard} onTab={setTab}/>}
      {!loading && (tab === "products" || tab === "product-catalog") && <ProductsPanel products={filteredProducts} search={search} onSearch={setSearch} onEdit={openEditProduct} onNew={openNewProduct} onOfferSave={saveOffer} canManageInventory={canManageInventory} onDelete={deleteProduct}/>}
      {!loading && (tab === "retailers" || tab.startsWith("retailer-")) && <div className="admin-retailer-workspace" data-view={retailerWorkspaceView}><RetailersPanel organizations={retailerWorkspaceOrganizations} accounts={accounts.filter((item) => item.role === "RETAILER")} orders={orders} retailerDues={financeData?.retailerDues ?? []} supportTickets={supportTickets} search={search} onSearch={setSearch} onVerify={verifyOrganization} onCreditLimit={setRetailerCreditLimit} onAccountStatus={setAccountStatus} onOpenAccount={openAccount} onOpenSupport={() => setTab("support")} canViewFinance={canAccess("FINANCE")} canViewOrders={canAccess("ORDERS")} busy={busy} view={retailerWorkspaceView as Tab}/></div>}
      {!loading && tab === "suppliers" && <OrganizationsPanel organizations={filteredOrgs} accounts={accounts.filter((item) => item.role === "SUPPLIER")} search={search} onSearch={setSearch} onVerify={verifyOrganization} onAccountStatus={setAccountStatus} onSupplierPermissions={setSupplierPermissions} canAssignPermissions={adminAccess.isSuperAdmin} busy={busy}/>}
      {!loading && tab === "users" && <AllAccountsPanel accounts={filteredAccounts} search={search} onSearch={setSearch} onAccountStatus={setAccountStatus} onAdminPermissions={setAdminPermissions} onSupplierPermissions={setSupplierPermissions} canAssignPermissions={adminAccess.isSuperAdmin} onOpenAccount={openAccount} busy={busy}/>}
      {!loading && (tab === "orders" || tab.startsWith("orders-")) && <OrdersWorkspace tab={tab} orders={orders} total={ordersTotal} page={ordersPageIndex} onPageChange={setOrdersPageIndex} search={search} onSearch={(value) => { setSearch(value); setOrdersPageIndex(1); }} fromDate={orderDateRange.from} toDate={orderDateRange.to} onDateRangeChange={(range) => { setOrderDateRange(range); setOrdersPageIndex(1); }} onStatus={setOrderStatus} onReturnStatus={reviewOrderReturn} onSaveDeliveryAddress={saveOrderDeliveryAddress} onOpenDelivery={() => setTab("delivery")} onConfirmForDelivery={confirmOrderForDelivery} onRemoveConfirmedOrder={removeConfirmedOrder} busy={busy}/>}
      {!loading && tab === "purchases" && <PurchasesPanel orders={purchaseOrders} suppliers={organizations.filter((item) => item.type === "SUPPLIER" && item.verificationStatus === "APPROVED")} products={products.filter((item) => item.status === "APPROVED")} busy={busy} onCreate={createPurchaseOrder} onApprove={approvePurchaseOrder} onReceive={receivePurchaseOrder}/>}
      {!loading && pageTab === "finance" && financeData && <FinancePanel section={pageFinanceSection} data={financeData} busy={busy} onCreateAccount={createCashAccount} onSetAccountStatus={setCashAccountStatus} onTransfer={transferCashBetweenAccounts} onCollect={collectRetailerPayment} onPaySupplier={paySupplier} onRefund={refundRetailerReceipt} onExpense={postExpense}/>}
      {!loading && (tab === "returns" || tab.startsWith("return-")) && <ReturnsPanel view={tab} returns={returnRecords} busy={busy} onReview={reviewOrderReturn}/>}
      {!loading && (tab === "staff" || tab.startsWith("staff-")) && <StaffPanel view={tab} staff={staff} busy={busy} isSuperAdmin={adminAccess.isSuperAdmin} onCreate={createStaff} onStatus={setStaffStatus} onDelete={deleteStaff} onPermissions={setStaffPermissions} onCredentials={updateStaffCredentials}/>}
      {!loading && (tab === "activity" || tab.startsWith("activity-")) && <ActivityPanel view={tab} events={activity} errors={errorRecords}/>}
      {!loading && tab === "catalog" && <CatalogPanel categories={categories} brands={brands} newCategory={newCategory} newBrand={newBrand} setNewCategory={setNewCategory} setNewBrand={setNewBrand} addNamed={addNamed} onDeleteCategory={deleteCategory} onDeleteBrand={deleteBrand} onSaveBrand={saveBrand} busy={busy}/>}
      {!loading && pageTab === "home-cards" && <><HomeHeroBannersPanel banners={homeHeroBanners} busy={busy} onSave={uploadHomepageHeroBanner} onReset={resetHomepageHeroBanner}/><HomeCardsPanel categories={categories.filter((item) => item.isActive !== false && HOME_CARD_ORDER.includes(item.slug))} cards={homeCategoryCards} files={homeCardFiles} previews={homeCardPreviews} onSelect={selectHomeCardImage} onSave={uploadHomeCardImage} onRemove={removeHomeCardImage} busy={busy}/></>}
      {!loading && pageTab === "mobile-home" && <><MobileHomePanel key={settings.find((item) => item.key === "mobile.home.top-selling")?.updatedAt ?? "top-defaults"} products={products} settings={settings} busy={busy} onSave={saveMobileHomeTopSelling}/><HomeProductSectionsPanel key={settings.find((item) => item.key === "mobile.home.product-sections")?.updatedAt ?? "sections-defaults"} products={products} settings={settings} busy={busy} onSave={saveMobileHomeProductSections}/></>}
      {!loading && tab === "community-stats" && <CommunityStatsPanel key={settings.find((item) => item.key === "homepage.community-stats")?.updatedAt ?? "community-counts-defaults"} setting={settings.find((item) => item.key === "homepage.community-stats")} busy={busy} onSave={(value) => updateSetting("homepage.community-stats", value)}/>}
      {!loading && (tab === "offers" || tab === "marketing" || tab === "promotion-banners") && <HomeOfferPostersPanel hideTitle={tab === "promotion-banners"} posters={homeOfferPosters} busy={busy} onUpload={uploadHomeOfferPosters} onDelete={deleteHomeOfferPoster} onUpdate={updateHomeOfferPoster} onReorder={reorderHomeOfferPosters}/>}
      {!loading && ["reports", "inventory", "inventory-history", "ledger", "delivery", "delivery-all", "delivery-pending", "delivery-assign", "delivery-staff", "delivery-active", "delivery-out-delivery", "delivery-delivered", "delivery-failed", "delivery-returned", "delivery-charges", "offers", "marketing", "promotion-all", "promotion-create", "promotion-discounts", "promotion-coupons", "promotion-featured", "report-sales", "report-orders", "report-retailers", "report-products", "report-inventory", "report-purchases", "report-finance", "report-delivery", "report-gst", "report-exports", "notifications", "notification-all", "notification-send", "notification-retailers", "notification-orders", "notification-payments", "notification-stock", "settings", "settings-advanced", "backups"].includes(pageTab) && <OperationsPanel tab={pageTab === "marketing" ? "offers" : pageTab} inventory={inventory} inventoryMovements={inventoryMovements} deliveries={deliveries} ledger={ledger} reports={reports} businessDashboard={businessDashboard} notifications={notifications} settings={settings} promotions={promotions} products={products} purchases={purchaseOrders} backups={backupRecords} search={search} onSearch={setSearch} busy={busy} canManageInventory={canManageInventory} onNewProduct={openNewProduct} onOfferSave={saveOffer} onDeliveryStatus={setDeliveryStatus} onDeliveryAssign={assignDelivery} deliveryStaff={staff.filter((item) => item.role === "DELIVERY")} onDeliveryStaffStatus={setStaffStatus} onOpenDeliveryStaff={() => setTab("staff-all")} onPaymentStatus={setPaymentStatus} onCreateNotification={createNotification} onNotificationStatus={setNotificationStatus} onSettingSave={updateSetting} onCreatePromotion={createPromotion} onPromotionStatus={setPromotionStatus} onSaveMobileHomeSections={saveMobileHomeProductSections} onStockAdjustment={adjustInventory} onCreateBackup={createDatabaseBackup} onDownloadBackup={downloadDatabaseBackup}/>}
      {accountDetail && <AccountDetailDialog detail={accountDetail} onClose={() => setAccountDetail(null)} onReviewDocument={reviewUserDocument} onReviewCertificate={reviewUserCertificate} onDownloadDocument={downloadUserDocument}/>}
      {showProductForm && <ProductEditor form={form} setForm={setForm} categories={categories} brands={brands} editing={editing} imageFiles={imageFiles} busy={busy} onImage={selectImages} onRemoveImageFile={(index) => setImageFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))} onRemoveSavedImage={(index) => { const images = form.images.filter((_, imageIndex) => imageIndex !== index); setForm({ ...form, images, imageUrl: images[0] ?? "" }); }} onAddRecord={addProductNamedRecord} onClose={() => setShowProductForm(false)} onSubmit={saveProduct}/>}
      {!loading && (tab === "support" || tab.startsWith("support-")) && <SupportTicketsPanel view={tab} tickets={supportTickets} busy={busy} onUpdate={updateSupportTicket}/>}
      <footer className="admin-footer-note">All changes are saved to the Agri-One backend and recorded for platform operations.</footer>
    </div></main>{notice && <div className="admin-notice" role="status">✓ {notice}</div>}</div>;
}

function MobileHomePanel({ products, settings, busy, onSave }: { products: AdminProduct[]; settings: AdminSetting[]; busy: boolean; onSave: (value: { enabled: boolean; title: string; subtitle: string; productIds: string[] }) => void }) {
  const setting = settings.find((item) => item.key === "mobile.home.top-selling");
  const value = setting?.value;
  const [enabled, setEnabled] = useState(typeof value?.enabled === "boolean" ? value.enabled : true);
  const [title, setTitle] = useState(typeof value?.title === "string" ? value.title : "Top Selling Products");
  const [subtitle, setSubtitle] = useState(typeof value?.subtitle === "string" ? value.subtitle : "Most ordered products this week");
  const [productIds, setProductIds] = useState<string[]>(Array.isArray(value?.productIds) ? value.productIds.filter((id): id is string => typeof id === "string").slice(0, 9) : []);
  const [localError, setLocalError] = useState("");
  const productById = new Map(products.map((product) => [product.id, product]));
  const candidates = products.filter((product) => product.status === "APPROVED" && product.offers.some((offer) => offer.isActive && offer.stockOnHand - offer.reservedQuantity >= offer.minimumOrderQuantity));
  const toggleProduct = (id: string) => {
    setLocalError("");
    if (productIds.includes(id)) { setProductIds((current) => current.filter((item) => item !== id)); return; }
    if (productIds.length >= 9) { setLocalError("Choose up to nine products for the Top Selling grid."); return; }
    setProductIds((current) => [...current, id]);
  };
  const moveProduct = (index: number, direction: -1 | 1) => setProductIds((current) => {
    const target = index + direction;
    if (target < 0 || target >= current.length) return current;
    const reordered = [...current];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    return reordered;
  });

  return <section className="admin-panel"><PanelTitle title="Website & App · Top Selling" caption="This section is shared by the public website and mobile app. Empty product selection uses the live top nine products ordered in the last seven days."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); setLocalError(""); onSave({ enabled, title: title.trim(), subtitle: subtitle.trim(), productIds }); }}>
    <label style={{ display: "flex", alignItems: "center", gap: 10 }}><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)}/> Show this section on the website and app</label>
    <label>Section title<input required maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)}/></label>
    <label>Subtitle<input required maxLength={160} value={subtitle} onChange={(event) => setSubtitle(event.target.value)}/></label>
    <div><b>Featured products ({productIds.length}/9)</b><p className="admin-table-sub">Select products to pin them in the chosen order. Leave this empty to rank by order quantities over the previous seven days.</p>
      {productIds.length > 0 && <div className="admin-spaced">{productIds.map((id, index) => <div key={id} className="admin-toolbar" style={{ justifyContent: "space-between", margin: "7px 0", padding: "8px 10px", border: "1px solid #e5ece7", borderRadius: 9 }}><span><b>{index + 1}.</b> {productById.get(id)?.name ?? "Unavailable product"}</span><span><button type="button" className="admin-secondary" disabled={index === 0} onClick={() => moveProduct(index, -1)}>Up</button> <button type="button" className="admin-secondary" disabled={index === productIds.length - 1} onClick={() => moveProduct(index, 1)}>Down</button> <button type="button" className="admin-danger" onClick={() => toggleProduct(id)}>Remove</button></span></div>)}</div>}
      <div className="admin-table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>Available offer</th><th>Mobile home</th></tr></thead><tbody>{candidates.map((product) => <tr key={product.id}><td><b>{product.name}</b></td><td>{product.category.name}</td><td>{product.offers.some((offer) => offer.isActive && offer.stockOnHand - offer.reservedQuantity >= offer.minimumOrderQuantity) ? "In stock" : "Unavailable"}</td><td><button type="button" className={productIds.includes(product.id) ? "admin-approve" : "admin-secondary"} onClick={() => toggleProduct(product.id)}>{productIds.includes(product.id) ? "Selected" : "Add"}</button></td></tr>)}</tbody></table>{!candidates.length && <Empty>No approved products with active stock are available to feature.</Empty>}</div>
    </div>
    {localError && <div className="admin-error" role="alert">{localError}</div>}
    <button className="admin-primary" disabled={busy || !title.trim() || !subtitle.trim()}>Save for Website & App</button>
  </form></section>;
}

function HomeProductSectionsPanel({ products, settings, busy, onSave }: { products: AdminProduct[]; settings: AdminSetting[]; busy: boolean; onSave: (value: HomeProductSections) => void }) {
  const setting = settings.find((item) => item.key === "mobile.home.product-sections");
  const [sections, setSections] = useState<HomeProductSections>(() => homeProductSectionsFrom(setting?.value));
  const [error, setError] = useState("");
  return <section className="admin-panel admin-spaced"><PanelTitle title="Shared homepage product rows" caption="These product rows appear on the public website and in the app. Enable a row, set its heading, and select products in display order. An empty selection fills the row from its category automatically."/>
    {HOME_PRODUCT_SECTION_KEYS.map((key) => <HomeProductSectionEditor key={key} sectionKey={key} section={sections[key]} products={products} onChange={(section) => setSections((current) => ({ ...current, [key]: section }))}/>)}
    {error && <div className="admin-error" role="alert">{error}</div>}
    <button className="admin-primary" disabled={busy} onClick={() => { if (HOME_PRODUCT_SECTION_KEYS.some((key) => sections[key].enabled && !sections[key].title.trim())) { setError("Add a heading to every enabled homepage row."); return; } setError(""); onSave(sections); }}>Save homepage product rows</button>
  </section>;
}

function HomeProductSectionEditor({ sectionKey, section, products, onChange }: { sectionKey: HomeProductSectionKey; section: HomeProductSection; products: AdminProduct[]; onChange: (section: HomeProductSection) => void }) {
  const [search, setSearch] = useState("");
  const [limitReached, setLimitReached] = useState(false);
  const meta = HOME_PRODUCT_SECTION_META[sectionKey];
  const candidates = products.filter((product) => product.status === "APPROVED" && meta.category.test(product.category.name) && product.offers.some((offer) => offer.isActive && offer.stockOnHand - offer.reservedQuantity >= offer.minimumOrderQuantity));
  const visible = candidates.filter((product) => `${product.name} ${product.brand?.name ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));
  const productById = new Map(products.map((product) => [product.id, product]));
  const toggle = (id: string) => {
    setLimitReached(false);
    if (section.productIds.includes(id)) { onChange({ ...section, productIds: section.productIds.filter((item) => item !== id) }); return; }
    if (section.productIds.length >= 12) { setLimitReached(true); return; }
    onChange({ ...section, productIds: [...section.productIds, id] });
  };
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= section.productIds.length) return;
    const productIds = [...section.productIds];
    [productIds[index], productIds[target]] = [productIds[target], productIds[index]];
    onChange({ ...section, productIds });
  };
  return <article className="admin-product-management" style={{ padding: 14, marginBottom: 12 }}>
    <div className="admin-panel-title"><div><h2>{meta.label}</h2><p>{section.productIds.length ? `${section.productIds.length} selected · shown in this order.` : `Automatic: approved, in-stock ${meta.label.toLowerCase()} products fill this row.`}</p></div><label style={{ display: "flex", alignItems: "center", gap: 8 }}><input type="checkbox" checked={section.enabled} onChange={(event) => onChange({ ...section, enabled: event.target.checked })}/> Show row</label></div>
    <label>Homepage heading<input maxLength={100} value={section.title} onChange={(event) => onChange({ ...section, title: event.target.value })}/></label>
    {section.productIds.length > 0 && <div className="admin-spaced">{section.productIds.map((id, index) => <div key={id} className="admin-toolbar" style={{ justifyContent: "space-between", margin: "7px 0", padding: "8px 10px", border: "1px solid #e5ece7", borderRadius: 9 }}><span><b>{index + 1}.</b> {productById.get(id)?.name ?? "Unavailable product"}</span><span><button type="button" className="admin-secondary" disabled={index === 0} onClick={() => move(index, -1)}>Up</button> <button type="button" className="admin-secondary" disabled={index === section.productIds.length - 1} onClick={() => move(index, 1)}>Down</button> <button type="button" className="admin-danger" onClick={() => toggle(id)}>Remove</button></span></div>)}</div>}
    <div className="admin-toolbar" style={{ marginTop: 12 }}><label>Search {meta.label.toLowerCase()}<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products"/></label><span>{candidates.length} eligible product(s)</span></div>
    <div className="admin-table-scroll"><table><thead><tr><th>Product</th><th>Brand</th><th>Price</th><th>Row</th></tr></thead><tbody>{visible.map((product) => { const offer = product.offers.find((item) => item.isActive && item.stockOnHand - item.reservedQuantity >= item.minimumOrderQuantity); return <tr key={product.id}><td><b>{product.name}</b></td><td>{product.brand?.name ?? "—"}</td><td>{offer ? formatRupees(Number(offer.price)) : "—"}</td><td><button type="button" className={section.productIds.includes(product.id) ? "admin-approve" : "admin-secondary"} onClick={() => toggle(product.id)}>{section.productIds.includes(product.id) ? "Selected · remove" : section.productIds.length >= 12 ? "Limit reached" : "Add to row"}</button></td></tr>; })}</tbody></table>{!visible.length && <Empty>{search ? "No products match this search." : `No approved, in-stock ${meta.label.toLowerCase()} products yet.`}</Empty>}</div>
    {limitReached && <p className="admin-error" role="alert">Choose no more than 12 products in one row.</p>}
  </article>;
}

function InventoryWorkspace({ view, inventory, movements, products, search, onSearch, busy, canManageInventory, onNewProduct, onOfferSave, onStockAdjustment }: { inventory: InventoryRecord[]; movements: InventoryMovementRecord[]; products: AdminProduct[]; search: string; onSearch: (value: string) => void; busy: boolean; canManageInventory: boolean; onNewProduct: (group?: AppProductGroupKey) => void; onOfferSave: (id: string, payload: Omit<AdminOffer, "id" | "sellerSku" | "source" | "seller" | "reservedQuantity">) => void; onStockAdjustment: (id: string, payload: { quantityDelta: number; reason: string; batchNumber?: string; expiresAt?: string }) => void; view: string }) {
  const [selectedGroup, setSelectedGroup] = useState<AppProductGroupKey | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  useEffect(() => { const updateTime = () => setCurrentTime(Date.now()); updateTime(); const timer = window.setInterval(updateTime, 60_000); return () => window.clearInterval(timer); }, []);
  const query = search.trim().toLowerCase();
  const available = (row: InventoryRecord) => Math.max(0, row.stockOnHand - row.reservedQuantity);
  const lowStock = inventory.filter((row) => row.isActive && available(row) <= Math.max(5, row.minimumOrderQuantity));
  const visibleInventory = inventory.filter((row) => (!selectedGroup || appProductGroup(row.product.category) === selectedGroup) && (!query || `${row.product.name} ${row.product.category.name} ${row.seller.name} ${row.sellerSku}`.toLowerCase().includes(query)));
  const expiryRows = movements.filter((movement) => movement.quantity > 0 && movement.expiresAt && (!selectedGroup || appProductGroup(movement.offer.product.category) === selectedGroup) && (!query || `${movement.offer.product.name} ${movement.offer.seller.name} ${movement.batchNumber ?? ""}`.toLowerCase().includes(query))).sort((a, b) => Date.parse(a.expiresAt!) - Date.parse(b.expiresAt!));
  const historyRows = movements.filter((movement) => (!selectedGroup || appProductGroup(movement.offer.product.category) === selectedGroup) && (!query || `${movement.offer.product.name} ${movement.offer.seller.name} ${movement.offer.sellerSku} ${movement.type} ${movement.reason} ${movement.batchNumber ?? ""}`.toLowerCase().includes(query)));
  const expiredCount = expiryRows.filter((movement) => currentTime > 0 && Date.parse(movement.expiresAt!) < currentTime).length;
  const soonCount = expiryRows.filter((movement) => { const days = currentTime ? (Date.parse(movement.expiresAt!) - currentTime) / 86_400_000 : Infinity; return days >= 0 && days <= 30; }).length;
  const productsByGroup = Object.fromEntries(APP_PRODUCT_GROUPS.map((group) => [group.key, products.filter((product) => appProductGroup(product.category) === group.key).length])) as Record<AppProductGroupKey, number>;
  return <>
    <div className="admin-stat-grid inventory-alert-stats" style={{ display: view === "inventory" ? undefined : "none" }}>
      <article className="admin-stat admin-orange"><span>!</span><div><small>Low stock</small><strong>{lowStock.length}</strong><em>Offer(s) near empty or below minimum order</em></div></article>
      <article className="admin-stat admin-red"><span>⌛</span><div><small>Expired batches</small><strong>{expiredCount}</strong><em>Check recorded expiry dates</em></div></article>
      <article className="admin-stat admin-blue"><span>◷</span><div><small>Expiring in 30 days</small><strong>{soonCount}</strong><em>Recorded batch entries</em></div></article>
      <article className="admin-stat admin-green"><span>↕</span><div><small>Stock movements</small><strong>{movements.length}</strong><em>Latest movement records</em></div></article>
    </div>
    <section className="admin-panel inventory-primary-panel" style={{ display: view === "inventory" ? undefined : "none" }}><PanelTitle title="Stock by product" caption={selectedGroup ? `${APP_PRODUCT_GROUPS.find((group) => group.key === selectedGroup)?.name} · update quantity, supplier offer and expiry information` : "See on-hand, reserved and available stock. Add a product to publish it to the retailer app."} action="Add product" onAction={() => onNewProduct(selectedGroup ?? undefined)}/><div className="admin-toolbar"><label>⌕ <input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search product, supplier or SKU"/></label><span>{visibleInventory.length} stock record(s)</span></div>{selectedGroup && <div className="admin-filter-note">Showing <b>{APP_PRODUCT_GROUPS.find((group) => group.key === selectedGroup)?.name}</b> inventory · {productsByGroup[selectedGroup]} catalogue product(s) <button onClick={() => setSelectedGroup(null)}>Show all categories</button></div>}<div className="admin-table-scroll"><table className="inventory-data-table"><thead><tr><th>Product / SKU</th><th>App category</th><th>Supplier</th><th>Price</th><th>On hand</th><th>Reserved</th><th>Available</th><th>Stock status</th><th>Update</th></tr></thead><tbody>{visibleInventory.map((row) => { const remaining = available(row); const isLow = row.isActive && remaining <= Math.max(5, row.minimumOrderQuantity); return <tr className={isLow ? "is-low-stock" : ""} key={row.id}><td><b>{row.product.name}</b><small className="admin-table-sub">SKU {row.sellerSku}</small></td><td>{APP_PRODUCT_GROUPS.find((group) => group.key === appProductGroup(row.product.category))?.name}<small className="admin-table-sub">{row.product.category.name}</small></td><td>{row.seller.name}</td><td>{formatRupees(Number(row.price))}</td><td>{row.stockOnHand}</td><td>{row.reservedQuantity}</td><td><b>{remaining}</b></td><td><span className={`inventory-stock-badge ${isLow ? "is-low" : "is-ready"}`}>{isLow ? "Low stock" : row.isActive ? "In stock" : "Paused"}</span></td><td><details><summary className="admin-secondary">Edit supplier offer</summary><OfferEditor offer={row} onSave={onOfferSave}/></details><StockAdjustmentEditor busy={busy || !canManageInventory} onSave={(value) => onStockAdjustment(row.id, value)}/></td></tr>; })}</tbody></table>{!visibleInventory.length && <Empty>{selectedGroup ? `No ${APP_PRODUCT_GROUPS.find((group) => group.key === selectedGroup)?.name} stock records. Add a product to this app category.` : "No inventory records match your search."}</Empty>}</div></section>
    <section className="admin-panel admin-spaced inventory-history-panel" style={{ display: view === "inventory-history" ? undefined : "none" }}><PanelTitle title="Stock movement history" caption="Audit trail of receipts, adjustments, order reservations, releases and returns"/><div className="admin-table-scroll"><table><thead><tr><th>Date</th><th>Product / SKU</th><th>Supplier</th><th>Movement</th><th>Quantity change</th><th>Batch / expiry</th><th>Reason</th><th>Recorded by</th></tr></thead><tbody>{historyRows.slice(0, 200).map((movement) => <tr key={movement.id}><td>{new Date(movement.createdAt).toLocaleString()}</td><td><b>{movement.offer.product.name}</b><small className="admin-table-sub">{movement.offer.sellerSku}</small></td><td>{movement.offer.seller.name}</td><td><Status value={movement.type}/></td><td className={movement.quantity < 0 ? "inventory-quantity-down" : "inventory-quantity-up"}>{movement.quantity > 0 ? "+" : ""}{movement.quantity}</td><td>{movement.batchNumber ?? "—"}<small className="admin-table-sub">{movement.expiresAt ? new Date(movement.expiresAt).toLocaleDateString() : "No expiry"}</small></td><td>{movement.reason}</td><td>{movement.actor?.name ?? "System"}</td></tr>)}</tbody></table>{!historyRows.length && <Empty>No stock movement records match this search.</Empty>}</div><small className="inventory-history-footnote">Showing up to 200 of the latest {movements.length} records.</small></section>
  </>;
}

function DeliveryPanel({ view, deliveries, deliveryStaff, settings, busy, onDeliveryStatus, onAssign, onStaffStatus, onOpenStaff, onSettingSave }: { view: Tab; deliveries: DeliveryRecord[]; deliveryStaff: Account[]; settings: AdminSetting[]; busy: boolean; onDeliveryStatus: (id: string, status: string, trackingNumber?: string) => void; onAssign: (id: string, userId: string | null) => void; onStaffStatus: (id: string, status: "ACTIVE" | "DISABLED") => void; onOpenStaff: () => void; onSettingSave: (key: string, value: Record<string, unknown>) => void }) {
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [assignmentDrafts, setAssignmentDrafts] = useState<Record<string, string>>({});
  const titles: Record<string, string> = { delivery: "Delivery Queue", "delivery-out-delivery": "Out for Delivery", "delivery-delivered": "Delivered Orders", "delivery-failed": "Failed Deliveries", "delivery-returned": "Returned Deliveries", "delivery-assign": "Assign Delivery Staff", "delivery-staff": "Delivery Staff", "delivery-charges": "Delivery Charges" };
  if (view === "delivery-assign") return <section className="admin-panel"><PanelTitle title="Assign Delivery" caption="Assign each shipment to an active delivery team member."/><div className="admin-table-scroll"><table><thead><tr><th>Order</th><th>Recipient</th><th>Destination</th><th>Assigned staff</th><th>Save</th></tr></thead><tbody>{deliveries.filter((item) => !["DELIVERED", "RETURNED"].includes(item.status)).map((item) => { const selected = assignmentDrafts[item.id] ?? item.assignedUser?.id ?? ""; return <tr key={item.id}><td><b>{item.fulfillmentOrder.customerOrder.orderNumber}</b><small className="admin-table-sub">{item.status.replaceAll("_", " ")}</small></td><td>{item.fulfillmentOrder.customerOrder.deliveryName}</td><td>{item.fulfillmentOrder.customerOrder.deliveryDistrict} · {item.fulfillmentOrder.customerOrder.deliveryPinCode}</td><td><select value={selected} onChange={(event) => setAssignmentDrafts((current) => ({ ...current, [item.id]: event.target.value }))}><option value="">Unassigned</option>{deliveryStaff.filter((user) => user.status === "ACTIVE").map((user) => <option key={user.id} value={user.id}>{user.name} · {user.username ?? user.role}</option>)}</select></td><td><button className="admin-primary" disabled={busy || selected === (item.assignedUser?.id ?? "")} onClick={() => onAssign(item.id, selected || null)}>Save assignment</button></td></tr>; })}</tbody></table>{!deliveries.some((item) => !["DELIVERED", "RETURNED"].includes(item.status)) && <Empty>No open shipments are available for assignment.</Empty>}{!deliveryStaff.some((user) => user.status === "ACTIVE") && <p className="settings-field-note">No active delivery staff found. Add or activate a delivery account in Staff & Access.</p>}</div></section>;
  if (view === "delivery-staff") return <section className="admin-panel"><PanelTitle title="Delivery Staff" caption="Review active delivery accounts and their current assigned shipments." action="Open Staff & Access" onAction={onOpenStaff}/><div className="admin-table-scroll"><table><thead><tr><th>Staff member</th><th>Login ID</th><th>Assigned deliveries</th><th>Account</th><th>Action</th></tr></thead><tbody>{deliveryStaff.map((user) => <tr key={user.id}><td><b>{user.name}</b></td><td>{user.username ?? "—"}</td><td>{deliveries.filter((item) => item.assignedUser?.id === user.id && !["DELIVERED", "RETURNED"].includes(item.status)).length}</td><td><Status value={user.status}/></td><td><button className={user.status === "ACTIVE" ? "admin-danger" : "admin-approve"} disabled={busy || user.isSuperAdmin} onClick={() => onStaffStatus(user.id, user.status === "ACTIVE" ? "DISABLED" : "ACTIVE")}>{user.status === "ACTIVE" ? "Disable" : "Enable"}</button></td></tr>)}</tbody></table>{deliveryStaff.length === 0 && <Empty>No delivery staff accounts have been created. Add a staff member with the Delivery role.</Empty>}</div></section>;
  if (view === "delivery-charges") return <DeliveryChargesPanel settings={settings} busy={busy} onSave={onSettingSave}/>;
  const visible = view === "delivery" ? deliveries.filter((item) => !["DELIVERED", "RETURNED"].includes(item.status)) : view === "delivery-out-delivery" ? deliveries.filter((item) => item.status === "OUT_FOR_DELIVERY") : view === "delivery-delivered" ? deliveries.filter((item) => item.status === "DELIVERED") : view === "delivery-failed" ? deliveries.filter((item) => item.status === "DELIVERY_FAILED") : view === "delivery-returned" ? deliveries.filter((item) => item.status === "RETURNING" || item.status === "RETURNED") : deliveries;
  const next: Record<string, string[]> = { READY_FOR_PICKUP: ["OUT_FOR_DELIVERY"], PICKED_UP: ["OUT_FOR_DELIVERY", "DELIVERY_FAILED", "RETURNING"], IN_TRANSIT: ["OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY_FAILED", "RETURNING"], OUT_FOR_DELIVERY: ["DELIVERED", "DELIVERY_FAILED", "RETURNING"], DELIVERY_FAILED: ["OUT_FOR_DELIVERY", "RETURNING"], RETURNING: ["RETURNED"], DELIVERED: [], RETURNED: [] };
  const labels: Record<string, string> = { READY_FOR_PICKUP: "Ready for pickup", PICKED_UP: "Picked up", IN_TRANSIT: "In transit", OUT_FOR_DELIVERY: "Out for delivery", DELIVERED: "Delivered", DELIVERY_FAILED: "Delivery failed", RETURNING: "Returning", RETURNED: "Returned" };
  return <section className="admin-panel">{!hideDuplicateAdminPanelTitleTabs.has(view) && <PanelTitle title={titles[view] ?? "Delivery Queue"}/> }<div className="admin-table-scroll"><table><thead><tr><th>Order / Items</th><th>Recipient</th><th>Delivery address</th><th>Order total / COD</th><th>Tracking number</th><th>Status</th><th>Next step</th></tr></thead><tbody>{visible.map((item) => { const statuses = [item.status, ...(next[item.status] ?? [])]; return <tr key={item.id}><td><b>{item.fulfillmentOrder.customerOrder.orderNumber}</b><small className="admin-table-sub">{item.fulfillmentOrder.lines.map((line) => `${line.productNameSnapshot} x ${line.quantity} · ${formatRupees(Number(line.lineTotal))}`).join(", ")}</small></td><td><b>{item.fulfillmentOrder.customerOrder.deliveryName}</b><small className="admin-table-sub">{item.fulfillmentOrder.customerOrder.deliveryPhone}</small></td><td><div className="admin-order-address-cell">{item.fulfillmentOrder.customerOrder.deliveryAddress && <span>{item.fulfillmentOrder.customerOrder.deliveryAddress}</span>}<span>{[item.fulfillmentOrder.customerOrder.deliveryArea, item.fulfillmentOrder.customerOrder.deliveryDistrict, item.fulfillmentOrder.customerOrder.deliveryState, item.fulfillmentOrder.customerOrder.deliveryPinCode].filter(Boolean).join(", ")}</span></div></td><td><b>{formatRupees(Number(item.fulfillmentOrder.customerOrder.total))}</b><small className="admin-table-sub">{item.fulfillmentOrder.customerOrder.paymentMethod ?? "Cash on Delivery"}</small></td><td><input aria-label={`Tracking number for ${item.fulfillmentOrder.customerOrder.orderNumber}`} value={trackingDrafts[item.id] ?? item.trackingNumber ?? ""} onChange={(event) => setTrackingDrafts((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Optional"/></td><td><Status value={item.status}/></td><td><select className="admin-status-select" value={item.status} disabled={busy || statuses.length === 1} onChange={(event) => onDeliveryStatus(item.id, event.target.value, trackingDrafts[item.id] ?? item.trackingNumber ?? "")}>{statuses.map((status) => <option key={status} value={status}>{labels[status] ?? status}</option>)}</select></td></tr>; })}</tbody></table></div>{visible.length === 0 && <Empty>No shipments are waiting for an update.</Empty>}</section>;
}

function DeliveryChargesPanel({ settings, busy, onSave }: { settings: AdminSetting[]; busy: boolean; onSave: (key: string, value: Record<string, unknown>) => void }) {
  const setting = settings.find((item) => item.key === "delivery.pricing");
  const value = setting?.value ?? {};
  const [enabled, setEnabled] = useState(value.enabled === true);
  const [flatFee, setFlatFee] = useState(typeof value.flatFee === "number" || typeof value.flatFee === "string" ? String(value.flatFee) : "0");
  const [freeAbove, setFreeAbove] = useState(typeof value.freeAbove === "number" || typeof value.freeAbove === "string" ? String(value.freeAbove) : "");
  return <section className="admin-panel"><PanelTitle title="Delivery Charges" caption="Configure the platform delivery charge policy and save it to backend settings."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); onSave("delivery.pricing", { enabled, flatFee: Number(flatFee), freeAbove: freeAbove ? Number(freeAbove) : null }); }}><label className="admin-checkbox-label"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)}/> Enable delivery charge policy</label><div className="admin-form-row"><label>Flat delivery charge (₹)<input type="number" min="0" step="0.01" required value={flatFee} onChange={(event) => setFlatFee(event.target.value)}/></label><label>Free delivery above subtotal (₹)<input type="number" min="0" step="0.01" value={freeAbove} onChange={(event) => setFreeAbove(event.target.value)}/></label></div><p className="settings-field-note">Saved as the delivery.pricing backend setting. Leave the threshold blank to keep the charge flat for every order.</p><button className="admin-primary" disabled={busy || !Number.isFinite(Number(flatFee)) || (Boolean(freeAbove) && !Number.isFinite(Number(freeAbove)))}>{busy ? "Saving…" : "Save delivery charges"}</button></form></section>;
}
function OperationsPanel({ tab, inventory, inventoryMovements, deliveries, deliveryStaff, ledger, reports, businessDashboard, notifications, settings, promotions, products, purchases, backups, search, onSearch, busy, canManageInventory, onNewProduct, onOfferSave, onDeliveryStatus, onDeliveryAssign, onDeliveryStaffStatus, onOpenDeliveryStaff, onPaymentStatus, onCreateNotification, onNotificationStatus, onSettingSave, onCreatePromotion, onPromotionStatus, onSaveMobileHomeSections, onStockAdjustment, onCreateBackup, onDownloadBackup }: { tab: Tab; inventory: InventoryRecord[]; inventoryMovements: InventoryMovementRecord[]; deliveries: DeliveryRecord[]; deliveryStaff: Account[]; ledger: LedgerRecord; reports: AdminReports; businessDashboard: BusinessDashboard | null; notifications: AdminNotification[]; settings: AdminSetting[]; promotions: AdminPromotion[]; products: AdminProduct[]; purchases: PurchaseOrder[]; backups: BackupRecord[]; search: string; onSearch: (value: string) => void; busy: boolean; canManageInventory: boolean; onNewProduct: (group?: AppProductGroupKey) => void; onOfferSave: (id: string, payload: Omit<AdminOffer, "id" | "sellerSku" | "source" | "seller" | "reservedQuantity">) => void; onDeliveryStatus: (id: string, status: string, trackingNumber?: string) => void; onDeliveryAssign: (id: string, assignedUserId: string | null) => void; onDeliveryStaffStatus: (id: string, status: "ACTIVE" | "DISABLED") => void; onOpenDeliveryStaff: () => void; onPaymentStatus: (id: string, status: string) => void; onCreateNotification: (title: string, body: string, audience: string) => void; onNotificationStatus: (id: string, active: boolean) => void; onSettingSave: (key: string, value: Record<string, unknown>) => void; onCreatePromotion: (title: string, body: string, startsAt: string, endsAt: string, type: string, discountPercent: number, minimumOrderQuantity: number, coinsPer100: number) => void; onPromotionStatus: (id: string, active: boolean) => void; onSaveMobileHomeSections: (value: HomeProductSections) => void; onStockAdjustment: (id: string, payload: { quantityDelta: number; reason: string; batchNumber?: string; expiresAt?: string }) => void; onCreateBackup: () => void; onDownloadBackup: (id: string) => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState("ALL");
  const [promotionTitle, setPromotionTitle] = useState("");
  const [promotionBody, setPromotionBody] = useState("");
  const [promotionStart, setPromotionStart] = useState("");
  const [promotionEnd, setPromotionEnd] = useState("");
  const [promotionType, setPromotionType] = useState("FESTIVAL");
  const [discountPercent, setDiscountPercent] = useState("10");
  const [minimumOrderQuantity, setMinimumOrderQuantity] = useState("10");
  const [coinsPer100, setCoinsPer100] = useState("1");
  const generalSettingsVersion = settings.filter((item) => item.key === "contact.bulk-order" || item.key === "invoice.seller").map((item) => item.updatedAt).join(":");
  const notificationAudience = tab === "notification-retailers" || tab === "notification-orders" || tab === "notification-payments" ? "RETAILERS" : tab === "notification-stock" ? "OPERATIONS" : audience;
  const notificationHistory = tab === "notification-retailers" ? notifications.filter((item) => item.audience === "RETAILERS") : tab === "notification-orders" ? notifications.filter((item) => /order/i.test(`${item.title} ${item.body}`)) : tab === "notification-payments" ? notifications.filter((item) => /payment|refund|receipt/i.test(`${item.title} ${item.body}`)) : tab === "notification-stock" ? notifications.filter((item) => /stock|inventory|supply/i.test(`${item.title} ${item.body}`)) : notifications;
  if (tab === "reports") return <ReportsPanel view="report-sales" reports={reports} businessDashboard={businessDashboard} purchases={purchases}/>;
  if (tab === "settings") return <GeneralSettingsPanel key={generalSettingsVersion} settings={settings} busy={busy} onSave={onSettingSave}/>;
  if (tab === "settings-advanced") return <AdvancedSettingsPanel settings={settings} busy={busy} onSave={onSettingSave}/>;
  if (tab === "backups") return <DatabaseBackupsPanel backups={backups} busy={busy} onCreateBackup={onCreateBackup} onDownloadBackup={onDownloadBackup}/>;
  if (tab === "inventory" || tab === "inventory-history") return <InventoryWorkspace view={tab} inventory={inventory} movements={inventoryMovements} products={products} search={search} onSearch={onSearch} busy={busy} canManageInventory={canManageInventory} onNewProduct={onNewProduct} onOfferSave={onOfferSave} onStockAdjustment={onStockAdjustment}/>;
  if (tab === "ledger") return <><section className="admin-panel"><PanelTitle title="Payments" caption="Record collections from Finance & Accounts. Payment states cannot be reversed from this history."/><div className="admin-table-scroll"><table><thead><tr><th>Order</th><th>Retailer</th><th>Provider</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead><tbody>{ledger.payments.map((item) => { const statuses = item.status === "PENDING" ? ["PENDING", "AUTHORIZED", "FAILED"] : item.status === "AUTHORIZED" ? ["AUTHORIZED", "FAILED"] : [item.status]; return <tr key={item.id}><td>{item.customerOrder.orderNumber}</td><td>{item.customerOrder.retailer.name}</td><td>{item.provider ?? "Not set"}</td><td>{formatRupees(Number(item.amount))}</td><td><select className="admin-status-select" value={item.status} disabled={busy || statuses.length === 1} onChange={(event) => onPaymentStatus(item.id, event.target.value)}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></td><td>{new Date(item.createdAt).toLocaleDateString()}</td></tr>; })}</tbody></table></div>{ledger.payments.length === 0 && <Empty>No payment records are available.</Empty>}</section><section className="admin-panel admin-spaced"><PanelTitle title="Wallet ledger" caption="Organization credits and debits recorded in the shared database."/><div className="admin-table-scroll"><table><thead><tr><th>Organization</th><th>Type</th><th>Amount</th><th>Description</th><th>Date</th></tr></thead><tbody>{ledger.walletTransactions.map((item) => <tr key={item.id}><td>{item.wallet.organization.name}</td><td>{item.type}</td><td>{formatRupees(Number(item.amount))}</td><td>{item.description}</td><td>{new Date(item.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div>{ledger.walletTransactions.length === 0 && <Empty>No wallet transactions are available.</Empty>}</section></>;
  if (tab === "delivery" || tab.startsWith("delivery-")) return <DeliveryPanel view={tab} deliveries={deliveries} deliveryStaff={deliveryStaff} settings={settings} busy={busy} onDeliveryStatus={onDeliveryStatus} onAssign={onDeliveryAssign} onStaffStatus={onDeliveryStaffStatus} onOpenStaff={onOpenDeliveryStaff} onSettingSave={onSettingSave}/>;
  if (tab === "promotion-all" || tab === "promotion-discounts") return <PromotionManagementPanel view={tab} promotions={promotions} busy={busy} onStatus={onPromotionStatus}/>;
  if (tab === "promotion-featured") return <section className="admin-panel">{!hideDuplicateAdminPanelTitleTabs.has(tab) && <PanelTitle title="Featured Products" caption="Choose product sections and items featured on the website and app."/>}<HomeProductSectionsPanel key={settings.find((item) => item.key === "mobile.home.product-sections")?.updatedAt ?? "sections-defaults"} products={products} settings={settings} busy={busy} onSave={onSaveMobileHomeSections}/></section>;
  if (tab === "promotion-coupons") return <CouponCodesPanel view={tab} settings={settings} busy={busy} onSave={onSettingSave}/>;
  if (tab === "offers" || tab === "promotion-create") return <><section className="admin-panel"><PanelTitle title="Create promotion" caption="Festival discounts, quantity based bulk deals, or reward points. Campaign rules apply automatically at checkout."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); onCreatePromotion(promotionTitle.trim(), promotionBody.trim(), promotionStart, promotionEnd, promotionType, Number(discountPercent), Number(minimumOrderQuantity), Number(coinsPer100)); setPromotionTitle(""); setPromotionBody(""); }}><label>Promotion title<input required maxLength={160} value={promotionTitle} onChange={(event) => setPromotionTitle(event.target.value)}/></label><label>Offer details<textarea required maxLength={1000} value={promotionBody} onChange={(event) => setPromotionBody(event.target.value)} placeholder="Describe the offer and terms"/></label><label>Scheme type<select value={promotionType} onChange={(event) => setPromotionType(event.target.value)}><option value="FESTIVAL">Festival discount</option><option value="BULK">Bulk discount</option><option value="REWARDS">Reward points</option></select></label>{promotionType !== "REWARDS" && <label>Discount (%)<input required type="number" min="0.01" max="100" step="0.01" value={discountPercent} onChange={(event) => setDiscountPercent(event.target.value)}/></label>}{promotionType === "BULK" && <label>Minimum total quantity<input required type="number" min="1" step="1" value={minimumOrderQuantity} onChange={(event) => setMinimumOrderQuantity(event.target.value)}/></label>}{promotionType === "REWARDS" && <label>Points per ₹100 order value<input required type="number" min="1" step="1" value={coinsPer100} onChange={(event) => setCoinsPer100(event.target.value)}/></label>}<div className="admin-form-row"><label>Starts at<input type="datetime-local" required value={promotionStart} onChange={(event) => setPromotionStart(event.target.value)}/></label><label>Ends at<input type="datetime-local" required value={promotionEnd} onChange={(event) => setPromotionEnd(event.target.value)}/></label></div><button className="admin-primary" disabled={busy}>Publish promotion</button></form></section><section className="admin-panel admin-spaced"><PanelTitle title="Promotion campaigns" caption="Live campaigns available in the retailer app."/>{promotions.map((promotion) => <div className="admin-list-row" key={promotion.id}><div><b>{promotion.title} · {promotion.type}</b><small>{promotion.type === "REWARDS" ? `${promotion.coinsPer100} points per ₹100` : `${promotion.discountPercent ?? 0}% off${promotion.type === "BULK" ? ` · min ${promotion.minimumOrderQuantity} items` : ""}`} · {promotion.body} · {new Date(promotion.startsAt).toLocaleString()} – {new Date(promotion.endsAt).toLocaleString()}</small></div><button className={promotion.isActive ? "admin-danger" : "admin-approve"} disabled={busy} onClick={() => onPromotionStatus(promotion.id, !promotion.isActive)}>{promotion.isActive ? "Deactivate" : "Activate"}</button></div>)}{promotions.length === 0 && <Empty>No promotion campaigns have been created.</Empty>}</section><section className="admin-panel admin-spaced"><PanelTitle title="Product offer pricing" caption="Edit product selling price, MRP, and stock from the shared product records."/><div className="admin-product-list">{products.flatMap((product) => product.offers.map((offer) => <div className="admin-product-management" key={offer.id}><div className="admin-product-row"><ProductThumb image={product.imageUrl} name={product.name}/><div className="admin-product-name"><b>{product.name}</b><small>{offer.seller.name} · {offer.source} · {offer.isActive ? "Active" : "Inactive"}</small></div><div>{formatRupees(Number(offer.price))}<small>MRP {formatRupees(Number(offer.mrp ?? offer.price))}</small></div></div>{canManageInventory && <OfferEditor offer={offer} onSave={onOfferSave}/>}</div>))}</div></section></>;
  if (tab.startsWith("report-")) return <ReportsPanel view={tab} reports={reports} businessDashboard={businessDashboard} purchases={purchases}/>;
  if (tab === "notifications" || tab.startsWith("notification-")) return <><section className="admin-panel">{!hideDuplicateAdminPanelTitleTabs.has(tab) && <PanelTitle title={tab === "notification-send" ? "Send Notification" : tab === "notification-retailers" ? "Retailer Notifications" : tab === "notification-orders" ? "Order Notifications" : tab === "notification-payments" ? "Payment Notifications" : tab === "notification-stock" ? "Stock Alerts" : "All Notifications"} caption="Create a platform notice for the selected audience."/>}<form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); onCreateNotification(title.trim(), body.trim(), notificationAudience); setTitle(""); setBody(""); }}><label>Title<input required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={tab === "notification-orders" ? "Order update" : tab === "notification-payments" ? "Payment update" : tab === "notification-stock" ? "Stock alert" : "Notification title"}/></label><label>Message<textarea required maxLength={2000} value={body} onChange={(event) => setBody(event.target.value)}/></label><label>Audience<select value={notificationAudience} disabled={tab.startsWith("notification-") && tab !== "notification-all" && tab !== "notification-send"} onChange={(event) => setAudience(event.target.value)}><option value="ALL">Everyone</option><option value="RETAILERS">Retailers</option><option value="SUPPLIERS">Suppliers</option><option value="OPERATIONS">Operations</option></select></label><button className="admin-primary" disabled={busy}>Publish notification</button></form></section>{tab === "notification-stock" && <section className="admin-stat-grid inventory-alert-stats"><article className="admin-stat admin-orange"><span>!</span><div><small>Low stock offers</small><strong>{businessDashboard?.lowStock ?? 0}</strong><em>Current stock alerts</em></div></article></section>}<section className="admin-panel admin-spaced">{!hideDuplicateAdminPanelTitleTabs.has(tab) && <PanelTitle title={tab === "notification-all" || tab === "notifications" ? "Notification history" : `${tab === "notification-retailers" ? "Retailer" : tab === "notification-orders" ? "Order" : tab === "notification-payments" ? "Payment" : tab === "notification-stock" ? "Stock alert" : "Sent"} notifications`} caption="Activate or deactivate published notices."/>}{notificationHistory.map((item) => <div className="admin-list-row" key={item.id}><div><b>{item.title}</b><small>{item.audience} · {item._count.recipients} recipients · {new Date(item.createdAt).toLocaleDateString()}</small></div><button className={item.isActive ? "admin-danger" : "admin-approve"} disabled={busy} onClick={() => onNotificationStatus(item.id, !item.isActive)}>{item.isActive ? "Deactivate" : "Activate"}</button></div>)}{notificationHistory.length === 0 && <Empty>No matching notifications have been published.</Empty>}</section></>;
  return <Empty>Select a settings section from the Settings menu.</Empty>;
}

function PromotionManagementPanel({ view, promotions, busy, onStatus }: { view: Tab; promotions: AdminPromotion[]; busy: boolean; onStatus: (id: string, active: boolean) => void }) {
  const visible = view === "promotion-discounts" ? promotions.filter((item) => item.type !== "REWARDS") : promotions;
  const title = view === "promotion-discounts" ? "Discount Management" : "All Promotions";
  return <section className="admin-panel">{!hideDuplicateAdminPanelTitleTabs.has(view) && <PanelTitle title={title} caption="Manage promotion campaigns saved in the Agri-One backend."/>}<div className="admin-table-scroll"><table><thead><tr><th>Campaign</th><th>Offer</th><th>Schedule</th><th>Status</th><th>Action</th></tr></thead><tbody>{visible.map((item) => <tr key={item.id}><td><b>{item.title}</b><small className="admin-table-sub">{item.type}</small></td><td>{item.type === "REWARDS" ? `${item.coinsPer100} points per ₹100` : `${item.discountPercent ?? 0}% off${item.type === "BULK" ? ` · min ${item.minimumOrderQuantity} items` : ""}`}<small className="admin-table-sub">{item.body}</small></td><td>{new Date(item.startsAt).toLocaleString()}<small className="admin-table-sub">to {new Date(item.endsAt).toLocaleString()}</small></td><td><Status value={item.isActive ? "ACTIVE" : "INACTIVE"}/></td><td><button className={item.isActive ? "admin-danger" : "admin-approve"} disabled={busy} onClick={() => onStatus(item.id, !item.isActive)}>{item.isActive ? "Deactivate" : "Activate"}</button></td></tr>)}</tbody></table>{!visible.length && <Empty>No promotions match this section.</Empty>}</div></section>;
}

type ManagedCoupon = { id: string; code: string; discountPercent: number; minimumOrderValue: number; expiresAt: string | null; isActive: boolean };
function CouponCodesPanel({ view, settings, busy, onSave }: { view: Tab; settings: AdminSetting[]; busy: boolean; onSave: (key: string, value: Record<string, unknown>) => void }) {
  const stored = settings.find((item) => item.key === "promotions.coupons")?.value.coupons;
  const coupons = Array.isArray(stored) ? stored.filter((item): item is ManagedCoupon => Boolean(item) && typeof item === "object" && typeof (item as ManagedCoupon).id === "string" && typeof (item as ManagedCoupon).code === "string") : [];
  const [code, setCode] = useState("");
  const [discountPercent, setDiscountPercent] = useState("10");
  const [minimumOrderValue, setMinimumOrderValue] = useState("0");
  const [expiresAt, setExpiresAt] = useState("");
  const save = (next: ManagedCoupon[]) => onSave("promotions.coupons", { coupons: next });
  const createCoupon = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode || coupons.some((item) => item.code === normalizedCode)) return;
    const coupon: ManagedCoupon = { id: globalThis.crypto.randomUUID(), code: normalizedCode, discountPercent: Number(discountPercent), minimumOrderValue: Number(minimumOrderValue), expiresAt: expiresAt || null, isActive: true };
    save([coupon, ...coupons]); setCode(""); setDiscountPercent("10"); setMinimumOrderValue("0"); setExpiresAt("");
  };
  return <><section className="admin-panel">{!hideDuplicateAdminPanelTitleTabs.has(view) && <PanelTitle title="Coupon Codes" caption="Create and manage coupon records saved in shared backend settings."/>}<form className="admin-form-fields" onSubmit={createCoupon}><div className="admin-form-row"><label>Coupon code<input required minLength={3} maxLength={32} pattern="[A-Za-z0-9_-]+" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="e.g. HARVEST10"/></label><label>Discount (%)<input required type="number" min="0.01" max="100" step="0.01" value={discountPercent} onChange={(event) => setDiscountPercent(event.target.value)}/></label></div><div className="admin-form-row"><label>Minimum order value (₹)<input required type="number" min="0" step="0.01" value={minimumOrderValue} onChange={(event) => setMinimumOrderValue(event.target.value)}/></label><label>Expiry date (optional)<input type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)}/></label></div><button className="admin-primary" disabled={busy || coupons.some((item) => item.code === code.trim().toUpperCase())}>Save coupon code</button></form></section><section className="admin-panel admin-spaced"><PanelTitle title="Saved coupon codes" caption={`${coupons.length} code(s) configured`}/><div className="admin-table-scroll"><table><thead><tr><th>Code</th><th>Discount</th><th>Minimum order</th><th>Expires</th><th>Status</th><th>Actions</th></tr></thead><tbody>{coupons.map((coupon) => <tr key={coupon.id}><td><b>{coupon.code}</b></td><td>{coupon.discountPercent}%</td><td>{formatRupees(coupon.minimumOrderValue)}</td><td>{coupon.expiresAt ? new Date(`${coupon.expiresAt}T00:00:00`).toLocaleDateString() : "No expiry"}</td><td><Status value={coupon.isActive ? "ACTIVE" : "DISABLED"}/></td><td><div className="admin-actions"><button className={coupon.isActive ? "admin-danger" : "admin-approve"} disabled={busy} onClick={() => save(coupons.map((item) => item.id === coupon.id ? { ...item, isActive: !item.isActive } : item))}>{coupon.isActive ? "Deactivate" : "Activate"}</button><button className="admin-danger" disabled={busy} onClick={() => save(coupons.filter((item) => item.id !== coupon.id))}>Delete</button></div></td></tr>)}</tbody></table>{!coupons.length && <Empty>No coupon codes have been saved.</Empty>}</div></section></>;
}

type CommunityCountForm = { farmers: string; retailers: string; suppliers: string };
function communityCountForm(setting?: AdminSetting): CommunityCountForm {
  const value = setting?.value ?? {};
  const read = (key: keyof CommunityCountForm) => typeof value[key] === "number" && Number.isSafeInteger(value[key]) && Number(value[key]) >= 0 ? String(value[key]) : "0";
  return { farmers: read("farmers"), retailers: read("retailers"), suppliers: read("suppliers") };
}

function CommunityStatsPanel({ setting, busy, onSave }: { setting?: AdminSetting; busy: boolean; onSave: (value: Record<string, unknown>) => void }) {
  const [counts, setCounts] = useState(() => communityCountForm(setting));
  const update = (key: keyof CommunityCountForm, value: string) => setCounts((current) => ({ ...current, [key]: value.replace(/\D/g, "").slice(0, 9) }));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave({ farmers: Number(counts.farmers), retailers: Number(counts.retailers), suppliers: Number(counts.suppliers) });
  };
  return <>
    <div className="settings-intro-banner"><span aria-hidden="true">♧</span><div><b>Homepage community counts</b><p>Set the number of farmers, retailers and suppliers working with Agri-One. These counts appear on the website and About page.</p></div><strong>{setting ? "Saved" : "Not set"}</strong></div>
    <section className="admin-panel settings-card community-counts-admin"><PanelTitle title="People growing with us" caption="Use whole numbers. The website updates after you save."/><form className="admin-form-fields" onSubmit={submit}><div className="admin-form-row"><label>Farmers<input type="number" min="0" max="999999999" required value={counts.farmers} onChange={(event) => update("farmers", event.target.value)} placeholder="0"/></label><label>Retailers<input type="number" min="0" max="999999999" required value={counts.retailers} onChange={(event) => update("retailers", event.target.value)} placeholder="0"/></label><label>Suppliers<input type="number" min="0" max="999999999" required value={counts.suppliers} onChange={(event) => update("suppliers", event.target.value)} placeholder="0"/></label></div><p className="settings-field-note">These are the public totals you enter; they are not calculated from account records.</p><button className="admin-primary" disabled={busy}>{busy ? "Saving counts…" : "Save community counts"}</button></form></section>
  </>;
}

type InvoiceIssuerForm = { businessName: string; gstin: string; address: string; contactNumber: string; state: string };
function invoiceIssuerFrom(setting?: AdminSetting): InvoiceIssuerForm {
  const value = setting?.value ?? {};
  const read = (key: keyof InvoiceIssuerForm) => typeof value[key] === "string" ? value[key] as string : "";
  return { businessName: read("businessName"), gstin: read("gstin"), address: read("address"), contactNumber: read("contactNumber"), state: read("state") };
}

function GeneralSettingsPanel({ settings, busy, onSave }: { settings: AdminSetting[]; busy: boolean; onSave: (key: string, value: Record<string, unknown>) => void }) {
  const contactSetting = settings.find((item) => item.key === "contact.bulk-order");
  const issuerSetting = settings.find((item) => item.key === "invoice.seller");
  const [phone, setPhone] = useState(() => typeof contactSetting?.value.phone === "string" ? contactSetting.value.phone : "+919933329102");
  const [phoneError, setPhoneError] = useState("");
  const [issuer, setIssuer] = useState<InvoiceIssuerForm>(() => invoiceIssuerFrom(issuerSetting));
  return <>
    <div className="settings-intro-banner"><span aria-hidden="true">{"\u2699"}</span><div><b>Store-wide settings</b><p>Manage contact details shown to retailers and the registered business details used on invoices. Changes save to the shared backend.</p></div><strong>{settings.length} saved setting{settings.length === 1 ? "" : "s"}</strong></div>
    <div className="admin-overview-grid settings-general-grid">
      <section className="admin-panel settings-card"><PanelTitle title="Retailer bulk-order contact" caption="This number appears on retailer products for distributor and bulk-order calls."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); const cleanPhone = phone.trim(); if (!/^\+?[\d\s()-]{7,20}$/.test(cleanPhone)) { setPhoneError("Enter a valid contact number."); return; } setPhoneError(""); onSave("contact.bulk-order", { phone: cleanPhone }); }}><label>Contact phone<input type="tel" required maxLength={20} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+91 98765 43210"/></label><p className="settings-field-note">Use a number that can receive retailer calls, including country code when needed.</p>{phoneError && <div className="admin-error" role="alert">{phoneError}</div>}<button className="admin-primary" disabled={busy}>Save contact number</button></form></section>
      <section className="admin-panel settings-card"><PanelTitle title="Invoice issuer profile" caption="Business identity printed on platform invoices. Keep these details aligned with your registered business."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); onSave("invoice.seller", Object.fromEntries(Object.entries(issuer).map(([key, value]) => [key, value.trim()]))); }}><label>Registered business name<input required maxLength={180} value={issuer.businessName} onChange={(event) => setIssuer((current) => ({ ...current, businessName: event.target.value }))} placeholder="Business name"/></label><div className="admin-form-row"><label>GSTIN <small>(optional)</small><input maxLength={15} minLength={15} pattern="[A-Za-z0-9]{15}" value={issuer.gstin} onChange={(event) => setIssuer((current) => ({ ...current, gstin: event.target.value.toUpperCase() }))} placeholder="15-character GSTIN"/></label><label>State<input maxLength={100} value={issuer.state} onChange={(event) => setIssuer((current) => ({ ...current, state: event.target.value }))} placeholder="State name"/></label></div><label>Registered address<textarea rows={3} maxLength={500} value={issuer.address} onChange={(event) => setIssuer((current) => ({ ...current, address: event.target.value }))} placeholder="Business address"/></label><label>Invoice contact number<input type="tel" maxLength={20} value={issuer.contactNumber} onChange={(event) => setIssuer((current) => ({ ...current, contactNumber: event.target.value }))} placeholder="+91 98765 43210"/></label><p className="settings-field-note">If no business name is saved, generated documents remain labeled “Invoice”.</p><button className="admin-primary" disabled={busy || !issuer.businessName.trim()}>Save invoice profile</button></form></section>
    </div>
  </>;
}

function AdvancedSettingsPanel({ settings, busy, onSave }: { settings: AdminSetting[]; busy: boolean; onSave: (key: string, value: Record<string, unknown>) => void }) {
  const [key, setKey] = useState("");
  const [json, setJson] = useState("{}");
  const [error, setError] = useState("");
  return <>
    <div className="settings-intro-banner settings-advanced-banner"><span aria-hidden="true">{"\u25A4"}</span><div><b>Advanced configuration</b><p>Manage backend setting keys directly. Use the standard Settings forms for retailer contact and invoice issuer details.</p></div><strong>{settings.length} keys</strong></div>
    <div className="admin-overview-grid settings-advanced-grid">
      <section className="admin-panel settings-card"><PanelTitle title="Saved configuration keys" caption="Select a key to load its current backend value into the editor."/><div className="settings-key-list">{settings.map((setting) => <button type="button" className={key === setting.key ? "is-selected" : ""} key={setting.key} onClick={() => { setKey(setting.key); setJson(JSON.stringify(setting.value, null, 2)); setError(""); }}><span><b>{setting.key}</b><small>Updated {new Date(setting.updatedAt).toLocaleString()}</small></span><span aria-hidden="true">{"\u203A"}</span></button>)}{settings.length === 0 && <Empty>No platform settings have been saved yet.</Empty>}</div></section>
      <section className="admin-panel settings-card"><PanelTitle title="Edit backend setting" caption="Values must be valid JSON objects. Updates are stored in the shared database."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); setError(""); try { const value: unknown = JSON.parse(json); if (!key.trim() || !value || typeof value !== "object" || Array.isArray(value)) throw new Error("Enter a setting key and a JSON object."); onSave(key.trim(), value as Record<string, unknown>); } catch (cause) { setError(cause instanceof Error ? cause.message : "Invalid JSON."); } }}><label>Setting key<input required maxLength={80} pattern="[A-Za-z0-9._-]+" value={key} onChange={(event) => setKey(event.target.value)} placeholder="example.setting-key"/></label><label>Value (JSON)<textarea required rows={12} spellCheck={false} value={json} onChange={(event) => setJson(event.target.value)} placeholder={'{"enabled":true}'}/></label>{error && <div className="admin-error" role="alert">{error}</div>}<button className="admin-primary" disabled={busy || !key.trim()}>Save backend setting</button></form></section>
    </div>
  </>;
}

function DatabaseBackupsPanel({ backups, busy, onCreateBackup, onDownloadBackup }: { backups: BackupRecord[]; busy: boolean; onCreateBackup: () => void; onDownloadBackup: (id: string) => void }) {
  const completedCount = backups.filter((backup) => backup.status === "COMPLETED" || backup.status === "SUCCESS").length;
  const latest = backups[0];
  return <>
    <div className="settings-intro-banner settings-backup-banner"><span aria-hidden="true">{"\u25A4"}</span><div><b>Private database backups</b><p>Create a PostgreSQL custom-format archive. Download it and keep a copy outside the API server so it remains available if that server is lost.</p></div><button className="admin-primary" disabled={busy} onClick={onCreateBackup}>{busy ? "Creating backup…" : "Create backup"}</button></div>
    <div className="admin-stat-grid settings-backup-stats"><article className="admin-stat admin-blue"><span aria-hidden="true">{"\u25A4"}</span><div><small>Total backups</small><strong>{backups.length}</strong><em>Stored on the API server</em></div></article><article className="admin-stat admin-green"><span aria-hidden="true">{"\u2713"}</span><div><small>Completed</small><strong>{completedCount}</strong><em>Successful backup jobs</em></div></article><article className="admin-stat admin-orange"><span aria-hidden="true">{"\u25F7"}</span><div><small>Most recent</small><strong>{latest ? new Date(latest.createdAt).toLocaleDateString() : "—"}</strong><em>{latest ? latest.status.replaceAll("_", " ") : "No backup yet"}</em></div></article></div>
    <section className="admin-panel settings-backup-history"><PanelTitle title="Backup history" caption="Review the result, storage size and administrator for every backup job."/><div className="admin-table-scroll"><table><thead><tr><th>Created</th><th>Backup file</th><th>Status</th><th>Size</th><th>Created by</th><th>Archive</th></tr></thead><tbody>{backups.map((backup) => <tr key={backup.id}><td>{new Date(backup.createdAt).toLocaleString()}</td><td><b>{backup.fileName}</b><small className="admin-table-sub">{backup.errorCode ?? "Private server storage"}</small></td><td><Status value={backup.status}/></td><td>{backup.sizeBytes === null ? "—" : `${(backup.sizeBytes / 1024 / 1024).toFixed(2)} MB`}</td><td>{backup.actor?.name ?? "System"}</td><td><button className="admin-secondary settings-download-button" disabled={busy || backup.status !== "COMPLETED"} onClick={() => onDownloadBackup(backup.id)}>Download .dump</button></td></tr>)}</tbody></table>{!backups.length && <Empty>No database backups have been created yet. Create one to start the history.</Empty>}</div></section>
    <details className="admin-panel settings-restore-guide"><summary>Recovery guide for a new server</summary><div className="settings-restore-guide-body"><ol><li>Download a completed archive above and save another copy in protected storage away from this server.</li><li>Provision a PostgreSQL database on the replacement server, install PostgreSQL client tools, and set the new <code>DATABASE_URL</code>.</li><li>From PowerShell, restore the archive: <code>pg_restore --clean --if-exists --no-owner --no-privileges --dbname=&quot;$env:DATABASE_URL&quot; .\backup.dump</code></li><li>From Linux or macOS: <code>pg_restore --clean --if-exists --no-owner --no-privileges --dbname=&quot;$DATABASE_URL&quot; ./backup.dump</code></li><li>Deploy the app&apos;s pending schema migrations with <code>npm run db:deploy</code> from the backend folder, then verify the API and admin sign-in.</li></ol><p className="settings-restore-warning"><b>Restore replaces database objects on the target.</b> Use a new or intentionally selected recovery database. Keep separate, tested copies of the archive and production secrets.</p></div></details>
  </>;
}

function Overview({ stats, products, orders, organizations, businessDashboard, onTab }: { stats: Record<string, number>; products: AdminProduct[]; orders: Order[]; organizations: Organization[]; businessDashboard: BusinessDashboard | null; onTab: (tab: Tab) => void }) {
  const cards = [
    { label: "Total users", value: String(stats.users ?? 0), note: "Across marketplace roles", icon: "♙", tone: "green" },
    { label: "Retailers", value: String(stats.retailers ?? 0), note: "Retail business accounts", icon: "▤", tone: "blue" },
    { label: "Suppliers", value: String(stats.suppliers ?? 0), note: "Supplier organizations", icon: "♧", tone: "teal" },
    { label: "Catalogue products", value: String(stats.products ?? 0), note: `${stats.pendingProducts ?? 0} awaiting review`, icon: "▣", tone: "purple" },
    { label: "Total orders", value: String(stats.orders ?? 0), note: "Placed across the platform", icon: "▦", tone: "blue" },
    { label: "Live sales", value: formatRupees(stats.revenue ?? 0), note: "Excluding cancelled orders", icon: "₹", tone: "green" },
    { label: "Pending orders", value: String(businessDashboard?.pendingOrders ?? 0), note: "Waiting for acceptance", icon: "◷", tone: "orange" },
    { label: "Retailer due", value: formatRupees(businessDashboard?.retailerDue ?? 0), note: "Open delivered invoices", icon: "₹", tone: "red" },
    { label: "Supplier due", value: formatRupees(businessDashboard?.supplierDue ?? 0), note: "Received purchase stock", icon: "₹", tone: "orange" },
    { label: "Low stock", value: String(businessDashboard?.lowStock ?? 0), note: "Active offers at five units or less", icon: "▤", tone: "orange" },
    { label: "Expiring lots", value: String(businessDashboard?.expiringProducts ?? 0), note: "Expiry within 30 days", icon: "⌛", tone: "red" },
  ];
  const sales = businessDashboard?.monthlySales ?? [];
  const highest = Math.max(1, ...sales.map((row) => row.total));
  return <>
    <div className="admin-stat-grid admin-overview-stats">{cards.map((card) => <article className={`admin-stat admin-${card.tone}`} key={card.label}><span>{card.icon}</span><div><small>{card.label}</small><strong>{card.value}</strong><em>{card.note}</em></div></article>)}</div>
    <div className="admin-overview-grid">
      <section className="admin-panel admin-overview-sales"><PanelTitle title="Monthly sales" caption="Delivered orders over the last twelve months"/><div className="admin-sales-chart">{sales.length ? sales.map((row) => <div className="admin-sales-month" key={row.month}><div className="admin-sales-bar-wrap" title={`${formatRupees(row.total)} · ${row.orders} orders`}><span style={{ height: `${Math.max(4, row.total / highest * 100)}%` }}/></div><b>{formatRupees(row.total)}</b><small>{new Date(`${row.month}-01T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "2-digit" })}</small></div>) : <div className="admin-overview-chart-empty" role="status"><span aria-hidden="true">↗</span><div><b>No sales trend to show yet</b><p>Completed deliveries will appear here automatically.</p></div></div>}</div></section>
      <section className="admin-panel admin-overview-delivery"><PanelTitle title="Delivery status" caption="Current shipment progress"/>{businessDashboard?.deliveryStatus.length ? businessDashboard.deliveryStatus.map((item) => <div className="admin-list-row" key={item.status}><Status value={item.status}/><b>{item._count._all}</b></div>) : <Empty>No active delivery records.</Empty>}<div className="admin-split-actions"><button onClick={() => onTab("orders")}>Review orders</button><button onClick={() => onTab("returns")}>Review claims</button></div></section>
    </div>
    <div className="admin-overview-grid"><section className="admin-panel admin-overview-orders"><PanelTitle title="Recent orders" caption="Latest retailer purchases" action="All orders" onAction={() => onTab("orders")}/>{orders.length ? <div className="admin-table-scroll"><table><thead><tr><th>Order</th><th>Retailer</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td><b>{order.orderNumber}</b></td><td>{order.retailer.name}</td><td>{new Date(order.createdAt).toLocaleDateString()}</td><td>{formatRupees(Number(order.total))}</td><td><Status value={order.status}/></td></tr>)}</tbody></table></div> : <Empty>No orders have been placed yet.</Empty>}</section>
      <section className="admin-panel admin-overview-approvals"><PanelTitle title="Business approvals" caption="Retailers and suppliers" action="Review" onAction={() => onTab("retailers")}/>{organizations.length ? organizations.map((org) => <div className="admin-list-row" key={org.id}><span className="admin-row-avatar">{org.name.slice(0, 1)}</span><div><b>{org.name}</b><small>{org.type.toLowerCase()} · {org._count.users} account(s)</small></div><Status value={org.verificationStatus}/></div>) : <Empty>No pending business reviews.</Empty>}</section>
    </div>
    <div className="admin-overview-grid"><section className="admin-panel admin-overview-products"><PanelTitle title="Product catalogue" caption="Recently updated products" action="Manage products" onAction={() => onTab("products")}/>{products.length ? products.map((product) => <div className="admin-list-row" key={product.id}><ProductThumb image={product.imageUrl} name={product.name}/><div><b>{product.name}</b><small>{product.category.name} · {product.brand?.name ?? "No brand"}</small></div><Status value={product.status}/></div>) : <Empty>No products are in the catalogue.</Empty>}</section><section className="admin-panel admin-quick-panel admin-overview-controls"><PanelTitle title="Quick controls" caption="Common platform tasks"/><button onClick={() => onTab("products")}>+ Add or update products <b>→</b></button><button onClick={() => onTab("retailers")}>♙ Verify retailer accounts <b>→</b></button><button onClick={() => onTab("purchases")}>⇅ Create supplier purchase <b>→</b></button><button onClick={() => onTab("finance")}>₹ Collect payment or record expense <b>→</b></button><button onClick={() => onTab("settings")}>⚙ Configure catalogue and shared homepage <b>→</b></button></section></div>
  </>;
}
function HomeHeroBannersPanel({ banners, busy, onSave, onReset }: { banners: AdminHomepageHeroBanner[]; busy: boolean; onSave: (id: string, file: File) => Promise<boolean>; onReset: (id: string) => Promise<boolean> }) {
  return <section className="admin-panel admin-home-cards-panel">
    <PanelTitle title="Homepage hero banners"/>
    <div className="admin-home-card-grid">{banners.map((banner) => <HomeHeroBannerEditor key={banner.id} banner={banner} busy={busy} onSave={onSave} onReset={onReset}/>)}</div>
  </section>;
}

function HomeHeroBannerEditor({ banner, busy, onSave, onReset }: { banner: AdminHomepageHeroBanner; busy: boolean; onSave: (id: string, file: File) => Promise<boolean>; onReset: (id: string) => Promise<boolean> }) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const selectFile = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = "";
    if (!selected) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(selected.type) || selected.size > 5 * 1024 * 1024) { setError("Choose a JPG, PNG, WebP, or AVIF image under 5 MB."); setFile(null); setPreview(""); return; }
    setError(""); setFile(selected); setPreview(URL.createObjectURL(selected));
  };
  const savedImage = banner.imageUrl ? (banner.imageUrl.startsWith("http") ? banner.imageUrl : `${API_ORIGIN()}${banner.imageUrl}`) : banner.defaultImageUrl;
  const publish = async () => { if (file && await onSave(banner.id, file)) { setFile(null); setPreview(""); } };
  const remove = async () => {
    if (file) { setFile(null); setPreview(""); setError(""); return; }
    if (await onReset(banner.id)) { setFile(null); setPreview(""); setError(""); }
  };
  return <article className="admin-home-card-editor">
    <div className="admin-home-card-preview" style={{ gridColumn: "1 / -1", aspectRatio: "4 / 1", height: "auto", minHeight: 0 }}><Image src={preview || savedImage} alt={`${banner.title} preview`} fill unoptimized style={{ objectFit: "cover", padding: 0 }}/></div>
    <div className="admin-home-card-copy" style={{ gridColumn: "1 / -1" }}>
      <label className="admin-home-card-picker">Choose image<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={selectFile}/></label>

      {file && <small>Selected: {file.name}</small>}
      {error && <div className="admin-error" role="alert">{error}</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <button className="admin-primary" type="button" disabled={busy || !file} onClick={() => void publish()}>{busy ? "Uploading..." : "Upload image"}</button>
        <button className="admin-danger" type="button" disabled={busy || (!banner.imageUrl && !file)} onClick={() => void remove()}>Delete image</button>
      </div>
    </div>
  </article>;
}

function HomeCardsPanel({ categories, cards, files, previews, onSelect, onSave, onRemove, busy }: { categories: Named[]; cards: Record<string, string>; files: Record<string, File>; previews: Record<string, string>; onSelect: (slug: string, file?: File) => void; onSave: (slug: string) => void; onRemove: (slug: string) => void; busy: boolean }) {
  const orderedCategories = [...categories].sort((a, b) => {
    const aOrder = HOME_CARD_ORDER.indexOf(a.slug);
    const bOrder = HOME_CARD_ORDER.indexOf(b.slug);
    return (aOrder < 0 ? HOME_CARD_ORDER.length : aOrder) - (bOrder < 0 ? HOME_CARD_ORDER.length : bOrder) || a.name.localeCompare(b.name);
  });
  return <section className="admin-panel admin-home-cards-panel"><PanelTitle title="Manage the four homepage category images"/><div className="admin-home-card-grid">{orderedCategories.map((card) => {
    const cardName = HOME_CARD_LABELS[card.slug] ?? card.name;
    const savedImage = cards[card.slug] ?? "";
    const isLegacyLocalUpload = savedImage.startsWith("/uploads/");
    const imageUrl = savedImage && !isLegacyLocalUpload ? (/^https?:\/\//i.test(savedImage) ? savedImage : `${API_ORIGIN()}${savedImage}`) : HOME_CARD_DEFAULTS[card.slug] ?? "";
    const defaultImage = HOME_CARD_DEFAULTS[card.slug] ?? "";
    const preview = previews[card.slug] ?? imageUrl;
    const status = previews[card.slug]
      ? `Selected: ${files[card.slug]?.name ?? "image"}`
      : isLegacyLocalUpload
        ? "Saved file is missing from the live server; upload a replacement"
        : !cards[card.slug]
          ? HOME_CARD_DEFAULTS[card.slug] ? "Current default image" : "No image uploaded"
          : "";
    return <article className="admin-home-card-editor" key={card.slug}><div className="admin-home-card-preview">{preview ? <Image src={preview} alt={`${cardName} category card preview`} fill unoptimized onError={(event) => { const fallback = defaultImage ? new URL(defaultImage, window.location.href).href : ""; if (fallback && event.currentTarget.src !== fallback) event.currentTarget.src = fallback; else event.currentTarget.style.visibility = "hidden"; }}/> : <span aria-hidden="true">Image</span>}</div><div className="admin-home-card-copy"><div><h3>{cardName}</h3>{status && <p>{status}</p>}</div><label className="admin-home-card-picker">{files[card.slug] ? "Change selected image" : cards[card.slug] ? "Choose replacement" : "Choose image"}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => { onSelect(card.slug, event.currentTarget.files?.[0]); event.currentTarget.value = ""; }}/></label><div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}><button className="admin-primary" type="button" disabled={busy || !files[card.slug]} onClick={() => onSave(card.slug)}>{busy ? "Uploading..." : files[card.slug] ? "Upload & publish" : "Choose an image first"}</button>{cards[card.slug] && <button className="admin-danger" type="button" disabled={busy} onClick={() => onRemove(card.slug)}>Delete image</button>}{previews[card.slug] && !cards[card.slug] && <button className="admin-secondary" type="button" disabled={busy} onClick={() => onRemove(card.slug)}>Cancel</button>}</div></div></article>;
  })}{orderedCategories.length === 0 && <Empty>Add and enable a category to manage its homepage image.</Empty>}</div></section>;
}
function HomeOfferPostersPanel({ hideTitle = false, posters, busy, onUpload, onDelete, onUpdate, onReorder }: { hideTitle?: boolean; posters: HomeOfferPoster[]; busy: boolean; onUpload: (files: File[]) => void; onDelete: (id: string) => void; onUpdate: (id: string, value: { title: string; startsAt: string | null; endsAt: string | null; isActive: boolean }) => void; onReorder: (ids: string[]) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [uploadError, setUploadError] = useState("");
  const remaining = Math.max(0, 10 - posters.length);
  const selectFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (selected.length > remaining) { setUploadError(`You can add ${remaining} more poster${remaining === 1 ? "" : "s"}.`); setFiles([]); return; }
    if (selected.some((file) => !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || file.size > 5 * 1024 * 1024)) { setUploadError("Choose JPG, PNG, WebP, or AVIF images under 5 MB each."); setFiles([]); return; }
    setUploadError(""); setFiles(selected);
  };
  return <section className={`admin-panel admin-spaced${hideTitle ? " hide-panel-heading" : ""}`}>
    <PanelTitle title="Today’s offer posters" caption={`${posters.length} of 10 posters saved. Upload in display order; the same live posters are shown on the website and app.`}/>
    <form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); if (!files.length) return; onUpload(files); setFiles([]); }}>
      <label>Choose poster images<input type="file" multiple disabled={remaining === 0} accept="image/jpeg,image/png,image/webp,image/avif" onChange={selectFiles}/><small>JPG, PNG, WebP, or AVIF · max 5 MB each · poster artwork looks best at 420 × 170 px.</small></label>
      {files.length > 0 && <p>{files.length} poster{files.length === 1 ? "" : "s"} selected: {files.map((file) => file.name).join(", ")}</p>}
      {uploadError && <div className="admin-error" role="alert">{uploadError}</div>}
      <button className="admin-primary" type="submit" disabled={busy || files.length === 0 || remaining === 0}>{busy ? "Uploading…" : `Upload ${files.length || "selected"} poster${files.length === 1 ? "" : "s"}`}</button>
    </form>
    {posters.length > 0 ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 12, marginTop: 20 }}>{posters.map((poster, index) => <PosterEditor key={`${poster.id}-${poster.title}-${poster.startsAt ?? ""}-${poster.endsAt ?? ""}-${poster.isActive}`} poster={poster} index={index} ids={posters.map((item) => item.id)} busy={busy} onDelete={onDelete} onUpdate={onUpdate} onReorder={onReorder}/>)}</div> : <Empty>No posters uploaded. The app will show its built-in offer design and the website will show its featured banners until you add posters.</Empty>}
  </section>;
}

function dateTimeLocalValue(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function PosterEditor({ poster, index, ids, busy, onDelete, onUpdate, onReorder }: { poster: HomeOfferPoster; index: number; ids: string[]; busy: boolean; onDelete: (id: string) => void; onUpdate: (id: string, value: { title: string; startsAt: string | null; endsAt: string | null; isActive: boolean }) => void; onReorder: (ids: string[]) => void }) {
  const [title, setTitle] = useState(poster.title);
  const [startsAt, setStartsAt] = useState(dateTimeLocalValue(poster.startsAt));
  const [endsAt, setEndsAt] = useState(dateTimeLocalValue(poster.endsAt));
  const [isActive, setIsActive] = useState(poster.isActive);
  return <article style={{ overflow: "hidden", border: "1px solid #D9E7DA", borderRadius: 12, background: "#F5F8F5" }}>
    <div style={{ position: "relative", width: "100%", aspectRatio: "420 / 170", background: "#fff" }}><Image src={`${API_ORIGIN()}${poster.imageUrl}`} alt={`${poster.title} poster preview`} fill unoptimized style={{ objectFit: "contain" }}/></div>
    <form className="admin-form-fields" style={{ padding: 12 }} onSubmit={(event) => { event.preventDefault(); onUpdate(poster.id, { title: title.trim(), startsAt: startsAt ? new Date(startsAt).toISOString() : null, endsAt: endsAt ? new Date(endsAt).toISOString() : null, isActive }); }}>
      <b>Poster {index + 1}</b>
      <label>Poster title<input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)}/></label>
      <label>Start time (optional)<input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)}/></label>
      <label>End time (optional)<input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)}/></label>
      <label><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)}/> Show on website and app</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><button className="admin-secondary" type="button" disabled={busy || index === 0} onClick={() => { const next = [...ids]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; onReorder(next); }}>↑ Move up</button>
        <button className="admin-secondary" type="button" disabled={busy || index === ids.length - 1} onClick={() => { const next = [...ids]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; onReorder(next); }}>↓ Move down</button>
        <button className="admin-primary" type="submit" disabled={busy || !title.trim()}>Save</button><button className="admin-danger" type="button" disabled={busy} onClick={() => onDelete(poster.id)}>Remove</button></div>
    </form>
  </article>;
}

function ProductsPanel({ products, search, onSearch, onEdit, onNew, onOfferSave, canManageInventory, onDelete }: { products: AdminProduct[]; search: string; onSearch: (value: string) => void; onEdit: (product: AdminProduct) => void; onNew: (group?: AppProductGroupKey) => void; onOfferSave: (id: string, payload: Omit<AdminOffer, "id" | "sellerSku" | "source" | "seller" | "reservedQuantity">) => void; canManageInventory: boolean; onDelete: (product: AdminProduct) => void }) {
  const [selectedGroup, setSelectedGroup] = useState<AppProductGroupKey | null>(null);
  const groupCounts = Object.fromEntries(APP_PRODUCT_GROUPS.map((group) => [group.key, products.filter((product) => appProductGroup(product.category) === group.key).length])) as Record<AppProductGroupKey, number>;
  const visibleProducts = products.filter((product) => !selectedGroup || appProductGroup(product.category) === selectedGroup);
  return <div className="admin-products-page">
    <header className="admin-products-page-heading"><h1>Product catalogue</h1></header>
    <ProductGroupCards counts={groupCounts} selected={selectedGroup} onSelect={(group) => setSelectedGroup((current) => current === group ? null : group)} onAddProduct={onNew}/>
    <section className="admin-panel admin-products-workspace"><div className="admin-toolbar"><label>⌕ <input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search product name, brand or SKU"/></label><span>{visibleProducts.length} products</span><button className="admin-primary" onClick={() => onNew(selectedGroup ?? undefined)}>+ Add Product</button></div>{selectedGroup && <div className="admin-filter-note">Showing <b>{APP_PRODUCT_GROUPS.find((group) => group.key === selectedGroup)?.name}</b> products · <button onClick={() => setSelectedGroup(null)}>Show all categories</button></div>}<div className="admin-product-list">{visibleProducts.map((product) => { const offer = product.offers.find((entry) => entry.source === "AGRI_ONE_STOCK") ?? product.offers[0]; return <div className="admin-product-management" key={product.id}><article className="admin-product-row"><ProductThumb image={product.imageUrl} name={product.name}/><div className="admin-product-name"><b>{product.name}</b><small>{product.brand?.name ?? "No brand"} · {product.category.name} · {product.packSize} {product.unit}</small><small>{product.offers.length} supplier offer(s) · SKU {offer?.sellerSku ?? "—"}</small></div><div><b>{offer ? formatRupees(Number(offer.price)) : "No offer"}</b><small>Stock {offer?.stockOnHand ?? 0} · {offer?.seller.name ?? "No supplier"}</small></div><Status value={product.status}/><div className="admin-product-controls"><button className="admin-secondary" onClick={() => onEdit(product)}>Edit details</button><button className="admin-danger" onClick={() => onDelete(product)}>Delete</button></div></article>{canManageInventory && product.offers.length > 0 && <details className="admin-offer-details"><summary>Compare and manage {product.offers.length} supplier offer(s)</summary><div>{product.offers.map((item) => <OfferEditor key={item.id} offer={item} onSave={onOfferSave}/>)}</div></details>}</div>; })}{!visibleProducts.length && <Empty>{selectedGroup ? `No ${APP_PRODUCT_GROUPS.find((group) => group.key === selectedGroup)?.name} products match. Add one to this category.` : "No matching products. Add a product to start the catalogue."}</Empty>}</div></section>
  </div>;
}

function ProductGroupCards({ counts, selected, onSelect, onAddProduct, compact = false }: { counts: Record<AppProductGroupKey, number>; selected: AppProductGroupKey | null; onSelect: (group: AppProductGroupKey) => void; onAddProduct: (group?: AppProductGroupKey) => void; compact?: boolean }) {
  if (compact) return <nav className="admin-product-category-filters" aria-label="Filter product catalogue"><button type="button" className={!selected ? "is-selected" : ""} aria-pressed={!selected} onClick={() => selected && onSelect(selected)}>All products</button>{APP_PRODUCT_GROUPS.map((group) => <button type="button" key={group.key} className={selected === group.key ? "is-selected" : ""} aria-pressed={selected === group.key} onClick={() => onSelect(group.key)}>{group.name}<small>{counts[group.key]}</small></button>)}</nav>;
  return <section className="admin-app-category-grid" aria-label="Product catalogue categories">{APP_PRODUCT_GROUPS.map((group) => <article key={group.key} className={`admin-app-category-card app-category-${group.key}${selected === group.key ? " is-selected" : ""}`}>
    <button type="button" className="admin-app-category-select" onClick={() => onSelect(group.key)} aria-pressed={selected === group.key}><span className="admin-app-category-icon" aria-hidden="true">{group.icon}</span><b>{group.name}</b><small>({group.translation})</small><em>{counts[group.key]} product(s)</em></button>
    <button type="button" className="admin-app-category-add" onClick={() => onAddProduct(group.key)}>+ Add product</button>
  </article>)}</section>;
}

type OfferEditRecord = Pick<AdminOffer, "id" | "price" | "mrp" | "minimumOrderQuantity" | "stockOnHand" | "commissionRate" | "isActive" | "reservedQuantity" | "sellerSku" | "source"> & { seller: { name: string } };

function OfferEditor({ offer, onSave }: { offer: OfferEditRecord; onSave: (id: string, payload: Omit<AdminOffer, "id" | "sellerSku" | "source" | "seller" | "reservedQuantity">) => void }) {
  const [price, setPrice] = useState(String(offer.price)); const [mrp, setMrp] = useState(String(offer.mrp ?? offer.price)); const [minimumOrderQuantity, setMinimumOrderQuantity] = useState(String(offer.minimumOrderQuantity)); const [stockOnHand, setStockOnHand] = useState(String(offer.stockOnHand)); const [commissionRate, setCommissionRate] = useState(String(offer.commissionRate)); const [isActive, setIsActive] = useState(offer.isActive);
  return <form className="admin-offer-row" onSubmit={(event) => { event.preventDefault(); onSave(offer.id, { price: Number(price), mrp: Number(mrp), minimumOrderQuantity: Number(minimumOrderQuantity), stockOnHand: Number(stockOnHand), commissionRate: Number(commissionRate), isActive }); }}><span><b>{offer.seller.name}</b><small>{offer.source.replaceAll("_", " ")} · {offer.sellerSku} · {offer.reservedQuantity} reserved</small></span><label>Price<input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)}/></label><label>MRP<input type="number" min="0" step="0.01" value={mrp} onChange={(event) => setMrp(event.target.value)}/></label><label>MOQ<input type="number" min="1" value={minimumOrderQuantity} onChange={(event) => setMinimumOrderQuantity(event.target.value)}/></label><label>Stock<input type="number" min={offer.reservedQuantity} value={stockOnHand} onChange={(event) => setStockOnHand(event.target.value)}/></label><label>Commission %<input type="number" min="0" max="100" step="0.01" value={commissionRate} onChange={(event) => setCommissionRate(event.target.value)}/></label><label className="admin-offer-active"><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)}/> Active</label><button className="admin-secondary">Save</button></form>;
}

function CreditLimitEditor({ retailer, busy, onSave }: { retailer: Organization; busy: boolean; onSave: (id: string, value: number | null) => void }) {
  const [value, setValue] = useState(retailer.retailerCreditLimit == null ? "" : String(retailer.retailerCreditLimit));
  return <form className="admin-inline-edit" onSubmit={(event) => { event.preventDefault(); onSave(retailer.id, value.trim() ? Number(value) : null); }}><input aria-label={`Credit limit for ${retailer.name}`} type="number" min="0" step="0.01" placeholder="No limit" value={value} onChange={(event) => setValue(event.target.value)}/><button className="admin-primary" disabled={busy}>{busy ? "Saving…" : "Save limit"}</button></form>;
}

function RetailersPanel({ view, organizations, accounts, orders, retailerDues, supportTickets, search, onSearch, onVerify, onCreditLimit, onAccountStatus, onOpenAccount, onOpenSupport, canViewFinance, canViewOrders, busy }: { view: Tab; organizations: Organization[]; accounts: Account[]; orders: Order[]; retailerDues: FinanceData["retailerDues"]; supportTickets: SupportTicket[]; search: string; onSearch: (value: string) => void; onVerify: (id: string, status: "APPROVED" | "REJECTED" | "NEEDS_CORRECTION") => void; onCreditLimit: (id: string, value: number | null) => void; onAccountStatus: (id: string, status: "ACTIVE" | "DISABLED") => void; onOpenAccount: (id: string) => void; onOpenSupport: () => void; canViewFinance: boolean; canViewOrders: boolean; busy: boolean }) {
  const organizationIds = new Set(organizations.map((item) => item.id));
  const retailerAccounts = accounts.filter((account) => account.organization && organizationIds.has(account.organization.id));
  const retailerOrders = orders.filter((order) => organizationIds.has(order.retailer.id));
  const dues = retailerDues.filter((item) => organizationIds.has(item.id));
  const tickets = supportTickets.filter((ticket) => ticket.organization && organizationIds.has(ticket.organization.id));
  const openTickets = tickets.filter((ticket) => ticket.status === "OPEN" || ticket.status === "IN_PROGRESS");
  const dueTotal = dues.reduce((sum, item) => sum + Number(item.due), 0);
  const activeAccounts = retailerAccounts.filter((account) => account.status === "ACTIVE").length;
  const accountByOrganization = new Map<string, Account>();
  retailerAccounts.forEach((account) => { if (account.organization && !accountByOrganization.has(account.organization.id)) accountByOrganization.set(account.organization.id, account); });

  return <>
    <div className="admin-stat-grid retailer-summary-grid" style={{ display: view === "retailers" ? undefined : "none" }}>
      <article className="admin-stat admin-green"><span>R</span><div><small>Retailer businesses</small><strong>{organizations.length}</strong><em>Registered shops</em></div></article>
      <article className="admin-stat admin-orange"><span>✓</span><div><small>Need verification</small><strong>{organizations.filter((item) => item.verificationStatus === "PENDING").length}</strong><em>Awaiting review</em></div></article>
      <article className="admin-stat admin-blue"><span>↗</span><div><small>Active accounts</small><strong>{activeAccounts}</strong><em>Can sign in</em></div></article>
      <article className="admin-stat admin-purple"><span>₹</span><div><small>Retailer dues</small><strong>{canViewFinance ? formatRupees(dueTotal) : "—"}</strong><em>{canViewFinance ? `${dues.length} retailer(s) with due` : "Finance access required"}</em></div></article>
    </div>

    <section className="admin-panel retailer-verification-panel" style={{ display: view === "retailer-kyc" ? undefined : "none" }}><PanelTitle title="Retailer KYC review" caption="Open the full submission, inspect uploaded documents, then approve or request corrections"/><div className="admin-toolbar"><label>⌕ <input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search business or email…"/></label><span>{organizations.length} businesses</span></div><div className="admin-table-scroll"><table><thead><tr><th>Retailer / shop</th><th>GSTIN</th><th>License</th><th>Submitted file</th><th>KYC status</th><th>Review</th></tr></thead><tbody>{organizations.map((org) => { const account = accountByOrganization.get(org.id); const licenseDoc = org.kycDocuments.find((document) => document.documentType === "LICENSE"); const approvedLicense = licenseDoc?.reviewStatus === "APPROVED"; const canApprove = Boolean(org.name.trim() && org.gstin?.trim() && (org.businessLicenseNumber?.trim() || approvedLicense)); return <tr key={org.id}><td><b>{org.name}</b><small className="admin-table-sub">{org.phone ?? org.email ?? "No contact details"} · {org._count.users} account(s)</small></td><td>{org.gstin || <span className="admin-table-sub">Not added</span>}</td><td>{org.businessLicenseNumber || (licenseDoc ? "Uploaded document" : <span className="admin-table-sub">Not added</span>)}</td><td>{licenseDoc ? <><b>{licenseDoc.originalName}</b><small className="admin-table-sub">{licenseDoc.reviewStatus}</small></> : <span className="admin-table-sub">No file</span>}</td><td><Status value={org.verificationStatus}/>{org.verificationReason && <small className="admin-table-sub">{org.verificationReason}</small>}</td><td><div className="admin-actions"><button className="admin-secondary" disabled={!account} onClick={() => account && onOpenAccount(account.id)}>{account ? "Review KYC" : "No account"}</button><button className="admin-approve" disabled={!canApprove} title={canApprove ? "Approve this retailer KYC" : "Shop name, GST number, and license number or an approved license file are required"} onClick={() => onVerify(org.id, "APPROVED")}>Approve KYC</button>{org.verificationStatus !== "NEEDS_CORRECTION" && <button className="admin-secondary" onClick={() => onVerify(org.id, "NEEDS_CORRECTION")}>Request edits</button>}{org.verificationStatus !== "REJECTED" && <button className="admin-danger" onClick={() => onVerify(org.id, "REJECTED")}>Reject</button>}</div></td></tr>; })}</tbody></table>{!organizations.length && <Empty>No retailers match this search.</Empty>}</div></section>

    <section className="admin-panel admin-spaced retailer-directory-panel" style={{ display: view === "retailer-directory" ? undefined : "none" }}><PanelTitle title="Retailer directory & shop profiles" caption="Shop location, verification, order activity and account profile at a glance"/><div className="admin-table-scroll retailer-directory-table"><table><thead><tr><th>Business</th><th>Shop location</th><th>Contact</th><th>Accounts</th><th>Orders</th><th>Verification</th><th>Profile</th></tr></thead><tbody>{organizations.map((org) => { const location = [org.shopNumber, org.shopArea, org.shopLandmark, org.shopCity, org.shopDistrict, org.shopState, org.shopPinCode ? `PIN ${org.shopPinCode}` : ""].filter(Boolean).join(", "); const orderCount = retailerOrders.filter((order) => order.retailer.id === org.id).length; const account = accountByOrganization.get(org.id); return <tr key={org.id}><td><b>{org.name}</b><small className="admin-table-sub">Added {new Date(org.createdAt).toLocaleDateString()}</small></td><td>{location || <span className="admin-table-sub">Shop address not added</span>}</td><td>{org.email ?? "—"}<small className="admin-table-sub">{org.phone ?? "No phone"}</small></td><td>{org._count.users} account(s)</td><td>{orderCount} order(s)</td><td><Status value={org.verificationStatus}/></td><td><button className="admin-secondary" disabled={!account} onClick={() => account && onOpenAccount(account.id)}>{account ? "View full profile" : "No account"}</button></td></tr>; })}</tbody></table>{!organizations.length && <Empty>No retailer profiles match this search.</Empty>}</div></section>

    <section className="admin-panel admin-spaced retailer-accounts-panel" style={{ display: view === "retailer-accounts" ? undefined : "none" }}><PanelTitle title="Retailer accounts" caption={`Review sign-in access and open a retailer’s full profile · ${retailerAccounts.length} account(s)`}/><div className="admin-table-scroll"><table><thead><tr><th>Retailer</th><th>Email / phone</th><th>Business</th><th>Account</th><th>Actions</th></tr></thead><tbody>{retailerAccounts.map((account) => <tr key={account.id}><td><b>{account.name}</b></td><td>{account.email}<small className="admin-table-sub">{account.phone ?? "No phone"}</small></td><td>{account.organization?.name ?? "—"}</td><td><Status value={account.status}/></td><td><div className="admin-actions"><button className="admin-secondary" onClick={() => onOpenAccount(account.id)}>View profile</button><button className={account.status === "ACTIVE" ? "admin-danger" : "admin-approve"} onClick={() => onAccountStatus(account.id, account.status === "ACTIVE" ? "DISABLED" : "ACTIVE")}>{account.status === "ACTIVE" ? "Disable access" : "Enable access"}</button></div></td></tr>)}</tbody></table>{!retailerAccounts.length && <Empty>No retailer accounts found.</Empty>}</div></section>

    <section className="admin-panel admin-spaced retailer-orders-panel" style={{ display: view === "retailer-orders" ? undefined : "none" }}><PanelTitle title="Retailer orders" caption="Recent orders placed by retailers in this directory"/><div className="admin-table-scroll"><table><thead><tr><th>Order</th><th>Retailer</th><th>Date</th><th>Payment</th><th>Total</th><th>Order status</th></tr></thead><tbody>{canViewOrders ? retailerOrders.slice(0, 20).map((order) => <tr key={order.id}><td><b>{order.orderNumber}</b></td><td>{order.retailer.name}</td><td>{new Date(order.createdAt).toLocaleDateString()}</td><td>{order.paymentMethod ?? "—"}<small className="admin-table-sub">{order.payments?.[0]?.status ?? "No payment record"}</small></td><td><b>{formatRupees(Number(order.total))}</b></td><td><Status value={order.status}/></td></tr>) : <tr><td colSpan={6}>Orders access is required to view retailer order history.</td></tr>}</tbody></table>{canViewOrders && !retailerOrders.length && <Empty>No orders are available for these retailers.</Empty>}</div></section>

    <section className="admin-panel admin-spaced retailer-dues-panel" style={{ display: view === "retailer-dues" ? undefined : "none" }}><PanelTitle title="Payments, dues & credit limits" caption="Outstanding delivered balances and per-retailer order limits"/><div className="admin-table-scroll"><table><thead><tr><th>Retailer</th><th>Outstanding due</th><th>Credit limit</th><th>Enforcement</th></tr></thead><tbody>{canViewFinance ? organizations.filter((item) => item.type === "RETAILER").map((retailer) => { const due = dues.find((item) => item.id === retailer.id); return <tr key={retailer.id}><td><b>{retailer.name}</b></td><td><strong className="retailer-due-amount">{formatRupees(Number(due?.due ?? 0))}</strong></td><td><CreditLimitEditor retailer={retailer} busy={busy} onSave={onCreditLimit}/></td><td>Checkout limit is enforced against outstanding delivered invoices.</td></tr>; }) : <tr><td colSpan={4}>Finance access is required to view payment balances.</td></tr>}</tbody></table>{canViewFinance && !organizations.some((item) => item.type === "RETAILER") && <Empty>No retailers are available.</Empty>}</div></section>

    <section className="admin-panel admin-spaced retailer-support-panel"><PanelTitle title="Retailer support" caption={`${openTickets.length} open or in-progress request(s) · ${tickets.length} total retailer ticket(s)`} action="Open support queue" onAction={onOpenSupport}/>{openTickets.length ? <div className="retailer-support-list">{openTickets.slice(0, 5).map((ticket) => <article key={ticket.id}><div><b>{ticket.subject}</b><small>{ticket.organization?.name ?? ticket.contactName ?? "Website visitor"} · {new Date(ticket.createdAt).toLocaleDateString()}</small></div><Status value={ticket.status}/></article>)}</div> : <Empty>No open retailer support requests.</Empty>}</section>
  </>;
}


function OrganizationsPanel({ organizations, accounts, search, onSearch, onVerify, onAccountStatus, onSupplierPermissions, canAssignPermissions, busy }: {
  organizations: Organization[];
  accounts: Account[];
  search: string;
  onSearch: (value: string) => void;
  onVerify: (id: string, status: "APPROVED" | "REJECTED" | "NEEDS_CORRECTION") => void;
  onAccountStatus: (id: string, status: "ACTIVE" | "DISABLED") => void;
  onSupplierPermissions: (id: string, permissions: string[]) => Promise<boolean>;
  canAssignPermissions: boolean;
  busy: boolean;
}) {
  return <>
    <section className="admin-panel">
      <PanelTitle title="Business verification" caption="Review organization details and approve marketplace access" />
      <div className="admin-toolbar"><label>? <input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search business or email?" /></label><span>{organizations.length} businesses</span></div>
      <div className="admin-table-scroll"><table><thead><tr><th>Business</th><th>Contact</th><th>Accounts</th><th>Verification</th><th>Actions</th></tr></thead><tbody>
        {organizations.map((org) => <tr key={org.id}>
          <td><b>{org.name}</b><small className="admin-table-sub">{org.type}</small></td>
          <td>{org.email ?? "?"}<small className="admin-table-sub">{org.phone ?? ""}</small></td>
          <td>{org._count.users}</td>
          <td><Status value={org.verificationStatus} />{org.verificationReason && <small className="admin-table-sub">{org.verificationReason}</small>}</td>
          <td><div className="admin-actions"><button className="admin-approve" onClick={() => onVerify(org.id, "APPROVED")}>Approve</button>{org.verificationStatus !== "NEEDS_CORRECTION" && <button className="admin-secondary" onClick={() => onVerify(org.id, "NEEDS_CORRECTION")}>Request edits</button>}{org.verificationStatus !== "REJECTED" && <button className="admin-danger" onClick={() => onVerify(org.id, "REJECTED")}>Reject</button>}</div></td>
        </tr>)}
      </tbody></table>{!organizations.length && <Empty>No businesses match this search.</Empty>}</div>
    </section>
    <section className="admin-panel admin-spaced">
      <PanelTitle title="Supplier account access" caption="Enable or disable sign-in, then switch individual supplier modules on or off." />
      <div className="admin-table-scroll"><table><thead><tr><th>Supplier</th><th>Business</th><th>Verification</th><th>Account</th><th>Permissions</th></tr></thead><tbody>
        {accounts.map((account) => <tr key={account.id}>
          <td><b>{account.name}</b><small className="admin-table-sub">{account.username ? "Login ID: " + account.username + " ? " : ""}{account.email}</small></td>
          <td>{account.organization?.name ?? "?"}</td>
          <td><Status value={account.organization?.verificationStatus ?? "UNKNOWN"} /></td>
          <td><button className={account.status === "ACTIVE" ? "admin-danger" : "admin-approve"} disabled={busy} onClick={() => onAccountStatus(account.id, account.status === "ACTIVE" ? "DISABLED" : "ACTIVE")}>{account.status === "ACTIVE" ? "Disable" : "Enable"}</button></td>
          <td>{canAssignPermissions ? <AdminPermissionEditor account={account} busy={busy} onSave={onSupplierPermissions} /> : <span className="admin-access-root-badge">Super Admin only</span>}</td>
        </tr>)}
      </tbody></table>{!accounts.length && <Empty>No supplier accounts match this search.</Empty>}</div>
    </section>
  </>;
}

function OrdersWorkspace({ tab, orders, total, page, onPageChange, search, onSearch, fromDate, toDate, onDateRangeChange, onStatus, onReturnStatus, onSaveDeliveryAddress, onOpenDelivery, onConfirmForDelivery, onRemoveConfirmedOrder, busy }: { tab: Tab; orders: Order[]; total: number; page: number; onPageChange: (page: number) => void; search: string; onSearch: (value: string) => void; fromDate: string; toDate: string; onDateRangeChange: (range: { from: string; to: string }) => void; onStatus: (id: string, status: string) => void; onReturnStatus: (orderNumber: string, returnId: string, status: string) => void; onSaveDeliveryAddress: (id: string, value: OrderDeliveryUpdate) => void; onOpenDelivery: () => void; onConfirmForDelivery: (order: Order) => void; onRemoveConfirmedOrder: (id: string, orderNumber: string) => void; busy: boolean }) {
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [copiedConfirmationCode, setCopiedConfirmationCode] = useState<string | null>(null);
  const [copyErrorCode, setCopyErrorCode] = useState<string | null>(null);
  const fromDateInput = useRef<HTMLInputElement>(null);
  const toDateInput = useRef<HTMLInputElement>(null);
  const visibleOrders = tab === "orders-confirmed" ? orders.filter((order) => ["ACCEPTED", "PARTIALLY_DISPATCHED", "DISPATCHED", "DELIVERED"].includes(order.status)) : orders;
  const selectedOrder = visibleOrders.find((order) => order.id === selectedOrderId) ?? null;
  const openDatePicker = (input: HTMLInputElement | null) => {
    if (!input) return;
    try { if (typeof input.showPicker === "function") input.showPicker(); else input.focus(); }
    catch { input.focus(); }
  };
  const copyConfirmationCode = async (code: string | null) => {
    if (!code) return;
    setCopyErrorCode(null);
    try {
      let copied = false;
      if (navigator.clipboard?.writeText) {
        try { await navigator.clipboard.writeText(code); copied = true; }
        catch { copied = false; }
      }
      if (!copied) {
        const field = document.createElement("textarea");
        field.value = code;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        copied = document.execCommand("copy");
        field.remove();
      }
      if (!copied) throw new Error("Clipboard copy is unavailable");
      setCopiedConfirmationCode(code);
      window.setTimeout(() => setCopiedConfirmationCode((current) => current === code ? null : current), 1800);
    } catch {
      setCopyErrorCode(code);
      window.setTimeout(() => setCopyErrorCode((current) => current === code ? null : current), 2200);
    }
  };
  return <><section className="admin-panel"><div className="admin-orders-filters"><label className="admin-orders-date"><span>From</span><span className="admin-orders-date-field"><input ref={fromDateInput} type="date" aria-label="Orders from date" value={fromDate} max={toDate || undefined} onChange={(event) => onDateRangeChange({ from: event.target.value, to: toDate })}/><button type="button" aria-label="Open from date picker" onClick={() => openDatePicker(fromDateInput.current)}>▦</button></span></label><label className="admin-orders-date"><span>To</span><span className="admin-orders-date-field"><input ref={toDateInput} type="date" aria-label="Orders to date" value={toDate} min={fromDate || undefined} onChange={(event) => onDateRangeChange({ from: fromDate, to: event.target.value })}/><button type="button" aria-label="Open to date picker" onClick={() => openDatePicker(toDateInput.current)}>▦</button></span></label><label className="admin-orders-search"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search order number, 5-digit code or retailer…" aria-label="Search orders"/></label>{(fromDate || toDate || search) && <button className="admin-orders-clear" onClick={() => { onDateRangeChange({ from: "", to: "" }); onSearch(""); }}>Clear</button>}<span className="admin-orders-count">{total} matching orders</span></div><div className="admin-table-scroll"><table><thead><tr><th>Order</th><th>Retailer</th><th>{tab === "orders-new" ? "Items / amounts" : "Shipments"}</th><th>{tab === "orders-new" ? "Delivery address" : "Delivery"}</th><th>Total / COD</th><th>Status</th><th>Receipt</th></tr></thead><tbody>{visibleOrders.map((order) => <tr key={order.id}><td><button className="admin-order-open" onClick={() => setSelectedOrderId(order.id)}>{order.orderNumber}</button><button type="button" className="admin-order-confirmation" disabled={!order.confirmationCode} aria-label={`Copy app code ${order.confirmationCode ?? "unavailable"}`} title="Copy app confirmation code" onClick={() => void copyConfirmationCode(order.confirmationCode)}><span>App code · {order.confirmationCode ?? "—"}</span><span className="admin-order-copy-state">{copyErrorCode === order.confirmationCode ? "Copy failed" : copiedConfirmationCode === order.confirmationCode ? "Copied ✓" : "Copy"}</span></button><small className="admin-table-sub">{new Date(order.createdAt).toLocaleDateString()}</small></td><td>{order.retailer.name}</td><td>{tab === "orders-new" ? <div className="admin-order-items-cell">{order.fulfillments.flatMap((fulfillment) => fulfillment.lines).map((line) => <div className="admin-order-item-line" key={line.id}><b>{line.productNameSnapshot}</b><span>{line.quantity} × {formatRupees(Number(line.unitPriceSnapshot))}</span><strong>{formatRupees(Number(line.lineTotal))}</strong></div>)}<div className="admin-order-price-breakdown"><span>Subtotal <b>{formatRupees(Number(order.subtotal))}</b></span>{Number(order.discountTotal) > 0 && <span>Discount <b>−{formatRupees(Number(order.discountTotal))}</b></span>}<span>GST <b>{formatRupees(Number(order.taxTotal))}</b></span>{Number(order.deliveryFee) > 0 && <span>Delivery <b>{formatRupees(Number(order.deliveryFee))}</b></span>}</div></div> : <>{order.fulfillments.flatMap((item) => item.lines).reduce((count, line) => count + line.quantity, 0)} items · {order.fulfillments.length} {order.fulfillments.length === 1 ? "shipment" : "shipments"}</>}</td><td>{tab === "orders-new" ? <div className="admin-order-address-cell"><b>{order.deliveryName}</b><span>{order.deliveryPhone}</span>{order.deliveryAddress && <span>{order.deliveryAddress}</span>}<span>{[order.deliveryArea, order.deliveryDistrict, order.deliveryState, order.deliveryPinCode].filter(Boolean).join(", ")}</span></div> : <>{order.deliveryName}<small className="admin-table-sub">{order.deliveryDistrict} · {order.deliveryPinCode}</small></>}</td><td><b>{formatRupees(Number(order.total))}</b><small className={`admin-table-sub admin-order-payment admin-payment-${(order.payments?.[0]?.status ?? "unspecified").toLowerCase().replaceAll("_", "-")}`}>{order.paymentMethod ?? "Payment unspecified"} · {order.payments?.[0]?.status ?? "—"}</small></td><td>{tab === "orders-new" ? <div className="admin-order-decision"><Status value={order.status}/><div className="admin-order-decision-actions"><button type="button" className="admin-approve" disabled={busy} onClick={() => onStatus(order.id, "ACCEPTED")}>Confirm</button><button type="button" className="admin-order-cancel" disabled={busy} onClick={() => onStatus(order.id, "CANCELLED")}>Cancel</button><button type="button" className="admin-order-reject" disabled={busy} onClick={() => onStatus(order.id, "REJECTED")}>Reject</button></div></div> : tab === "orders-confirmed" ? <div className="admin-order-confirmed-actions"><Status value={order.status}/>{order.fulfillments.some((fulfillment) => fulfillment.shipment && !["OUT_FOR_DELIVERY", "DELIVERED", "RETURNING", "RETURNED"].includes(fulfillment.shipment.status)) && <button type="button" className="admin-order-manage-delivery" disabled={busy} onClick={() => onConfirmForDelivery(order)}>Confirm for Delivery</button>}<button type="button" className="admin-order-delete" disabled={busy} onClick={() => onRemoveConfirmedOrder(order.id, order.orderNumber)}>Delete</button></div> : <><select className={`admin-status-select admin-order-status-${order.status.toLowerCase().replaceAll("_", "-")}`} value={order.status} disabled={busy || (order.status !== "PLACED" && order.status !== "PARTIALLY_ACCEPTED")} onChange={(event) => onStatus(order.id, event.target.value)}>{[order.status, ...(order.status === "PLACED" || order.status === "PARTIALLY_ACCEPTED" ? ["ACCEPTED", "CANCELLED", "REJECTED"] : [])].map((status) => <option key={status}>{status}</option>)}</select>{["ACCEPTED", "PARTIALLY_DISPATCHED", "DISPATCHED"].includes(order.status) && <button type="button" className="admin-order-manage-delivery" onClick={onOpenDelivery}>Manage delivery</button>}</>}</td><td><button type="button" className="admin-receipt-download" onClick={() => downloadOrderReceiptPdf({ orderNumber: order.orderNumber, confirmationCode: order.confirmationCode, status: order.status, createdAt: order.createdAt, paymentMethod: order.paymentMethod ?? null, paymentStatus: order.payments?.[0]?.status ?? null, deliveryName: order.deliveryName, deliveryPhone: order.deliveryPhone, deliveryAddress: order.deliveryAddress, deliveryArea: order.deliveryArea, deliveryDistrict: order.deliveryDistrict, deliveryState: order.deliveryState, deliveryPinCode: order.deliveryPinCode, subtotal: order.subtotal, discountTotal: order.discountTotal, taxTotal: order.taxTotal, deliveryFee: order.deliveryFee, total: order.total, lines: order.fulfillments.flatMap((fulfillment) => fulfillment.lines.map((line) => ({ name: line.productNameSnapshot, quantity: line.quantity, unitPrice: line.unitPriceSnapshot, total: line.lineTotal }))) })}>Download PDF</button></td></tr>)}</tbody></table>{!visibleOrders.length && <Empty>No orders match the selected status, dates or search.</Empty>}</div><div className="admin-orders-pagination"><span>Showing {total === 0 ? 0 : (page - 1) * 25 + 1}–{Math.min(page * 25, total)} of {total}</span><div><button type="button" disabled={page <= 1 || busy} onClick={() => onPageChange(page - 1)}>← Previous</button><b>Page {page} of {Math.max(1, Math.ceil(total / 25))}</b><button type="button" disabled={page >= Math.ceil(total / 25) || busy} onClick={() => onPageChange(page + 1)}>Next →</button></div></div></section>{selectedOrder && <OrderDetailsModal key={`${selectedOrder.id}-${selectedOrder.updatedAt}`} order={selectedOrder} busy={busy} onClose={() => setSelectedOrderId(null)} onStatus={onStatus} onReturnStatus={onReturnStatus} onSaveDeliveryAddress={onSaveDeliveryAddress}/>}</>;
}

function OrderDetailsModal({ order, busy, onClose, onStatus, onReturnStatus, onSaveDeliveryAddress }: { order: Order; busy: boolean; onClose: () => void; onStatus: (id: string, status: string) => void; onReturnStatus: (orderNumber: string, returnId: string, status: string) => void; onSaveDeliveryAddress: (id: string, value: OrderDeliveryUpdate) => void }) {
  const [delivery, setDelivery] = useState<OrderDeliveryUpdate>(() => ({ deliveryName: order.deliveryName, deliveryPhone: order.deliveryPhone, deliveryAddress: order.deliveryAddress ?? "", deliveryArea: order.deliveryArea, deliveryDistrict: order.deliveryDistrict, deliveryState: order.deliveryState ?? "", deliveryPinCode: order.deliveryPinCode }));
  const canChangeAddress = !order.fulfillments.some((item) => item.status === "DISPATCHED" || item.status === "DELIVERED" || (item.shipment && item.shipment.status !== "READY_FOR_PICKUP"));
  return <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="admin-product-modal admin-order-modal" role="dialog" aria-modal="true" aria-labelledby="order-detail-title"><header><div><span className="admin-eyebrow">ORDER DETAILS · {order.status.replaceAll("_", " ")}</span><h2 id="order-detail-title">{order.orderNumber}</h2></div><button aria-label="Close order details" onClick={onClose}>×</button></header><div className="admin-order-content">
    <div className="admin-order-summary"><article><small>RETAILER</small><b>{order.retailer.name}</b><span>Placed {new Date(order.createdAt).toLocaleString()}</span></article><article><small>APP CONFIRMATION CODE</small><b>{order.confirmationCode ?? "—"}</b><span>5-digit code from checkout</span></article><article><small>ORDER TOTAL</small><b>{formatRupees(Number(order.total))}</b><span>{order.paymentMethod ?? "Payment unspecified"} · {order.payments?.[0]?.status ?? "No payment"}</span></article><article><small>ORDER STATUS</small><select className="admin-status-select" value={order.status} disabled={busy || (order.status !== "PLACED" && order.status !== "PARTIALLY_ACCEPTED")} onChange={(event) => onStatus(order.id, event.target.value)}>{[order.status, ...(order.status === "PLACED" || order.status === "PARTIALLY_ACCEPTED" ? ["ACCEPTED", "CANCELLED", "REJECTED"] : [])].map((status) => <option key={status}>{status}</option>)}</select></article></div>
    <section className="admin-order-section"><div className="admin-order-section-heading"><div><b>Delivery address</b><small>Saved order address. Changes show in the retailer app and invoice.</small></div><span className={canChangeAddress ? "admin-order-editable" : "admin-order-locked"}>{canChangeAddress ? "Editable before dispatch" : "Already dispatched"}</span></div><form className="admin-form-fields admin-order-address-form" onSubmit={(event) => { event.preventDefault(); onSaveDeliveryAddress(order.id, delivery); }}><div className="admin-form-row"><label>Recipient name<input required maxLength={120} value={delivery.deliveryName} disabled={!canChangeAddress} onChange={(event) => setDelivery({ ...delivery, deliveryName: event.target.value })}/></label><label>Phone<input required type="tel" value={delivery.deliveryPhone} disabled={!canChangeAddress} onChange={(event) => setDelivery({ ...delivery, deliveryPhone: event.target.value })}/></label></div><label>Street address<input required minLength={8} maxLength={300} value={delivery.deliveryAddress} disabled={!canChangeAddress} onChange={(event) => setDelivery({ ...delivery, deliveryAddress: event.target.value })}/></label><div className="admin-form-row"><label>Area / village<input required maxLength={100} value={delivery.deliveryArea} disabled={!canChangeAddress} onChange={(event) => setDelivery({ ...delivery, deliveryArea: event.target.value })}/></label><label>District<input required maxLength={100} value={delivery.deliveryDistrict} disabled={!canChangeAddress} onChange={(event) => setDelivery({ ...delivery, deliveryDistrict: event.target.value })}/></label></div><div className="admin-form-row"><label>State<input maxLength={100} value={delivery.deliveryState} disabled={!canChangeAddress} onChange={(event) => setDelivery({ ...delivery, deliveryState: event.target.value })}/></label><label>PIN code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={delivery.deliveryPinCode} disabled={!canChangeAddress} onChange={(event) => setDelivery({ ...delivery, deliveryPinCode: event.target.value.replace(/\D/g, "").slice(0, 6) })}/></label></div><div className="admin-order-save-row">{!canChangeAddress && <small>Address edits are locked after carrier pickup.</small>}<button className="admin-primary" disabled={busy || !canChangeAddress}>Save delivery address</button></div></form></section>
    <section className="admin-order-section"><div className="admin-order-section-heading"><div><b>Order items and shipments</b><small>{order.fulfillments.length} shipment(s)</small></div></div>{order.fulfillments.map((group) => <article className="admin-order-fulfillment" key={group.id}><div className="admin-order-fulfillment-heading"><div><b>{group.source === "AGRI_ONE_STOCK" ? "Agri-One" : group.seller.name}</b><small>{group.fulfillmentNumber} · {group.source.replaceAll("_", " ")}</small></div><span>{group.shipment?.status?.replaceAll("_", " ") ?? group.status.replaceAll("_", " ")}{group.shipment?.trackingNumber ? ` · ${group.shipment.trackingNumber}` : ""}</span></div><div className="admin-order-lines">{group.lines.map((line) => <div key={line.id}><div><b>{line.productNameSnapshot}</b><small>{line.skuSnapshot} · {line.quantity} × {formatRupees(Number(line.unitPriceSnapshot))} · {line.sourceSnapshot.replaceAll("_", " ")}</small></div><strong>{formatRupees(Number(line.lineTotal))}</strong></div>)}</div><footer><span>Items {formatRupees(Number(group.subtotal))} · Tax {formatRupees(Number(group.taxTotal))}</span><b>Shipment total {formatRupees(Number(group.total))}</b></footer></article>)}</section>
    <section className="admin-order-section admin-order-bottom"><div><b>Order totals</b><span>Subtotal {formatRupees(Number(order.subtotal))}</span>{Number(order.discountTotal) > 0 && <span>Discount -{formatRupees(Number(order.discountTotal))}</span>}<span>Tax {formatRupees(Number(order.taxTotal))}</span><strong>Total {formatRupees(Number(order.total))}</strong></div><div><b>Payment records</b>{order.payments?.map((payment) => <span key={payment.id}>{payment.provider ?? order.paymentMethod ?? "Payment"} · {payment.status} · {formatRupees(Number(payment.amount))}</span>) ?? <span>No payment record</span>}</div></section>
    {order.returnRequests?.length ? <section className="admin-order-section"><div className="admin-order-section-heading"><div><b>Returns</b></div></div>{order.returnRequests.map((request) => <article className="admin-order-return" key={request.id}><div><b>{request.status}</b><span>{request.reason}</span>{request.reviewReason && <small>Admin note: {request.reviewReason}</small>}</div>{["REQUESTED", "APPROVED"].includes(request.status) && <div className="admin-actions">{request.status === "REQUESTED" && <><button className="admin-approve" disabled={busy} onClick={() => onReturnStatus(order.orderNumber, request.id, "APPROVED")}>Approve</button><button className="admin-danger" disabled={busy} onClick={() => onReturnStatus(order.orderNumber, request.id, "REJECTED")}>Reject</button></>}{request.status === "APPROVED" && <button className="admin-approve" disabled={busy} onClick={() => onReturnStatus(order.orderNumber, request.id, "COMPLETED")}>Complete return</button>}</div>}</article>)}</section> : null}
    </div></section></div>;
}


function AllAccountsPanel({ accounts, search, onSearch, onAccountStatus, onAdminPermissions, onSupplierPermissions, canAssignPermissions, onOpenAccount, busy }: {
  accounts: Account[];
  search: string;
  onSearch: (value: string) => void;
  onAccountStatus: (id: string, status: "ACTIVE" | "DISABLED") => void;
  onAdminPermissions: (id: string, permissions: string[]) => Promise<boolean>;
  onSupplierPermissions: (id: string, permissions: string[]) => Promise<boolean>;
  canAssignPermissions: boolean;
  onOpenAccount: (id: string) => void;
  busy: boolean;
}) {
  return <section className="admin-panel">
    <PanelTitle title="All platform accounts" caption="Search users and manage Admin or Supplier access module by module." />
    <div className="admin-toolbar"><label>? <input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search name, email, role, business?" /></label><span>{accounts.length} accounts loaded</span></div>
    <div className="admin-table-scroll"><table><thead><tr><th>User</th><th>Role</th><th>Business</th><th>Joined</th><th>Account</th><th>Module access</th></tr></thead><tbody>
      {accounts.map((account) => <tr key={account.id}>
        <td><b>{account.name}</b><small className="admin-table-sub">{account.username ? "Login ID: " + account.username + " ? " : ""}{account.email}{account.phone ? " ? " + account.phone : ""}</small></td>
        <td>{account.role}{account.isSuperAdmin ? <small className="admin-table-sub">Super Admin</small> : null}</td>
        <td>{account.organization?.name ?? "?"}</td>
        <td>{new Date(account.createdAt).toLocaleDateString()}</td>
        <td><Status value={account.status} /></td>
        <td><div className="admin-actions"><button className="admin-secondary" disabled={busy} onClick={() => onOpenAccount(account.id)}>View</button><button className={account.status === "ACTIVE" ? "admin-danger" : "admin-approve"} disabled={busy || account.isSuperAdmin} onClick={() => onAccountStatus(account.id, account.status === "ACTIVE" ? "DISABLED" : "ACTIVE")}>{account.status === "ACTIVE" ? "Disable" : "Enable"}</button>{canAssignPermissions && (account.role === "SUPPLIER" || account.role === "ADMIN") && <AdminPermissionEditor account={account} busy={busy} onSave={account.role === "SUPPLIER" ? onSupplierPermissions : onAdminPermissions} />}</div></td>
      </tr>)}
    </tbody></table>{!accounts.length && <Empty>No user accounts match this search.</Empty>}</div>
  </section>;
}

function ReportsPanel({ view, reports, businessDashboard, purchases }: { view: Tab; reports: AdminReports; businessDashboard: BusinessDashboard | null; purchases: PurchaseOrder[] }) {
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const sales = businessDashboard?.monthlySales ?? [];
  const highestMonth = Math.max(1, ...sales.map((row) => row.total));
  const metrics = [
    { label: "Delivered sales", value: formatRupees(reports.orderValues.revenue), detail: "Revenue from completed deliveries", symbol: "₹", tone: "green" },
    { label: "Delivered orders", value: String(reports.orderValues.count), detail: "Orders marked as delivered", symbol: "↗", tone: "blue" },
    { label: "Retailer due", value: formatRupees(businessDashboard?.retailerDue ?? 0), detail: "Outstanding retailer balance", symbol: "↘", tone: "amber" },
    { label: "Supplier due", value: formatRupees(businessDashboard?.supplierDue ?? 0), detail: "Outstanding supplier balance", symbol: "↗", tone: "red" },
    { label: "Cash & bank", value: formatRupees(businessDashboard?.cashAndBank ?? 0), detail: "Current business balance", symbol: "₹", tone: "teal" },
    { label: "Low stock offers", value: String(reports.inventory.lowStockOffers), detail: "Offers below minimum quantity", symbol: "!", tone: "violet" },
  ];
  const downloadPdf = () => {
    setPdfBusy(true);
    setPdfError("");
    try { downloadAdminReportPdf(reports, businessDashboard); }
    catch (cause) { setPdfError(cause instanceof Error ? cause.message : "Could not create the PDF report."); }
    finally { setPdfBusy(false); }
  };
  if (view === "report-orders") return <ReportBreakdown title="Orders by status" rows={reports.orders.map((row) => ({ label: row.status, value: row._count._all }))}/>;
  if (view === "report-products") return <ReportBreakdown title="Products by status" rows={reports.products.map((row) => ({ label: row.status, value: row._count._all }))}/>;
  if (view === "report-retailers") return <ReportBreakdown title="Retailer accounts" rows={reports.users.filter((row) => row.role === "RETAILER").map((row) => ({ label: "Retailers", value: row._count._all }))}/>;
  if (view === "report-purchases") return purchases.length ? <ReportBreakdown title="Purchase orders by status" rows={[...new Set(purchases.map((purchase) => purchase.status))].map((status) => ({ label: status, value: purchases.filter((purchase) => purchase.status === status).length, detail: formatRupees(purchases.filter((purchase) => purchase.status === status).reduce((total, purchase) => total + Number(purchase.total), 0)) }))}/> : <section className="admin-panel"><PanelTitle title="Purchase Reports" caption="Supplier purchase orders and received stock"/><Empty>No purchase report records are available for this account.</Empty></section>;
  if (view === "report-finance") return <ReportBreakdown title="Finance Reports" rows={[
    { label: "Retailer collections", value: businessDashboard?.collections ?? 0, detail: formatRupees(businessDashboard?.collections ?? 0) },
    { label: "Supplier payments", value: businessDashboard?.supplierPayments ?? 0, detail: formatRupees(businessDashboard?.supplierPayments ?? 0) },
    { label: "Business expenses", value: businessDashboard?.expenses ?? 0, detail: formatRupees(businessDashboard?.expenses ?? 0) },
    { label: "Cash and bank", value: businessDashboard?.cashAndBank ?? 0, detail: formatRupees(businessDashboard?.cashAndBank ?? 0) },
  ]}/>;
  if (view === "report-delivery") return <ReportBreakdown title="Delivery Reports" rows={(businessDashboard?.deliveryStatus ?? []).map((row) => ({ label: row.status, value: row._count._all }))}/>;
  if (view === "report-gst") return <ReportBreakdown title="GST Reports" rows={reports.taxTotals.map((row) => ({ label: row.status.replaceAll("_", " "), value: row._count._all, detail: formatRupees(Number(row._sum.taxTotal ?? 0)) }))}/>;
  if (view === "report-exports") return <ReportExportPanel reports={reports} businessDashboard={businessDashboard} purchases={purchases} onDownloadPdf={downloadPdf} pdfBusy={pdfBusy} pdfError={pdfError}/>;
  if (view === "report-inventory") return <section className="admin-panel"><PanelTitle title="Inventory summary" caption="Shared offers and available units"/><div className="admin-list-row"><b>Stock on hand</b><strong>{reports.inventory.unitsOnHand.toLocaleString()}</strong></div><div className="admin-list-row"><b>Product offers</b><strong>{reports.inventory.offers.toLocaleString()}</strong></div><div className="admin-list-row"><b>Low stock offers</b><strong>{reports.inventory.lowStockOffers.toLocaleString()}</strong></div></section>;
  return <>
    <div className="admin-stat-grid admin-report-stats">{metrics.map((metric) => <article className={`admin-stat admin-report-stat report-tone-${metric.tone}`} key={metric.label}><span aria-hidden="true">{metric.symbol}</span><div><small>{metric.label}</small><strong>{metric.value}</strong><em>{metric.detail}</em></div></article>)}</div>
    <section className="admin-panel admin-spaced admin-report-chart-panel"><div className="admin-report-panel-heading"><PanelTitle title="Monthly sales trend" caption="Completed deliveries, with completed returns excluded"/><button className="admin-primary admin-report-download" onClick={downloadPdf} disabled={pdfBusy}>{pdfBusy ? "Preparing PDF…" : "Download report PDF"}</button></div>{pdfError && <div className="admin-error" role="alert">{pdfError}</div>}<div className="admin-sales-chart">{sales.length ? sales.map((row) => <div className="admin-sales-month" key={row.month}><div className="admin-sales-bar-wrap" title={`${formatRupees(row.total)} · ${row.orders} orders`}><span style={{ height: `${Math.max(4, row.total / highestMonth * 100)}%` }}/></div><b>{formatRupees(row.total)}</b><small>{new Date(`${row.month}-01T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "2-digit" })}</small></div>) : <div className="admin-report-empty-state" role="status"><span aria-hidden="true">↗</span><div><b>No monthly sales data yet</b><p>Completed deliveries will appear in this chart automatically.</p></div></div>}</div></section>
  </>;
}

function ReportExportPanel({ reports, businessDashboard, purchases, onDownloadPdf, pdfBusy, pdfError }: { reports: AdminReports; businessDashboard: BusinessDashboard | null; purchases: PurchaseOrder[]; onDownloadPdf: () => void; pdfBusy: boolean; pdfError: string }) {
  const downloadExcel = () => {
    const csvCell = (value: unknown) => { const text = String(value ?? ""); const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text; return `"${safe.replace(/"/g, '""')}"`; };
    const rows: unknown[][] = [
      ["Report", "Metric", "Value"],
      ...(businessDashboard?.monthlySales.map((row) => ["Sales", row.month, `${row.total} (${row.orders} orders)`]) ?? []),
      ...reports.orders.map((row) => ["Orders", row.status, row._count._all]),
      ...reports.products.map((row) => ["Products", row.status, row._count._all]),
      ...reports.users.map((row) => ["Users", row.role, row._count._all]),
      ...reports.paymentTotals.map((row) => ["Payments", row.status, `${row._count._all}; ${formatRupees(Number(row._sum.amount ?? 0))}`]),
      ...purchases.map((row) => ["Purchases", row.orderNumber, `${row.status}; ${formatRupees(Number(row.total))}`]),
      ["Inventory", "Offers", reports.inventory.offers],
      ["Inventory", "Units on hand", reports.inventory.unitsOnHand],
      ["Finance", "Collections", formatRupees(businessDashboard?.collections ?? 0)],
      ["Finance", "Expenses", formatRupees(businessDashboard?.expenses ?? 0)],
      ["Finance", "Cash and bank", formatRupees(businessDashboard?.cashAndBank ?? 0)],
    ];
    const blob = new Blob([`\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = `agri-one-reports-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className="admin-panel"><PanelTitle title="Export Reports (PDF / Excel)" caption="Download the available report summaries."/><div className="admin-split-actions"><button type="button" className="admin-primary" onClick={onDownloadPdf} disabled={pdfBusy}>{pdfBusy ? "Preparing PDF…" : "Download PDF"}</button><button type="button" className="admin-secondary" onClick={downloadExcel}>Download Excel-compatible CSV</button></div>{pdfError && <div className="admin-error" role="alert">{pdfError}</div>}<small className="inventory-history-footnote">The spreadsheet export is a CSV file that opens in Excel. Purchase rows depend on your account&apos;s purchasing access.</small></section>;
}

function ReportBreakdown({ title, rows }: { title: string; rows: { label: string; value: number; detail?: string }[] }) {
  const highest = Math.max(1, ...rows.map((row) => row.value));
  return <section className="admin-panel"><PanelTitle title={title} caption="Current totals"/>{rows.length ? <div className="admin-report-rows">{rows.map((row) => <div className="admin-report-row" key={row.label}><div><b>{row.label.replaceAll("_", " ")}</b><span>{row.detail ?? row.value.toLocaleString()}</span></div><div className="admin-report-track"><span style={{ width: `${Math.max(3, row.value / highest * 100)}%` }}/></div></div>)}</div> : <Empty>No records to report.</Empty>}</section>;
}

function AccountDetailDialog({ detail, onClose, onReviewDocument, onReviewCertificate, onDownloadDocument }: { detail: AccountDetail; onClose: () => void; onReviewDocument: (id: string, status: string) => void; onReviewCertificate: (id: string, status: string) => void; onDownloadDocument: (id: string) => void }) {
  const org = detail.organization;
  return <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, zIndex: 100, display: "grid", placeItems: "center", padding: 16, background: "rgba(15,24,18,.55)" }}><section role="dialog" aria-modal="true" aria-label={`${detail.name} account details`} style={{ width: "min(920px, 100%)", maxHeight: "90vh", overflow: "auto", padding: 22, borderRadius: 16, background: "#fff", color: "#17231c" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}><div><h2 style={{ margin: 0 }}>{detail.name}</h2><p style={{ margin: "6px 0", color: "#66736b" }}>{detail.email} · {detail.role} · {detail.status}</p><p style={{ margin: 0, color: "#66736b" }}>{org?.name ?? "No business linked"} {org ? `· ${org.verificationStatus}` : ""}</p></div><button className="admin-secondary" onClick={onClose}>Close</button></header>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(250px,1fr))", gap: 14, marginTop: 18 }}>
      <AccountDetailSection title="Account"><DetailLine label="Phone" value={detail.phone}/><DetailLine label="Email verified" value={detail.emailVerifiedAt ? new Date(detail.emailVerifiedAt).toLocaleString() : "No"}/><DetailLine label="Phone verified" value={detail.phoneVerifiedAt ? new Date(detail.phoneVerifiedAt).toLocaleString() : "No"}/><DetailLine label="Created" value={new Date(detail.createdAt).toLocaleString()}/></AccountDetailSection>
      <AccountDetailSection title="Retailer KYC details"><DetailLine label="Shop name" value={org?.name}/><DetailLine label="GST number" value={org?.gstin}/><DetailLine label="License number" value={org?.businessLicenseNumber}/><DetailLine label="KYC decision" value={org?.verificationStatus}/><DetailLine label="Review note" value={org?.verificationReason}/><DetailLine label="Shop location" value={[org?.shopNumber, org?.shopArea, org?.shopLandmark, org?.shopCity, org?.shopDistrict, org?.shopState, org?.shopPinCode].filter(Boolean).join(", ")}/></AccountDetailSection>
      <AccountDetailSection title="Money & ledger"><DetailLine label="Balance" value={org?.wallet ? formatRupees(Number(org.wallet.balance)) : "No wallet"}/><DetailLine label="Coins" value={org?.wallet?.coinBalance}/>{org?.wallet?.transactions.slice(0, 12).map((item) => <DetailLine key={item.id} label={`${item.type} · ${new Date(item.createdAt).toLocaleDateString()}`} value={`${formatRupees(Number(item.amount))} · ${item.description}`}/>)}</AccountDetailSection>
      <AccountDetailSection title="Delivery addresses">{org?.deliveryAddresses.length ? org.deliveryAddresses.map((item) => <DetailLine key={item.id} label={item.shopName} value={`${item.phone} · ${item.area}, ${item.district} ${item.pinCode}`}/>) : <DetailLine label="Addresses" value="None saved"/>}</AccountDetailSection>
      <AccountDetailSection title="Supporting ID & license">{org?.kycDocuments.length ? org.kycDocuments.map((doc) => <div key={doc.id} style={{ padding: "8px 0", borderBottom: "1px solid #edf0ed" }}><b>{doc.documentType} · {doc.reviewStatus}</b><div style={{ color: "#66736b", fontSize: 12 }}>{doc.originalName}{doc.reviewReason ? ` · ${doc.reviewReason}` : ""}</div><button className="admin-secondary" onClick={() => onDownloadDocument(doc.id)}>Download file</button>{doc.reviewStatus !== "APPROVED" && <><button className="admin-approve" onClick={() => onReviewDocument(doc.id, "APPROVED")}>Approve</button><button className="admin-danger" onClick={() => onReviewDocument(doc.id, "NEEDS_CORRECTION")}>Request correction</button></>}</div>) : <DetailLine label="Documents" value="None submitted"/>}</AccountDetailSection>
      <AccountDetailSection title="Principal certificates">{org?.certificateApplications.length ? org.certificateApplications.map((item) => <div key={item.id} style={{ padding: "8px 0", borderBottom: "1px solid #edf0ed" }}><b>{item.certificate} · {item.status}</b><div style={{ color: "#66736b", fontSize: 12 }}>{item.purpose || "No purpose provided"}{item.reviewReason ? ` · ${item.reviewReason}` : ""}</div>{item.status === "PENDING" && <><button className="admin-approve" onClick={() => onReviewCertificate(item.id, "APPROVED")}>Approve</button><button className="admin-danger" onClick={() => onReviewCertificate(item.id, "NEEDS_CORRECTION")}>Request correction</button></>}</div>) : <DetailLine label="Applications" value="None"/>}</AccountDetailSection>
    </div>
    <AccountDetailSection title={`My orders (${org?.retailerOrders.length ?? 0} latest)`}>{org?.retailerOrders.length ? org.retailerOrders.map((order) => <DetailLine key={order.id} label={`${order.orderNumber} · ${order.status} · ${new Date(order.createdAt).toLocaleDateString()}`} value={`${formatRupees(Number(order.total))} · ${order.fulfillments.flatMap((f) => f.lines).map((line) => `${line.productNameSnapshot} ×${line.quantity}`).join(", ")}${order.returnRequests.length ? ` · Returns: ${order.returnRequests.map((r) => r.status).join(", ")}` : ""}`}/>) : <DetailLine label="Orders" value="None"/>}</AccountDetailSection>
  </section></div>;
}
function AccountDetailSection({ title, children }: { title: string; children: ReactNode }) { return <section style={{ marginTop: 14, padding: 14, border: "1px solid #e5eae6", borderRadius: 12 }}><h3 style={{ margin: "0 0 8px", fontSize: 15 }}>{title}</h3>{children}</section>; }
function DetailLine({ label, value }: { label: string; value: unknown }) { return <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "5px 0", borderBottom: "1px solid #edf0ed", fontSize: 12 }}><b>{label}</b><span style={{ textAlign: "right", overflowWrap: "anywhere", color: "#526157" }}>{value === null || value === undefined || value === "" ? "”" : String(value)}</span></div>; }

function CatalogPanel({ categories, brands, newCategory, newBrand, setNewCategory, setNewBrand, addNamed, onDeleteCategory, onDeleteBrand, onSaveBrand, busy }: { categories: Named[]; brands: Named[]; newCategory: string; newBrand: string; setNewCategory: (value: string) => void; setNewBrand: (value: string) => void; addNamed: (kind: "categories" | "brands", name: string, clear: () => void) => void; onDeleteCategory: (category: Named) => void; onDeleteBrand: (brand: Named) => void; onSaveBrand: (id: string, details: { name: string; description: string; imageUrl: string }, file?: File) => void; busy: boolean }) {
  return <div className="admin-catalog-layout"><section className="admin-panel"><PanelTitle title="Categories"/><form className="admin-add-inline" onSubmit={(event) => { event.preventDefault(); if (newCategory.trim()) addNamed("categories", newCategory.trim(), () => setNewCategory("")); }}><input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="New category name"/><button className="admin-primary">+ Add</button></form>{categories.map((item) => <div className="admin-catalog-row" key={item.id}><span className="admin-category-mark">{item.name.slice(0, 1).toUpperCase()}</span><b>{item.name}</b><small>{item._count?.products ?? 0} products</small><button type="button" className="admin-danger admin-catalog-delete" disabled={busy} aria-label={`Delete ${item.name} category`} onClick={() => onDeleteCategory(item)}>Delete</button></div>)}{categories.length === 0 && <Empty>No categories yet. Add one above.</Empty>}</section><section className="admin-panel admin-brand-management"><PanelTitle title="Brand identity"/><form className="admin-add-inline" onSubmit={(event) => { event.preventDefault(); if (newBrand.trim()) addNamed("brands", newBrand.trim(), () => setNewBrand("")); }}><input value={newBrand} onChange={(event) => setNewBrand(event.target.value)} placeholder="Add a new brand name"/><button className="admin-primary">+ Add brand</button></form>{brands.length ? <div className="admin-brand-editor-list">{brands.map((brand) => <BrandEditor key={brand.id + "-" + brand.name + "-" + (brand.imageUrl ?? "") + "-" + (brand.description ?? "")} brand={brand} busy={busy} onSave={onSaveBrand} onDelete={onDeleteBrand}/>)}</div> : <Empty>Add a brand to create its homepage card.</Empty>}</section></div>;
}

function BrandEditor({ brand, busy, onSave, onDelete }: { brand: Named; busy: boolean; onSave: (id: string, details: { name: string; description: string; imageUrl: string }, file?: File) => void; onDelete: (brand: Named) => void }) {
  const [name, setName] = useState(brand.name);
  const [description, setDescription] = useState(brand.description ?? "");
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const imageUrl = preview || (brand.imageUrl ? (brand.imageUrl.startsWith("http") ? brand.imageUrl : API_ORIGIN() + brand.imageUrl) : "");
  return <form className="admin-brand-editor" onSubmit={(event) => { event.preventDefault(); onSave(brand.id, { name: name.trim(), description: description.trim(), imageUrl: brand.imageUrl ?? "" }, file); }}><div className="admin-brand-editor-image">{imageUrl ? <Image src={imageUrl} alt={name + " logo preview"} width={88} height={88} unoptimized/> : <b>{name.slice(0, 1).toUpperCase()}</b>}</div><div className="admin-brand-editor-fields"><div className="admin-brand-editor-row"><label>Brand name<input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)}/></label><label>Brand description<input maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Short description for shoppers"/></label></div><div className="admin-brand-editor-actions"><label className="admin-home-card-picker">{file ? "Change selected logo" : "Choose logo image"}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => { const selected = event.currentTarget.files?.[0]; if (!selected) return; if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(selected.type) || selected.size > 5 * 1024 * 1024) { setError("Choose a JPG, PNG, WebP, or AVIF image under 5 MB"); return; } setError(""); setFile(selected); setPreview(URL.createObjectURL(selected)); }}/></label><button className="admin-primary" disabled={busy}>{busy ? "Saving..." : "Save brand"}</button><button type="button" className="admin-danger" disabled={busy} onClick={() => onDelete(brand)}>Delete brand</button>{file && <small>{file.name}</small>}</div>{error && <small className="admin-brand-error">{error}</small>}</div></form>;
}

function ProductEditor({ form, setForm, categories, brands, editing, imageFiles, busy, onImage, onRemoveImageFile, onRemoveSavedImage, onAddRecord, onClose, onSubmit }: { form: ProductForm; setForm: (value: ProductForm) => void; categories: Named[]; brands: Named[]; editing: AdminProduct | null; imageFiles: File[]; busy: boolean; onImage: (event: ChangeEvent<HTMLInputElement>) => void; onRemoveImageFile: (index: number) => void; onRemoveSavedImage: (index: number) => void; onAddRecord: (kind: "categories" | "brands", name: string) => Promise<Named | null>; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const change = <K extends keyof ProductForm,>(key: K, value: ProductForm[K]) => setForm({ ...form, [key]: value });
  const changeVariant = (index: number, values: Partial<ProductVariantForm>) => {
    const variants = form.variants.map((variant, position) => position === index ? { ...variant, ...values } : variant);
    const first = variants[0];
    setForm({ ...form, variants, ...(index === 0 && first ? { packSize: first.packSize, unit: first.unit, sellerSku: first.sellerSku, price: first.price, mrp: first.mrp, minimumOrderQuantity: first.minimumOrderQuantity, stockOnHand: first.stockOnHand } : {}) });
  };
  const addVariant = () => setForm({ ...form, variants: [...form.variants, { packSize: "", unit: "", imageUrl: "", piecesPerCase: "", sellerSku: newSellerSku(), price: "", mrp: "", minimumOrderQuantity: "1", stockOnHand: "0" }] });
  const removeVariant = (index: number) => {
    if (form.variants.length <= 1) return;
    const variants = form.variants.filter((_, position) => position !== index);
    const first = variants[0];
    setForm({ ...form, variants, packSize: first.packSize, unit: first.unit, sellerSku: first.sellerSku, price: first.price, mrp: first.mrp, minimumOrderQuantity: first.minimumOrderQuantity, stockOnHand: first.stockOnHand });
  };
  const [addingCategory, setAddingCategory] = useState(false);
  const [addingBrand, setAddingBrand] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newBrandName, setNewBrandName] = useState("");
  const imagePreviews = useMemo(() => imageFiles.map((file) => ({ file, url: URL.createObjectURL(file) })), [imageFiles]);
  useEffect(() => () => imagePreviews.forEach((image) => URL.revokeObjectURL(image.url)), [imagePreviews]);
  const addOption = async (kind: "categories" | "brands") => {
    const name = (kind === "categories" ? newCategoryName : newBrandName).trim();
    if (!name) return;
    const item = await onAddRecord(kind, name);
    if (!item) return;
    if (kind === "categories") { change("categoryId", item.id); setNewCategoryName(""); setAddingCategory(false); }
    else { change("brandId", item.id); setNewBrandName(""); setAddingBrand(false); }
  };

  return <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="admin-product-modal" role="dialog" aria-modal="true" aria-labelledby="admin-product-title">
      <header>
        <div>

          <h2 id="admin-product-title">{editing ? "Edit product" : "Add product"}</h2>

        </div>
        <button type="button" onClick={onClose} aria-label="Close">&#x2715;</button>
      </header>
      <form onSubmit={onSubmit}>
        <div className="admin-form-layout">
          <aside className="admin-image-upload">
            <div className="admin-product-photo-heading"><b>Product photos</b><span>{form.images.length + imageFiles.length}/8</span></div>
            <div className="admin-product-image-gallery">{form.images.map((image, index) => <figure key={`${image}-${index}`}><Image unoptimized width={640} height={480} src={image.startsWith("http") ? image : `${API_ORIGIN()}${image}`} alt={`Product image ${index + 1}`}/><button type="button" aria-label={`Remove image ${index + 1}`} onClick={() => onRemoveSavedImage(index)}>×</button></figure>)}{imagePreviews.map((preview, index) => <figure key={`${preview.file.name}-${index}`}><Image unoptimized width={640} height={480} src={preview.url} alt={`New product image ${index + 1}`}/><button type="button" aria-label={`Remove new image ${index + 1}`} onClick={() => onRemoveImageFile(index)}>×</button></figure>)}{!form.images.length && !imagePreviews.length && <span className="admin-product-gallery-empty"><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="8" width="36" height="32" rx="5"/><circle cx="18" cy="19" r="3"/><path d="m9 35 10-10 7 7 5-5 8 8"/></svg><strong>No photos added</strong></span>}</div>
            <label className="admin-secondary"><svg className="admin-product-photo-pick-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v5h14v-5"/></svg><span>Choose photos</span><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={onImage}/></label>
            <small>JPG, PNG, WebP or AVIF · Up to 8 · 5 MB each</small>
          </aside>
          <div className="admin-form-fields admin-product-fields">
            <div className="admin-product-section-heading"><h3>Product information</h3></div>
            <label>Product name *<input required maxLength={160} value={form.name} onChange={(event) => change("name", event.target.value)} placeholder="e.g. Premium NPK Fertilizer"/></label>
            <div className="admin-form-row admin-product-catalog-row">
              <div className="admin-product-catalog-field">
                <div className="admin-product-select-line"><label>Product category *<select required value={form.categoryId} onChange={(event) => change("categoryId", event.target.value)}><option value="">Select a category</option>{categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><button type="button" className="admin-secondary admin-product-add-toggle" disabled={busy} onClick={() => setAddingCategory((value) => !value)}>{addingCategory ? "Cancel" : "+ Add"}</button></div>
                {addingCategory && <div className="admin-product-quick-add"><input autoFocus maxLength={100} value={newCategoryName} onChange={(event) => setNewCategoryName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void addOption("categories"); } }} placeholder="New category name" aria-label="New category name"/><button type="button" className="admin-primary" disabled={busy || !newCategoryName.trim()} onClick={() => void addOption("categories")}>{busy ? "Saving..." : "Save"}</button></div>}
              </div>
              <div className="admin-product-catalog-field">
                <div className="admin-product-select-line"><label>Brand<select value={form.brandId} onChange={(event) => change("brandId", event.target.value)}><option value="">No brand</option>{brands.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><button type="button" className="admin-secondary admin-product-add-toggle" disabled={busy} onClick={() => setAddingBrand((value) => !value)}>{addingBrand ? "Cancel" : "+ Add"}</button></div>
                {addingBrand && <div className="admin-product-quick-add"><input autoFocus maxLength={100} value={newBrandName} onChange={(event) => setNewBrandName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void addOption("brands"); } }} placeholder="New brand name" aria-label="New brand name"/><button type="button" className="admin-primary" disabled={busy || !newBrandName.trim()} onClick={() => void addOption("brands")}>{busy ? "Saving..." : "Save"}</button></div>}
              </div>
            </div>
            <div className="admin-product-section-heading admin-product-section-spaced"><h3>Pack options</h3><button type="button" className="admin-secondary" onClick={addVariant}>+ Add size</button></div>
            {form.variants.map((variant, index) => <section className="admin-panel" style={{ padding: 14, marginBottom: 12 }} key={variant.id ?? variant.sellerSku}>
              <div className="admin-product-section-heading"><div><h4 style={{ margin: 0 }}>Size option {index + 1}</h4></div>{form.variants.length > 1 && <button type="button" className="admin-danger" onClick={() => removeVariant(index)}>Remove size</button>}</div>
              <div className="admin-form-row admin-product-pack-row"><label>Pack size *<input required maxLength={80} value={variant.packSize} onChange={(event) => changeVariant(index, { packSize: event.target.value, unit: "" })} placeholder="e.g. 200 Gm"/></label><label>Units per box (optional)<input type="number" min="1" step="1" value={variant.piecesPerCase} onChange={(event) => changeVariant(index, { piecesPerCase: event.target.value })} placeholder="e.g. 40"/></label></div>
              <label>Pack image<select value={variant.imageUrl} onChange={(event) => changeVariant(index, { imageUrl: event.target.value })}><option value="">Use main product photo</option>{variant.imageUrl && !form.images.includes(variant.imageUrl) && !variant.imageUrl.startsWith("__pending_") && <option value={variant.imageUrl}>Saved pack photo</option>}{form.images.map((image, imageIndex) => <option key={`${image}-${imageIndex}`} value={image}>Product photo {imageIndex + 1}</option>)}{imagePreviews.map((preview, imageIndex) => <option key={`${preview.file.name}-${imageIndex}`} value={`__pending_${imageIndex}`}>New photo {imageIndex + 1}</option>)}</select></label>
              <div className="admin-form-row admin-product-price-stock"><label>Selling price (INR) *<input required type="number" min="0" step="0.01" value={variant.price} onChange={(event) => changeVariant(index, { price: event.target.value, ...(!variant.mrp ? { mrp: event.target.value } : {}) })} placeholder="0.00"/></label><label>MRP (INR)<input type="number" min="0" step="0.01" value={variant.mrp} onChange={(event) => changeVariant(index, { mrp: event.target.value })} placeholder="Same as selling price"/></label><label>Offer (%)<input type="number" min="0" max="99.99" step="0.01" value={variant.price && Number(variant.mrp) > Number(variant.price) ? String(Math.round((1 - Number(variant.price) / Number(variant.mrp)) * 100)) : ""} onChange={(event) => { const raw = event.target.value; const discount = Number(raw); const sellingPrice = Number(variant.price); if (!raw) changeVariant(index, { mrp: variant.price }); else if (sellingPrice > 0 && discount >= 0 && discount < 100) changeVariant(index, { mrp: (sellingPrice / (1 - discount / 100)).toFixed(2) }); }}/></label><label>Stock (packs) *<input required type="number" min="0" value={variant.stockOnHand} onChange={(event) => changeVariant(index, { stockOnHand: event.target.value })} placeholder="Available packs"/></label></div>
              <div className="admin-form-row"><label>Minimum order (packs) *<input required type="number" min="1" value={variant.minimumOrderQuantity} onChange={(event) => changeVariant(index, { minimumOrderQuantity: event.target.value })}/></label><label>SKU / product code *<input required maxLength={80} value={variant.sellerSku} onChange={(event) => changeVariant(index, { sellerSku: event.target.value })} placeholder="e.g. BRAND-200GM"/></label></div>
              <div className="admin-product-stock-action"><button type="button" className="admin-danger" disabled={Number(variant.stockOnHand) === 0} onClick={() => changeVariant(index, { stockOnHand: "0" })}>Mark this size unavailable</button></div>
            </section>)}

          </div>
        </div>
        <footer><button type="button" className="admin-secondary" onClick={onClose}>Cancel</button><button type="submit" className="admin-primary" disabled={busy}>{busy ? "Uploading and saving..." : editing ? "Save product" : "Create product"}</button></footer>
      </form>
    </section>
  </div>;
}
function ProductThumb({ image, name }: { image: string | null; name: string }) {
  const source = image ? (image.startsWith("http://") || image.startsWith("https://") ? image : `${API_ORIGIN()}${image}`) : "";
  return <span className="admin-product-thumb">{source ? <Image src={source} alt="" fill unoptimized/> : <b>{name.slice(0, 1)}</b>}</span>;
}
function StockAdjustmentEditor({ busy, onSave }: { busy: boolean; onSave: (value: { quantityDelta: number; reason: string; batchNumber?: string; expiresAt?: string }) => void }) {
  const [quantityDelta, setQuantityDelta] = useState("1");
  const [reason, setReason] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  return <details className="admin-stock-adjust"><summary>Adjust stock</summary><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); onSave({ quantityDelta: Number(quantityDelta), reason: reason.trim(), batchNumber: batchNumber.trim() || undefined, expiresAt: expiresAt || undefined }); setReason(""); }}><label>Quantity change<input required type="number" step="1" value={quantityDelta} onChange={(event) => setQuantityDelta(event.target.value)}/></label><label>Reason<input required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)}/></label><label>Batch number<input maxLength={100} value={batchNumber} onChange={(event) => setBatchNumber(event.target.value)}/></label><label>Expiry date<input type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)}/></label><button className="admin-primary" disabled={busy || !reason.trim()}>Save adjustment</button></form></details>;
}

function PurchasesPanel({ orders, suppliers, products, busy, onCreate, onApprove, onReceive }: { orders: PurchaseOrder[]; suppliers: Organization[]; products: AdminProduct[]; busy: boolean; onCreate: (value: { supplierOrganizationId: string; note: string; lines: { productId: string; quantity: number; unitCost: number }[] }) => void; onApprove: (id: string) => void; onReceive: (id: string, lines: { lineId: string; quantity: number }[]) => void }) {
  const [supplierId, setSupplierId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<{ productId: string; quantity: number; unitCost: number }[]>([]);
  const addLine = () => {
    if (!productId || Number(quantity) < 1 || Number(unitCost) < 0 || lines.some((line) => line.productId === productId)) return;
    setLines((current) => [...current, { productId, quantity: Number(quantity), unitCost: Number(unitCost) }]);
    setProductId(""); setQuantity("1"); setUnitCost("");
  };
  return <>
    <section className="admin-panel"><PanelTitle title="Create purchase order" caption="Draft the supplier order, approve it, then receive stock in one or more audited receipts."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); if (!supplierId || !lines.length) return; onCreate({ supplierOrganizationId: supplierId, note: note.trim(), lines }); setLines([]); setNote(""); }}>
      <label>Approved supplier<select required value={supplierId} onChange={(event) => setSupplierId(event.target.value)}><option value="">Select supplier</option>{suppliers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <div className="admin-form-row"><label>Product<select value={productId} onChange={(event) => setProductId(event.target.value)}><option value="">Select product</option>{products.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.packSize}</option>)}</select></label><label>Quantity<input type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)}/></label><label>Unit cost<input type="number" min="0" step="0.01" value={unitCost} onChange={(event) => setUnitCost(event.target.value)}/></label><button type="button" className="admin-secondary" onClick={addLine} disabled={!productId || !unitCost}>Add line</button></div>
      {lines.length > 0 && <div className="admin-table-scroll"><table><thead><tr><th>Product</th><th>Quantity</th><th>Cost / unit</th><th>Total</th><th></th></tr></thead><tbody>{lines.map((line) => { const product = products.find((item) => item.id === line.productId); return <tr key={line.productId}><td>{product?.name}</td><td>{line.quantity}</td><td>{formatRupees(line.unitCost)}</td><td>{formatRupees(line.quantity * line.unitCost)}</td><td><button type="button" className="admin-danger" onClick={() => setLines((current) => current.filter((item) => item.productId !== line.productId))}>Remove</button></td></tr>; })}</tbody></table></div>}
      <label>Purchase note<input maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional terms or supplier reference"/></label><button className="admin-primary" disabled={busy || !supplierId || !lines.length}>Save purchase draft</button>
    </form></section>
    <section className="admin-panel admin-spaced"><PanelTitle title="Purchase orders" caption={`${orders.length} orders · receipt quantities update Agri-One inventory and supplier due`}/>{orders.length ? <div className="admin-table-scroll"><table><thead><tr><th>Purchase order</th><th>Supplier</th><th>Items received</th><th>Total ordered</th><th>Status</th><th>Workflow</th></tr></thead><tbody>{orders.map((order) => { const received = order.lines.reduce((sum, line) => sum + line.receivedQuantity, 0); const ordered = order.lines.reduce((sum, line) => sum + line.quantity, 0); return <tr key={order.id}><td><b>{order.orderNumber}</b><small className="admin-table-sub">{new Date(order.createdAt).toLocaleDateString()}</small></td><td>{order.supplier.name}</td><td>{received} / {ordered}</td><td>{formatRupees(Number(order.total))}</td><td><Status value={order.status}/></td><td><div className="admin-actions">{order.status === "DRAFT" && <button className="admin-approve" disabled={busy} onClick={() => onApprove(order.id)}>Approve</button>}{["APPROVED", "PARTIALLY_RECEIVED"].includes(order.status) && <button className="admin-primary" disabled={busy || ordered <= received} onClick={() => onReceive(order.id, order.lines.filter((line) => line.quantity > line.receivedQuantity).map((line) => ({ lineId: line.id, quantity: line.quantity - line.receivedQuantity })))}>Receive remaining</button>}</div></td></tr>; })}</tbody></table></div> : <Empty>No purchase orders yet. Create a draft above.</Empty>}</section>
  </>;
}

function FinancePanel({ section, data, busy, onCreateAccount, onSetAccountStatus, onTransfer, onCollect, onPaySupplier, onRefund, onExpense }: { section: FinanceSection; data: FinanceData; busy: boolean; onCreateAccount: (value: { name: string; type: string; bankName?: string; accountNumberLast4?: string; openingBalance: number }) => void; onSetAccountStatus: (id: string, isActive: boolean) => void; onTransfer: (value: { fromAccountId: string; toAccountId: string; amount: number; reference?: string; note?: string }) => void; onCollect: (value: { retailerId: string; orderId: string; accountId: string; amount: number; reference?: string; note?: string }) => void; onPaySupplier: (value: { purchaseOrderId: string; accountId: string; amount: number; reference?: string; note?: string }) => void; onRefund: (value: { receiptTransactionId: string; accountId: string; amount: number; reason: string }) => void; onExpense: (value: { accountId: string; category: string; amount: number; note: string; reference?: string; transactionDate?: string }) => void }) {
  const [accountName, setAccountName] = useState("");
  const [accountType, setAccountType] = useState("CASH");
  const [bankName, setBankName] = useState("");
  const [lastFour, setLastFour] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [transferFromAccount, setTransferFromAccount] = useState("");
  const [transferToAccount, setTransferToAccount] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferReference, setTransferReference] = useState("");
  const [transferNote, setTransferNote] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [receiptAccount, setReceiptAccount] = useState("");
  const [receiptAmount, setReceiptAmount] = useState("");
  const [receiptReference, setReceiptReference] = useState("");
  const [purchaseId, setPurchaseId] = useState("");
  const [paymentAccount, setPaymentAccount] = useState("");
  const [supplierAmount, setSupplierAmount] = useState("");
  const [supplierReference, setSupplierReference] = useState("");
  const [expenseAccount, setExpenseAccount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseNote, setExpenseNote] = useState("");
  const [expenseReference, setExpenseReference] = useState("");
  const [expenseDate, setExpenseDate] = useState("");
  const [refundId, setRefundId] = useState("");
  const [refundAccount, setRefundAccount] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [transactionSearch, setTransactionSearch] = useState("");
  const [transactionType, setTransactionType] = useState("ALL");
  const activeAccounts = data.accounts.filter((account) => account.isActive);
  const invoice = data.retailerInvoices.find((item) => item.orderId === invoiceId);
  const payable = data.supplierPayables.find((item) => item.purchaseOrderId === purchaseId);
  const refundReceipt = data.transactions.find((item) => item.id === refundId && item.type === "RETAILER_RECEIPT");
  const summary = data.summary;
  const summaryCards = [
    { label: "Retailer due", value: formatRupees(summary.retailerDue), note: "Open delivered invoices", icon: "↘", tone: "red" },
    { label: "Supplier due", value: formatRupees(summary.supplierDue), note: "Received supplier payables", icon: "↗", tone: "amber" },
    { label: "Cash & bank", value: formatRupees(summary.cashAndBank), note: "Current account balance", icon: "₹", tone: "green" },
    { label: "Collections", value: formatRupees(summary.collections), note: "Receipts recorded", icon: "+", tone: "blue" },
    { label: "Supplier payments", value: formatRupees(summary.supplierPayments), note: "Payments recorded", icon: "↓", tone: "teal" },
    { label: "Refunds", value: formatRupees(summary.refunds), note: "Corrections recorded", icon: "↶", tone: "rose" },
    { label: "Business expenses", value: formatRupees(summary.expenses), note: "Expenses recorded", icon: "-", tone: "violet" },
  ];
  const salesRevenue = data.monthlySales.reduce((total, row) => total + row.total, 0);
  const netCashResult = summary.collections - summary.supplierPayments - summary.expenses - summary.refunds;
  const visibleTransactions = data.transactions.filter((item) => {
    const matchesType = transactionType === "ALL" || item.type === transactionType;
    const query = transactionSearch.trim().toLocaleLowerCase();
    const text = [item.type, item.category, item.reference, item.note, item.account.name, item.partyOrganization?.name, item.customerOrder?.orderNumber, item.purchaseOrder?.orderNumber].filter(Boolean).join(" ").toLocaleLowerCase();
    return matchesType && (!query || text.includes(query));
  });
  const downloadTransactions = () => {
    const csvCell = (value: unknown) => { const text = String(value ?? ""); const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text; return `"${safe.replace(/"/g, '""')}"`; };
    const rows = [["Date", "Type", "Party", "Order", "Account", "Reference", "Category", "Note", "Amount"], ...visibleTransactions.map((item) => [new Date(item.transactionDate).toISOString(), item.type, item.partyOrganization?.name ?? "", item.customerOrder?.orderNumber ?? item.purchaseOrder?.orderNumber ?? "", item.account.name, item.reference ?? "", item.category ?? "", item.note ?? "", Number(item.amount).toFixed(2)])];
    const blob = new Blob([`\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = `agri-one-finance-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <>
    {section === "overview" && <div className="admin-stat-grid finance-summary-grid">
      {summaryCards.map((card) => <article className={`admin-stat admin-green finance-summary-card finance-tone-${card.tone}`} key={card.label}><span aria-hidden="true">{card.icon}</span><div><small>{card.label}</small><strong>{card.value}</strong><em>{card.note}</em></div></article>)}
    </div>}
    {section === "sales-revenue" && <><div className="admin-stat-grid finance-summary-grid"><article className="admin-stat admin-green finance-summary-card finance-tone-green"><span aria-hidden="true">↗</span><div><small>Sales revenue</small><strong>{formatRupees(salesRevenue)}</strong><em>Delivered sales in the last 12 months</em></div></article><article className="admin-stat admin-green finance-summary-card finance-tone-blue"><span aria-hidden="true">#</span><div><small>Delivered orders</small><strong>{data.monthlySales.reduce((total, row) => total + row.orders, 0).toLocaleString()}</strong><em>Orders in the same period</em></div></article></div><section className="admin-panel admin-spaced"><PanelTitle title="Monthly sales revenue" caption="Completed deliveries, grouped by month"/>{data.monthlySales.length ? [...data.monthlySales].reverse().map((row) => <div className="admin-list-row" key={row.month}><b>{new Date(`${row.month}-01T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</b><span>{row.orders} orders</span><strong>{formatRupees(row.total)}</strong></div>) : <Empty>No delivered sales in the last 12 months.</Empty>}</section></>}
    {section === "gst-management" && <section className="admin-panel"><PanelTitle title="GST Management" caption="Tax details for sales and tax invoices"/><div className="admin-inline-note">GST amounts are stored on order line and tax invoice records. A GST-period summary and return filing view are not available in this Finance screen yet.</div><div className="admin-list-row"><b>Tax invoice records</b><span>Generated for eligible delivered orders</span></div></section>}
    {section === "profit-loss" && <section className="admin-panel"><PanelTitle title="Profit & Loss" caption="Cash-basis view from recorded finance totals"/><div className="admin-list-row"><b>Retailer collections</b><strong>{formatRupees(summary.collections)}</strong></div><div className="admin-list-row"><b>Supplier payments</b><strong>− {formatRupees(summary.supplierPayments)}</strong></div><div className="admin-list-row"><b>Business expenses</b><strong>− {formatRupees(summary.expenses)}</strong></div><div className="admin-list-row"><b>Refunds</b><strong>− {formatRupees(summary.refunds)}</strong></div><div className="admin-list-row"><b>Net cash result</b><strong>{formatRupees(netCashResult)}</strong></div><small className="inventory-history-footnote">This cash-basis summary excludes unpaid dues and inventory valuation.</small></section>}    {section === "accounts" && <section className="admin-panel finance-accounts-panel"><PanelTitle title="Cash & bank accounts" caption="Opening balances and every posted transaction are kept in the account ledger."/><div className="admin-account-grid finance-account-grid">{data.accounts.map((account) => <article className={account.isActive ? "finance-account-card" : "finance-account-card is-inactive"} key={account.id}><div className="finance-account-heading"><span className="finance-account-icon">{account.type === "BANK" ? "BANK" : "₹"}</span><span className={account.isActive ? "finance-account-status is-active" : "finance-account-status"}>{account.isActive ? "ACTIVE" : "INACTIVE"}</span></div><b>{account.name}</b><small>{account.type}{account.bankName ? ` · ${account.bankName}` : ""}{account.accountNumberLast4 ? ` · ••${account.accountNumberLast4}` : ""}</small><strong>{formatRupees(Number(account.currentBalance))}</strong><button type="button" className={account.isActive ? "admin-secondary" : "admin-approve"} disabled={busy} onClick={() => onSetAccountStatus(account.id, !account.isActive)}>{account.isActive ? "Deactivate account" : "Activate account"}</button></article>)}</div>{!data.accounts.length && <Empty>No cash or bank accounts yet. Create one to record finance activity.</Empty>}<details className="admin-finance-details"><summary><span className="finance-add-icon">+</span><span className="finance-add-copy"><b>Create account</b><small>Set up a cash or bank account</small></span><span className="finance-add-arrow">Add</span></summary><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); onCreateAccount({ name: accountName.trim(), type: accountType, ...(accountType === "BANK" ? { bankName: bankName.trim(), ...(lastFour ? { accountNumberLast4: lastFour } : {}) } : {}), openingBalance: Number(openingBalance) }); setAccountName(""); }}><div className="admin-form-row"><label>Account name<input required maxLength={120} value={accountName} onChange={(event) => setAccountName(event.target.value)}/></label><label>Type<select value={accountType} onChange={(event) => setAccountType(event.target.value)}><option value="CASH">Cash</option><option value="BANK">Bank</option></select></label></div>{accountType === "BANK" && <div className="admin-form-row"><label>Bank name<input required maxLength={120} value={bankName} onChange={(event) => setBankName(event.target.value)}/></label><label>Account last four digits<input maxLength={4} pattern="[0-9]{4}" value={lastFour} onChange={(event) => setLastFour(event.target.value)}/></label></div>}<label>Opening balance<input type="number" min="0" step="0.01" value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)}/></label><button className="admin-primary" disabled={busy}>Save account</button></form></details></section>}
    {section === "overview" && <div className="admin-overview-grid"><section className="admin-panel"><PanelTitle title="Retailer ledger" caption="Outstanding delivered retailer invoices"/>{data.retailerDues.length ? data.retailerDues.map((item) => <div className="admin-list-row" key={item.id}><b>{item.name}</b><strong>{formatRupees(Number(item.due))}</strong></div>) : <Empty>No retailer dues are outstanding.</Empty>}</section><section className="admin-panel"><PanelTitle title="Supplier ledger" caption="Received stock awaiting supplier payment"/>{data.supplierDues.length ? data.supplierDues.map((item) => <div className="admin-list-row" key={item.id}><b>{item.name}</b><strong>{formatRupees(Number(item.due))}</strong></div>) : <Empty>No supplier dues are outstanding.</Empty>}</section></div>}
    {["accounts", "retailer-payments-due", "supplier-payments-due", "purchase-payments", "expenses", "refund-management"].includes(section) && <div className="admin-erp-form-grid finance-action-grid">
      {section === "retailer-payments-due" && <section className="admin-panel finance-action-collections"><PanelTitle title="Retailer payment collection" caption="Post full or partial receipts against delivered orders."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); if (!invoice) return; onCollect({ retailerId: invoice.retailerId, orderId: invoice.orderId, accountId: receiptAccount, amount: Number(receiptAmount), reference: receiptReference.trim() || undefined }); setReceiptAmount(""); setReceiptReference(""); }}><label>Open retailer invoice<select required value={invoiceId} onChange={(event) => { setInvoiceId(event.target.value); setReceiptAmount(""); }}><option value="">Select delivered order</option>{data.retailerInvoices.map((item) => <option key={item.orderId} value={item.orderId}>{item.retailerName} · {item.orderNumber} · due {formatRupees(Number(item.due))}</option>)}</select></label>{invoice && <div className="admin-inline-note">{invoice.retailerName} · remaining due {formatRupees(Number(invoice.due))}</div>}<label>Receive into<select required value={receiptAccount} onChange={(event) => setReceiptAccount(event.target.value)}><option value="">Select account</option>{activeAccounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Amount<input required type="number" min="0.01" max={invoice ? Number(invoice.due) : undefined} step="0.01" value={receiptAmount} onChange={(event) => setReceiptAmount(event.target.value)}/></label><label>Receipt reference<input maxLength={120} value={receiptReference} onChange={(event) => setReceiptReference(event.target.value)}/></label><button className="admin-primary" disabled={busy || !invoice || !receiptAccount}>Record receipt</button></form></section>}
      {section === "retailer-payments-due" && <section className="admin-panel"><PanelTitle title="Retailer payments & due" caption="Outstanding delivered invoices by retailer"/>{data.retailerDues.length ? data.retailerDues.map((item) => <div className="admin-list-row" key={item.id}><b>{item.name}</b><strong>{formatRupees(Number(item.due))}</strong></div>) : <Empty>No retailer dues are outstanding.</Empty>}</section>}
      {section === "supplier-payments-due" && <section className="admin-panel"><PanelTitle title="Supplier payments & due" caption="Received stock awaiting supplier payment"/>{data.supplierDues.length ? data.supplierDues.map((item) => <div className="admin-list-row" key={item.id}><b>{item.name}</b><strong>{formatRupees(Number(item.due))}</strong></div>) : <Empty>No supplier dues are outstanding.</Empty>}</section>}      {section === "purchase-payments" && <section className="admin-panel finance-action-supplier-payments"><PanelTitle title="Supplier payment" caption="Pay against received quantities. Account balance is checked before posting."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); if (!payable) return; onPaySupplier({ purchaseOrderId: payable.purchaseOrderId, accountId: paymentAccount, amount: Number(supplierAmount), reference: supplierReference.trim() || undefined }); setSupplierAmount(""); setSupplierReference(""); }}><label>Open supplier payable<select required value={purchaseId} onChange={(event) => { setPurchaseId(event.target.value); setSupplierAmount(""); }}><option value="">Select received purchase</option>{data.supplierPayables.map((item) => <option key={item.purchaseOrderId} value={item.purchaseOrderId}>{item.supplierName} · {item.orderNumber} · due {formatRupees(Number(item.due))}</option>)}</select></label>{payable && <div className="admin-inline-note">{payable.supplierName} · remaining due {formatRupees(Number(payable.due))}</div>}<label>Pay from<select required value={paymentAccount} onChange={(event) => setPaymentAccount(event.target.value)}><option value="">Select account</option>{activeAccounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Amount<input required type="number" min="0.01" max={payable ? Number(payable.due) : undefined} step="0.01" value={supplierAmount} onChange={(event) => setSupplierAmount(event.target.value)}/></label><label>Payment reference<input maxLength={120} value={supplierReference} onChange={(event) => setSupplierReference(event.target.value)}/></label><button className="admin-primary" disabled={busy || !payable || !paymentAccount}>Record supplier payment</button></form></section>}
      {section === "expenses" && <section className="admin-panel finance-action-expenses"><PanelTitle title="Business expense" caption="Expense records reduce the selected account balance and appear in reports."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); onExpense({ accountId: expenseAccount, category: expenseCategory.trim(), amount: Number(expenseAmount), note: expenseNote.trim(), reference: expenseReference.trim() || undefined, transactionDate: expenseDate ? new Date(expenseDate).toISOString() : undefined }); setExpenseAmount(""); setExpenseNote(""); setExpenseReference(""); setExpenseDate(""); }}><label>Pay from<select required value={expenseAccount} onChange={(event) => setExpenseAccount(event.target.value)}><option value="">Select account</option>{activeAccounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Expense category<input required maxLength={100} value={expenseCategory} onChange={(event) => setExpenseCategory(event.target.value)} placeholder="Rent, transport, utilities"/></label><label>Amount<input required type="number" min="0.01" step="0.01" value={expenseAmount} onChange={(event) => setExpenseAmount(event.target.value)}/></label><label>Description<input required maxLength={1000} value={expenseNote} onChange={(event) => setExpenseNote(event.target.value)}/></label><label>Reference<input maxLength={120} value={expenseReference} onChange={(event) => setExpenseReference(event.target.value)}/></label><label>Expense date<input type="date" value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)}/></label><button className="admin-primary" disabled={busy || !expenseAccount}>Record expense</button></form></section>}
      {section === "refund-management" && <section className="admin-panel finance-action-refunds"><PanelTitle title="Payment correction / refund" caption="Post an audited refund against an original retailer receipt. The balance is checked before money leaves the account."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); if (!refundReceipt) return; onRefund({ receiptTransactionId: refundReceipt.id, accountId: refundAccount, amount: Number(refundAmount), reason: refundReason.trim() }); setRefundAmount(""); setRefundReason(""); }}><label>Original retailer receipt<select required value={refundId} onChange={(event) => setRefundId(event.target.value)}><option value="">Select receipt to correct</option>{data.transactions.filter((item) => item.type === "RETAILER_RECEIPT").map((item) => <option key={item.id} value={item.id}>{item.partyOrganization?.name ?? "Retailer"} · {item.customerOrder?.orderNumber ?? "Order"} · {formatRupees(Number(item.amount))}</option>)}</select></label><label>Refund from<select required value={refundAccount} onChange={(event) => setRefundAccount(event.target.value)}><option value="">Select account</option>{activeAccounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Refund amount<input required type="number" min="0.01" step="0.01" value={refundAmount} onChange={(event) => setRefundAmount(event.target.value)}/></label><label>Correction reason<input required maxLength={500} value={refundReason} onChange={(event) => setRefundReason(event.target.value)}/></label><button className="admin-danger" disabled={busy || !refundReceipt || !refundAccount}>Record refund</button></form></section>}
      {section === "accounts" && <section className="admin-panel finance-action-accounts"><PanelTitle title="Transfer between accounts" caption="Move money between active cash and bank accounts. Both sides are recorded together in the ledger."/><form className="admin-form-fields" onSubmit={(event) => { event.preventDefault(); if (!transferFromAccount || !transferToAccount || transferFromAccount === transferToAccount) return; onTransfer({ fromAccountId: transferFromAccount, toAccountId: transferToAccount, amount: Number(transferAmount), reference: transferReference.trim() || undefined, note: transferNote.trim() || undefined }); setTransferAmount(""); setTransferReference(""); setTransferNote(""); }}><div className="admin-form-row"><label>Transfer from<select required value={transferFromAccount} onChange={(event) => { setTransferFromAccount(event.target.value); if (event.target.value === transferToAccount) setTransferToAccount(""); }}><option value="">Select source account</option>{activeAccounts.map((item) => <option key={item.id} value={item.id}>{item.name} · {formatRupees(Number(item.currentBalance))}</option>)}</select></label><label>Transfer to<select required value={transferToAccount} onChange={(event) => setTransferToAccount(event.target.value)}><option value="">Select destination account</option>{activeAccounts.filter((item) => item.id !== transferFromAccount).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div><div className="admin-form-row"><label>Amount<input required type="number" min="0.01" max={data.accounts.find((item) => item.id === transferFromAccount)?.currentBalance ? Number(data.accounts.find((item) => item.id === transferFromAccount)!.currentBalance) : undefined} step="0.01" value={transferAmount} onChange={(event) => setTransferAmount(event.target.value)}/></label><label>Reference<input maxLength={120} value={transferReference} onChange={(event) => setTransferReference(event.target.value)}/></label></div><label>Note (optional)<input maxLength={1000} value={transferNote} onChange={(event) => setTransferNote(event.target.value)} placeholder="Reason for this transfer"/></label><button className="admin-primary" disabled={busy || activeAccounts.length < 2 || !transferFromAccount || !transferToAccount || transferFromAccount === transferToAccount}>Record transfer</button></form></section>}    </div>}
    {section === "transactions" && <section className="admin-panel admin-spaced finance-ledger-panel"><div className="finance-ledger-heading"><PanelTitle title="Financial transactions" caption="Search and export receipts, supplier payments, expenses, refunds and opening balances."/><button type="button" className="admin-secondary" disabled={!visibleTransactions.length} onClick={downloadTransactions}>Download CSV</button></div><div className="finance-ledger-filters"><label>Search transactions<input type="search" value={transactionSearch} onChange={(event) => setTransactionSearch(event.target.value)} placeholder="Account, party, order or reference"/></label><label>Transaction type<select value={transactionType} onChange={(event) => setTransactionType(event.target.value)}><option value="ALL">All transaction types</option>{Array.from(new Set(data.transactions.map((item) => item.type))).sort().map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}</select></label><span>{visibleTransactions.length} of {data.transactions.length} records</span></div><div className="admin-table-scroll"><table><thead><tr><th>Date</th><th>Transaction</th><th>Party / order</th><th>Account</th><th>Reference</th><th>Amount</th></tr></thead><tbody>{visibleTransactions.map((item) => <tr key={item.id}><td>{new Date(item.transactionDate).toLocaleDateString()}</td><td><b>{item.type.replaceAll("_", " ")}</b><small className="admin-table-sub">{item.category ?? item.note ?? ""}</small></td><td><b>{item.partyOrganization?.name ?? "—"}</b><small className="admin-table-sub">{item.customerOrder?.orderNumber ?? item.purchaseOrder?.orderNumber ?? ""}</small></td><td>{item.account.name}</td><td>{item.reference ?? "—"}</td><td><b>{formatRupees(Number(item.amount))}</b></td></tr>)}</tbody></table>{!visibleTransactions.length && <Empty>{data.transactions.length ? "No transactions match these filters." : "No finance transactions recorded yet."}</Empty>}</div></section>}
  </>;
}


function StaffPanel({ view, staff, busy, isSuperAdmin, onCreate, onStatus, onDelete, onPermissions, onCredentials }: {
  view: Tab;
  staff: Account[];
  busy: boolean;
  isSuperAdmin: boolean;
  onCreate: (value: { name: string; username: string; phone?: string; password: string; role: string; permissions?: string[] }) => Promise<boolean>;
  onStatus: (id: string, status: "ACTIVE" | "DISABLED") => void;
  onDelete: (id: string) => void;
  onPermissions: (id: string, permissions: string[]) => Promise<boolean>;
  onCredentials: (id: string, value: { name?: string; username?: string; password?: string; phone?: string; role?: string }) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState("WAREHOUSE");
  const [editingId, setEditingId] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState("WAREHOUSE");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [credentialPreview, setCredentialPreview] = useState<{ username: string; password: string } | null>(null);
  const [createdPasswords, setCreatedPasswords] = useState<Record<string, string>>({});
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const permissions = ["CATALOG", "RETAILERS", "ORDERS", "INVENTORY", "FINANCE", "DELIVERY", "REPORTS", "NOTIFICATIONS", "SETTINGS", "USERS", "PURCHASING", "STAFF", "ACTIVITY"];
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const selectedStaff = staff.find((item) => item.id === editingId);
  const visibleStaff = view === "staff-admins" ? staff.filter((user) => user.role === "ADMIN") : staff;
  const showCreateForm = view === "staff" || view === "staff-add";
  const showStaffList = view !== "staff-add";
  const staffListTitle = view === "staff-admins" ? "Admin Accounts" : view === "staff-roles" ? "Role Management" : view === "staff-permissions" ? "Permission Management" : "All Staff";
  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const success = await onCreate({ name: name.trim(), username: username.trim(), phone: phone.trim() || undefined, password, role, ...(role === "ADMIN" ? { permissions: selectedPermissions } : {}) });
    if (!success) return;
    const savedLogin = username.trim().toLowerCase();
    setCredentialPreview({ username: savedLogin, password });
    setCreatedPasswords((current) => ({ ...current, [savedLogin]: password }));
    setName(""); setUsername(""); setPhone(""); setPassword(""); setSelectedPermissions([]);
  }
  async function saveCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStaff) return;
    const nextUsername = editUsername.trim().toLowerCase();
    const nextPassword = newPassword;
    if (editName.trim() === selectedStaff.name && nextUsername === (selectedStaff.username || "") && editPhone.trim() === (selectedStaff.phone || "") && !nextPassword && editRole === selectedStaff.role) return;
    const success = await onCredentials(selectedStaff.id, { ...(editName.trim() !== selectedStaff.name ? { name: editName.trim() } : {}), ...(nextUsername !== (selectedStaff.username || "") ? { username: nextUsername } : {}), ...(editPhone.trim() !== (selectedStaff.phone || "") ? { phone: editPhone.trim() } : {}), ...(nextPassword ? { password: nextPassword } : {}), ...(editRole !== selectedStaff.role ? { role: editRole } : {}) });
    if (!success) return;
    setCredentialPreview({ username: nextUsername || selectedStaff.username || "", password: nextPassword });
    const oldLogin = (selectedStaff.username || "").toLowerCase();
    const savedLogin = (nextUsername || selectedStaff.username || "").toLowerCase();
    setCreatedPasswords((current) => {
      const updated = { ...current };
      if (oldLogin && oldLogin !== savedLogin) delete updated[oldLogin];
      const passwordForLogin = nextPassword || updated[oldLogin];
      if (savedLogin && passwordForLogin) updated[savedLogin] = passwordForLogin;
      return updated;
    });
    setEditingId(""); setEditUsername(""); setEditName(""); setEditPhone(""); setEditRole("WAREHOUSE"); setNewPassword("");
  }
  return <>
    {showCreateForm && <section className="admin-panel">
      <PanelTitle title="Create staff account" caption="Set a login ID and temporary password. Scoped Admins only receive the modules you enable." />
      <form className="admin-form-fields" onSubmit={(event) => void createAccount(event)}>
        <div className="admin-form-row"><label>Full name<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label><label>Login ID<input required minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,31}" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="e.g. admin01" autoCapitalize="none" /></label></div>
        <div className="admin-form-row"><label>Phone (optional)<input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label><label>Role<select value={role} onChange={(event) => setRole(event.target.value)}><option value="WAREHOUSE">Warehouse</option><option value="DELIVERY">Delivery</option><option value="FINANCE">Finance</option><option value="SUPPORT">Support</option>{isSuperAdmin && <option value="ADMIN">Scoped Admin</option>}</select><small className="staff-role-description">{({WAREHOUSE:"Manages stock and inventory.",DELIVERY:"Manages deliveries and shipment updates.",FINANCE:"Handles collections, payments and finance records.",SUPPORT:"Handles retailer support requests.",ADMIN:"Can access only the modules checked below."} as Record<string,string>)[role]}</small></label></div>
        <div className="admin-form-row"><label>Password<div className="staff-password-input"><input required minLength={3} maxLength={72} type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 3 characters" /><button type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Hide" : "Show"}</button></div></label></div>
        {role === "ADMIN" && <fieldset className="admin-permission-fieldset"><legend>Allowed modules</legend>{permissions.map((permission) => <label key={permission}><input type="checkbox" checked={selectedPermissions.includes(permission)} onChange={(event) => setSelectedPermissions((current) => event.target.checked ? [...current, permission] : current.filter((item) => item !== permission))} />{permission}</label>)}</fieldset>}
        <button className="admin-primary" disabled={busy}>Create staff account</button>
      </form>
    </section>}
      {credentialPreview && <section className="admin-panel admin-spaced staff-credentials-reveal"><PanelTitle title="Staff login details" caption="New or reset password remains visible in this open page only. Saved passwords are securely hashed; after closing this page, reset it to view the new value again."/><dl><div><dt>Login ID</dt><dd>{credentialPreview.username}</dd></div>{credentialPreview.password && <div><dt>Password</dt><dd><code>{credentialPreview.password}</code></dd></div>}</dl><button type="button" className="admin-secondary" onClick={() => { const text = `Login ID: ${credentialPreview.username}${credentialPreview.password ? `\nPassword: ${credentialPreview.password}` : ""}`; void navigator.clipboard?.writeText(text).catch(() => undefined); }}>Copy credentials</button><button type="button" className="admin-text-button" onClick={() => setCredentialPreview(null)}>Dismiss</button></section>}
    {showStaffList && <section className="admin-panel admin-spaced">
      {!hideDuplicateAdminPanelTitleTabs.has(view) && <PanelTitle title={staffListTitle} caption={view === "staff-roles" ? "Review staff roles and update account roles." : view === "staff-permissions" ? "Review module access and update staff permissions." : "Edit login IDs, reset passwords, adjust scoped Admin permissions, or enable and disable sign-in."} />}
      <div className="admin-table-scroll"><table><thead><tr><th>Staff</th><th>Role</th><th>Permissions</th><th>Password</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {visibleStaff.map((user) => <tr key={user.id}>
          <td><b>{user.name}</b><small className="admin-table-sub">Login ID: {user.username || "Not set"}{user.phone ? " ? " + user.phone : ""}</small></td>
          <td>{user.role}{user.isSuperAdmin ? " ? Super Admin" : ""}</td>
          <td>{user.isSuperAdmin ? "All menus" : (user.adminPermissions ?? []).length + " menus enabled"}</td>
          <td>{user.username && createdPasswords[user.username.toLowerCase()] ? <div className="admin-actions"><code>{visiblePasswords[user.username.toLowerCase()] ? createdPasswords[user.username.toLowerCase()] : "????????"}</code><button type="button" className="admin-secondary" onClick={() => setVisiblePasswords((current) => ({ ...current, [user.username!.toLowerCase()]: !current[user.username!.toLowerCase()] }))}>{visiblePasswords[user.username.toLowerCase()] ? "Hide" : "Show"}</button></div> : !user.isSuperAdmin ? <button type="button" className="admin-secondary" disabled={busy} onClick={() => { setEditingId(user.id); setEditUsername(user.username || ""); setEditName(user.name); setEditPhone(user.phone || ""); setEditRole(user.role); setNewPassword(""); }}>Reset password</button> : "?"}</td>
          <td><Status value={user.status} /></td>
          <td><div className="admin-actions"><button className={user.status === "ACTIVE" ? "admin-danger" : "admin-approve"} disabled={busy || user.isSuperAdmin} onClick={() => onStatus(user.id, user.status === "ACTIVE" ? "DISABLED" : "ACTIVE")}>{user.status === "ACTIVE" ? "Disable" : "Enable"}</button>{isSuperAdmin && !user.isSuperAdmin && <button className="admin-secondary" disabled={busy} onClick={() => { setEditingId(editingId === user.id ? "" : user.id); setEditUsername(user.username || ""); setEditName(user.name); setEditPhone(user.phone || ""); setEditRole(user.role); setNewPassword(""); }}>{editingId === user.id ? "Close" : "Edit account"}</button>}{isSuperAdmin && !user.isSuperAdmin && <AdminPermissionEditor account={user} busy={busy} onSave={onPermissions} />}{isSuperAdmin && !user.isSuperAdmin && <button className="admin-danger" disabled={busy} onClick={() => { if (window.confirm(`Delete ${user.name}'s staff account? This cannot be undone. Accounts with linked work history must be disabled instead.`)) onDelete(user.id); }}>Delete</button>}</div></td>
        </tr>)}
      </tbody></table>{!visibleStaff.length && <Empty>{view === "staff-admins" ? "No admin accounts yet." : "No staff accounts yet."}</Empty>}</div>
      {selectedStaff && isSuperAdmin && !selectedStaff.isSuperAdmin && <form className="admin-form-fields staff-credential-editor" onSubmit={(event) => void saveCredentials(event)}><PanelTitle title={`Edit staff account ? ${selectedStaff.name}`} caption="Update name, Login ID, phone, role, or set a new password. Existing password is securely hashed and cannot be recovered."/><div className="admin-form-row"><label>Full name<input required maxLength={120} value={editName} onChange={(event) => setEditName(event.target.value)} /></label><label>Login ID<input required minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,31}" value={editUsername} onChange={(event) => setEditUsername(event.target.value)} /></label></div><div className="admin-form-row"><label>Phone (optional)<input type="tel" value={editPhone} onChange={(event) => setEditPhone(event.target.value)} /></label><label>Role<select value={editRole} onChange={(event) => setEditRole(event.target.value)}><option value="WAREHOUSE">Warehouse</option><option value="DELIVERY">Delivery</option><option value="FINANCE">Finance</option><option value="SUPPORT">Support</option>{isSuperAdmin && <option value="ADMIN">Scoped Admin</option>}</select></label></div><div className="admin-form-row"><label>Password <span className="staff-optional">(leave blank to keep current)</span><div className="staff-password-input"><input type={showNewPassword ? "text" : "password"} minLength={newPassword ? 3 : undefined} maxLength={72} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Enter at least 3 characters" /><button type="button" onClick={() => setShowNewPassword((value) => !value)}>{showNewPassword ? "Hide" : "Show"}</button></div></label></div><div className="admin-actions"><button className="admin-primary" disabled={busy || (editName.trim() === selectedStaff.name && editUsername.trim().toLowerCase() === (selectedStaff.username || "") && editPhone.trim() === (selectedStaff.phone || "") && !newPassword && editRole === selectedStaff.role)}>Save account changes</button><button type="button" className="admin-text-button" onClick={() => { setEditingId(""); setEditUsername(""); setEditName(""); setEditPhone(""); setEditRole("WAREHOUSE"); setNewPassword(""); }}>Cancel</button></div></form>}
    </section>}
  </>;
}

function ReturnsPanel({ view, returns, busy, onReview }: { view: Tab; returns: ReturnRecord[]; busy: boolean; onReview: (orderNumber: string, returnId: string, status: string) => void }) {
  const titles: Record<string, string> = {
    returns: "All Return Requests", "return-all": "All Return Requests", "return-pending": "Pending Requests",
    "return-approved": "Approved Returns", "return-rejected": "Rejected Returns",
    "return-replacements": "Replacement Requests", "return-refunds": "Refund Requests",
  };
  const visibleReturns = returns.filter((item) => {
    if (view === "return-pending") return item.status === "REQUESTED";
    if (view === "return-approved") return item.status === "APPROVED" || item.status === "COMPLETED";
    if (view === "return-rejected") return item.status === "REJECTED";
    if (view === "return-replacements") return /replace|replacement|exchange/i.test(item.reason);
    if (view === "return-refunds") return /refund|money back|reimburse|payment/i.test(item.reason);
    return true;
  });
  return <section className="admin-panel">
    {!hideDuplicateAdminPanelTitleTabs.has(view) && <PanelTitle title={titles[view] ?? "All Return Requests"}/>}
    <div className="admin-table-scroll"><table><thead><tr><th>Requested</th><th>Order</th><th>Retailer</th><th>Order value</th><th>Reason</th><th>Status</th><th>Review</th></tr></thead><tbody>{visibleReturns.map((item) => <tr key={item.id}>
      <td>{new Date(item.requestedAt).toLocaleDateString()}</td><td><b>{item.customerOrder.orderNumber}</b></td>
      <td>{item.customerOrder.retailer.name}<small className="admin-table-sub">{item.customerOrder.retailer.phone ?? ""}</small></td>
      <td>{formatRupees(Number(item.customerOrder.total))}</td><td>{item.reason}{item.reviewReason && <small className="admin-table-sub">{item.reviewReason}</small>}</td>
      <td><Status value={item.status}/></td><td>{item.status === "REQUESTED" && <div className="admin-actions"><button className="admin-approve" disabled={busy} onClick={() => onReview(item.customerOrder.orderNumber, item.id, "APPROVED")}>Approve</button><button className="admin-danger" disabled={busy} onClick={() => onReview(item.customerOrder.orderNumber, item.id, "REJECTED")}>Reject</button></div>}{item.status === "APPROVED" && <button className="admin-approve" disabled={busy} onClick={() => onReview(item.customerOrder.orderNumber, item.id, "COMPLETED")}>Complete return</button>}</td>
    </tr>)}</tbody></table>{!visibleReturns.length && <Empty>No matching return requests are waiting.</Empty>}</div>
  </section>;
}

function ActivityPanel({ view, events, errors }: { view: Tab; events: AuditRow[]; errors: ErrorRecord[] }) {
  const titles: Record<string, string> = {
    activity: "All Activities", "activity-all": "All Activities", "activity-admin": "Admin Activity",
    "activity-staff": "Staff Activity", "activity-finance": "Finance Activity", "activity-inventory": "Inventory Changes",
    "activity-login": "Login History", "activity-security": "Security Logs",
  };
  const keywords = (event: AuditRow) => `${event.action} ${event.entityType} ${event.entityId} ${event.actor?.name ?? ""} ${event.actor?.role ?? ""}`.toLowerCase();
  const visibleEvents = events.filter((event) => {
    const text = keywords(event);
    if (view === "activity-admin") return event.actor?.role === "ADMIN";
    if (view === "activity-staff") return Boolean(event.actor && event.actor.role !== "ADMIN");
    if (view === "activity-finance") return /finance|payment|refund|expense|transaction|ledger|cash|bank|gst/.test(text);
    if (view === "activity-inventory") return /inventory|stock|product|offer|batch/.test(text);
    if (view === "activity-login") return /login|auth|session/.test(text);
    if (view === "activity-security") return /security|permission|credential|password|login|auth|access|role/.test(text);
    return true;
  });
  const visibleErrors = errors.filter((error) => {
    const text = `${error.method} ${error.path} ${error.errorType} ${error.actor?.role ?? ""}`.toLowerCase();
    if (view === "activity-login") return /login|auth|session/.test(text);
    if (view === "activity-security") return true;
    return view === "activity" || view === "activity-all";
  });
  const actorCount = new Set(visibleEvents.map((event) => event.actor?.id ?? "system")).size;
  return <>
    <div className="admin-stat-grid activity-summary-grid">
      <article className="admin-stat admin-green activity-summary-card"><span aria-hidden="true">{"\u2261"}</span><div><small>Audit events</small><strong>{visibleEvents.length}</strong><em>Recorded platform changes</em></div></article>
      <article className="admin-stat admin-blue activity-summary-card"><span aria-hidden="true">{"\u2659"}</span><div><small>Actors</small><strong>{actorCount}</strong><em>Admins and automated actions</em></div></article>
      <article className="admin-stat admin-red activity-summary-card"><span aria-hidden="true">!</span><div><small>Server errors</small><strong>{visibleErrors.length}</strong><em>Unexpected API failures</em></div></article>
    </div>
    <section className="admin-panel activity-audit-panel">
      {!hideDuplicateAdminPanelTitleTabs.has(view) && <PanelTitle title={titles[view] ?? "All Activities"} caption="Audited changes across accounts, inventory, finance and platform settings." />}
      <div className="admin-table-scroll activity-table-scroll"><table><thead><tr><th>Date & time</th><th>Actor</th><th>Action</th><th>Record</th><th>Change details</th></tr></thead><tbody>{visibleEvents.map((event) => <tr key={event.id}>
        <td><time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString()}</time></td>
        <td><div className="activity-actor"><b>{event.actor?.name ?? "System"}</b><span>{event.actor?.role ?? "Automated"}</span></div></td>
        <td><span className="activity-action">{event.action.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}</span></td>
        <td><div className="activity-record"><b>{event.entityType.replaceAll("_", " ")}</b><code title={event.entityId}>{event.entityId}</code></div></td>
        <td><AuditChangeDetails event={event}/></td>
      </tr>)}</tbody></table>{!visibleEvents.length && <Empty>{view === "activity-login" ? "No login history has been recorded in the audit log." : "No matching audited activity is available yet."}</Empty>}</div>
    </section>
    {(view === "activity" || view === "activity-all" || view === "activity-security" || view === "activity-login") && <section className="admin-panel admin-spaced activity-error-panel">
      <PanelTitle title="Server error log" caption="Unexpected API failures only. Request bodies, credentials and stack traces are not stored here." />
      <div className="admin-table-scroll"><table><thead><tr><th>Date & time</th><th>Request</th><th>Result</th><th>Error type</th><th>Actor</th><th>Request ID</th></tr></thead><tbody>{visibleErrors.map((error) => <tr key={error.id}>
        <td><time dateTime={error.createdAt}>{new Date(error.createdAt).toLocaleString()}</time></td><td><code className="activity-request">{error.method} {error.path}</code></td><td><Status value={`HTTP_${error.statusCode}`}/></td><td><b>{error.errorType}</b></td><td>{error.actor?.name ?? "Anonymous"}</td><td><code className="activity-request-id">{error.requestId}</code></td>
      </tr>)}</tbody></table>{!visibleErrors.length && <Empty>{view === "activity-login" ? "No login-related errors have been recorded." : "No server errors have been recorded."}</Empty>}</div>
    </section>}
  </>;
}

function AuditChangeDetails({ event }: { event: AuditRow }) {
  const before = auditObject(event.before);
  const after = auditObject(event.after);
  const fields = Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]));
  const changedCount = fields.filter((field) => !sameAuditValue(before?.[field], after?.[field])).length;
  const snapshots = before || after ? fields.map((field) => ({ field, before: before?.[field], after: after?.[field] })) : [];
  return <details className="admin-audit-details">
    <summary><span>Review changes</span><small>{changedCount ? `${changedCount} changed` : "No field differences"}</small></summary>
    <div className="admin-audit-diff">
      {snapshots.length > 0 ? <><div className="admin-audit-diff-head"><span>Field</span><span>Before</span><span>After</span></div>{snapshots.map((change) => { const changed = !sameAuditValue(change.before, change.after); return <div className={`admin-audit-change${changed ? " is-changed" : " is-unchanged"}`} key={change.field}>
        <b>{auditFieldLabel(change.field)}</b><div><small>Before</small><code>{formatAuditValue(change.before)}</code></div><div><small>After</small><code>{formatAuditValue(change.after)}</code></div>
      </div>; })}</> : <div className="admin-audit-snapshot-fallback"><div><small>Before</small><code>{formatAuditValue(event.before)}</code></div><div><small>After</small><code>{formatAuditValue(event.after)}</code></div></div>}
      {!snapshots.length && event.before == null && event.after == null && <p className="admin-audit-no-snapshot">No before/after snapshot was recorded for this event.</p>}
    </div>
  </details>;
}

function auditObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function sameAuditValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  try { return JSON.stringify(left) === JSON.stringify(right); } catch { return false; }
}
function formatAuditValue(value: unknown): string {
  if (value === undefined) return "Not recorded";
  if (value === null) return "\u2014";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try { return JSON.stringify(value, null, 2) ?? String(value); } catch { return String(value); }
}
function auditFieldLabel(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replaceAll("_", " ").replace(/\s+/g, " ").trim().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Status({ value }: { value: string }) { return <span className={`admin-status status-${value.toLowerCase().replaceAll("_", "-")}`}>{value.replaceAll("_", " ")}</span>; }
function PanelTitle({ title, caption, action, onAction }: { title: string; caption?: string; action?: string; onAction?: () => void }) { return <div className="admin-panel-title"><div><h2>{title}</h2>{caption && <p>{caption}</p>}</div>{action && <button onClick={onAction}>{action} →</button>}</div>; }
function Empty({ children }: { children: ReactNode }) { return <div className="admin-empty">{children}</div>; }

function SupportTicketsPanel({ view, tickets, busy, onUpdate }: { view: Tab; tickets: SupportTicket[]; busy: boolean; onUpdate: (id: string, status: SupportTicket["status"], reply: string) => void }) {
  const titles: Record<string, string> = { support: "All Support Tickets", "support-all": "All Support Tickets", "support-new": "New Complaints", "support-pending": "Pending Tickets", "support-progress": "In Progress", "support-resolved": "Resolved Tickets" };
  const visible = view === "support-new" ? tickets.filter((ticket) => ticket.status === "OPEN" && !ticket.adminReply) : view === "support-pending" ? tickets.filter((ticket) => ticket.status === "OPEN") : view === "support-progress" ? tickets.filter((ticket) => ticket.status === "IN_PROGRESS") : view === "support-resolved" ? tickets.filter((ticket) => ticket.status === "RESOLVED" || ticket.status === "CLOSED") : tickets;
  return <section className="admin-panel">{!hideDuplicateAdminPanelTitleTabs.has(view) && <PanelTitle title={titles[view] ?? "All Support Tickets"} caption="Review website complaints and support tickets from retailers."/>}{visible.map(ticket => <SupportTicketCard key={ticket.id} ticket={ticket} busy={busy} onUpdate={onUpdate}/>)}{visible.length === 0 && <Empty>No support tickets match this section.</Empty>}</section>;
}

function SupportTicketCard({ ticket, busy, onUpdate }: { ticket: SupportTicket; busy: boolean; onUpdate: (id: string, status: SupportTicket["status"], reply: string) => void }) {
  const [status, setStatus] = useState<SupportTicket["status"]>(ticket.status);
  const [reply, setReply] = useState(ticket.adminReply ?? "");
  const senderName = ticket.organization?.name ?? ticket.contactName ?? "Website visitor";
  const senderContact = ticket.organization?.email ?? ticket.organization?.phone ?? ticket.contactEmail ?? ticket.contactPhone ?? "No contact details";
  return <article className="admin-product-management" style={{ padding: 14, marginBottom: 12 }}><div className="admin-panel-title"><div><h2>{ticket.subject}</h2><p>{senderName} · {senderContact} · {new Date(ticket.createdAt).toLocaleString()}</p></div><Status value={ticket.status}/></div><p style={{ whiteSpace: "pre-wrap" }}>{ticket.message}</p><label>Reply to {ticket.organization ? "retailer" : "customer"}<textarea rows={3} maxLength={3000} value={reply} onChange={event => setReply(event.target.value)} placeholder="Write a response" style={{ display: "block", width: "100%", marginTop: 6 }}/></label><div className="admin-form-row" style={{ marginTop: 10 }}><label>Status<select value={status} disabled={busy} onChange={event => { const nextStatus = event.target.value as SupportTicket["status"]; setStatus(nextStatus); onUpdate(ticket.id, nextStatus, reply); }}>{["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map(value => <option key={value}>{value}</option>)}</select></label><button className="admin-primary" disabled={busy} onClick={() => onUpdate(ticket.id, status, reply)}>{busy ? "Saving…" : "Save reply"}</button></div></article>;
}
