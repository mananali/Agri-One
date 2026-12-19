export type AdminTab =
  | "overview" | "orders" | "retailers" | "products" | "inventory" | "purchases"
  | "suppliers" | "finance" | "ledger" | "delivery" | "returns" | "reports"
  | "marketing" | "offers" | "notifications" | "staff" | "users" | "activity"
  | "settings" | "settings-advanced" | "backups" | "catalog" | "home-cards"
  | "mobile-home" | "community-stats" | "support";

export type FinanceSection = "overview" | "accounts" | "collections" | "supplier-payments" | "expenses" | "refunds" | "transactions";

export const adminNavigation: { id: AdminTab; label: string; icon: string }[] = [
  { id: "overview", label: "Dashboard", icon: "\u25A6" },
  { id: "orders", label: "Orders", icon: "\u25A3" },
  { id: "retailers", label: "Retailers", icon: "\u2659" },
  { id: "products", label: "Products & Inventory", icon: "\u25A4" },
  { id: "purchases", label: "Purchases", icon: "\u21C5" },
  { id: "finance", label: "Finance", icon: "\u20B9" },
  { id: "delivery", label: "Delivery", icon: "\u21E2" },
  { id: "returns", label: "Returns", icon: "\u21B6" },
  { id: "reports", label: "Reports", icon: "\u25F7" },
  { id: "marketing", label: "Promotions", icon: "%" },
  { id: "notifications", label: "Notifications", icon: "\u2667" },
  { id: "staff", label: "Staff & Access", icon: "\u265F" },
  { id: "activity", label: "Activity log", icon: "\u2261" },
  { id: "settings", label: "Settings", icon: "\u2699" },
];

export const adminNavigationGroups: { label: string; ids: AdminTab[] }[] = [
  { label: "Workspace", ids: ["overview"] },
  { label: "Marketplace", ids: ["orders", "retailers", "products"] },
  { label: "Operations", ids: ["purchases", "finance", "delivery", "returns"] },
  { label: "Growth", ids: ["reports", "marketing", "notifications"] },
  { label: "Administration", ids: ["staff", "activity", "settings"] },
];

export const adminSubNavigation: { id: AdminTab; label: string; parent: AdminTab; permission: string }[] = [
  { id: "inventory", label: "Inventory movements", parent: "products", permission: "INVENTORY" },
  { id: "suppliers", label: "Supplier directory", parent: "purchases", permission: "RETAILERS" },
  { id: "ledger", label: "Payment & wallet history", parent: "finance", permission: "FINANCE" },
  { id: "offers", label: "Offers & promotions", parent: "marketing", permission: "CATALOG" },
  { id: "users", label: "All user accounts", parent: "staff", permission: "USERS" },
  { id: "support", label: "Support tickets", parent: "retailers", permission: "RETAILERS" },
  { id: "catalog", label: "Categories & brands", parent: "settings", permission: "CATALOG" },
  { id: "home-cards", label: "Homepage images", parent: "settings", permission: "CATALOG" },
  { id: "mobile-home", label: "Website & App Home", parent: "settings", permission: "SETTINGS" },
  { id: "community-stats", label: "Community counts", parent: "settings", permission: "SETTINGS" },
  { id: "settings-advanced", label: "Advanced settings", parent: "settings", permission: "SETTINGS" },
  { id: "backups", label: "Database backups", parent: "settings", permission: "SETTINGS" },
];

export const adminTabPermissions: Partial<Record<AdminTab, string>> = {
  overview: "REPORTS", products: "CATALOG", catalog: "CATALOG", "home-cards": "CATALOG",
  "community-stats": "SETTINGS", "settings-advanced": "SETTINGS", backups: "SETTINGS",
  retailers: "RETAILERS", suppliers: "PURCHASING", users: "USERS", staff: "STAFF",
  orders: "ORDERS", returns: "ORDERS", inventory: "INVENTORY", ledger: "FINANCE",
  finance: "FINANCE", delivery: "DELIVERY", offers: "CATALOG", marketing: "CATALOG",
  reports: "REPORTS", notifications: "NOTIFICATIONS", activity: "ACTIVITY",
  settings: "SETTINGS", purchases: "PURCHASING",
};

export const financeSections: { id: FinanceSection; label: string; icon: string }[] = [
  { id: "overview", label: "Finance overview", icon: "â—«" },
  { id: "accounts", label: "Accounts & transfers", icon: "â‚¹" },
  { id: "collections", label: "Retailer collections", icon: "â†™" },
  { id: "supplier-payments", label: "Supplier payments", icon: "â†—" },
  { id: "expenses", label: "Business expenses", icon: "-" },
  { id: "refunds", label: "Refunds & corrections", icon: "â†¶" },
  { id: "transactions", label: "Transaction ledger", icon: "=" },
];
