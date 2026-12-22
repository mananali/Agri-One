export type AdminTab =
  | "overview" | "orders" | "retailers" | "products" | "inventory" | "purchases"
  | "suppliers" | "finance" | "ledger" | "delivery" | "returns" | "reports"
  | "marketing" | "offers" | "notifications" | "staff" | "users" | "activity"
  | "settings" | "settings-advanced" | "backups" | "catalog" | "home-cards"
  | "mobile-home" | "community-stats" | "support" | "retailer-kyc" | "retailer-directory"
  | "retailer-accounts" | "retailer-orders" | "retailer-dues" | "product-catalog"
  | "inventory-history" | "report-sales" | "report-orders" | "report-products"
  | "report-retailers" | "report-inventory" | "report-purchases" | "report-finance"
  | "report-delivery" | "report-gst" | "report-exports"
  | "delivery-all" | "delivery-pending" | "delivery-assign" | "delivery-staff"
  | "delivery-active" | "delivery-delivered" | "delivery-failed" | "delivery-charges"
  | "promotion-all" | "promotion-create" | "promotion-discounts" | "promotion-coupons"
  | "promotion-banners" | "promotion-featured"
  | "notification-all" | "notification-send" | "notification-retailers" | "notification-orders"
  | "notification-payments" | "notification-stock"
  | "support-all" | "support-new" | "support-pending" | "support-progress" | "support-resolved"
  | "retailer-all" | "retailer-pending" | "retailer-verified" | "retailer-rejected" | "retailer-documents" | "retailer-credit-limit" | "retailer-order-history"
  | "staff-all" | "staff-add" | "staff-admins" | "staff-roles" | "staff-permissions"
  | "activity-all" | "activity-admin" | "activity-staff" | "activity-finance" | "activity-inventory" | "activity-login" | "activity-security"
  | "settings-general" | "settings-company" | "settings-branding" | "settings-gst" | "settings-payments" | "settings-delivery"
  | "settings-orders" | "settings-invoice" | "settings-notifications" | "settings-app" | "settings-security" | "settings-backup"
  | "return-all" | "return-pending" | "return-approved" | "return-rejected" | "return-replacements" | "return-refunds"
  | "orders-all" | "orders-new" | "orders-pending" | "orders-confirmed" | "orders-out-delivery" | "orders-delivered" | "orders-cancelled";

export type FinanceSection = "overview" | "sales-revenue" | "purchase-payments" | "expenses" | "retailer-payments-due" | "supplier-payments-due" | "refund-management" | "accounts" | "gst-management" | "profit-loss" | "transactions";

export const adminNavigation: { id: AdminTab; label: string; icon: string }[] = [
  { id: "overview", label: "Dashboard", icon: "\u25A6" },
  { id: "orders", label: "Orders", icon: "\u25A3" },
  { id: "retailers", label: "Retailers", icon: "\u2659" },
  { id: "products", label: "Products & Inventory", icon: "\u25A4" },
  { id: "finance", label: "Finance", icon: "\u20B9" },
  { id: "delivery", label: "Delivery", icon: "\u21E2" },
  { id: "returns", label: "Returns", icon: "\u21B6" },
  { id: "support", label: "Support & Complaints", icon: "\u2709" },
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
  { label: "Operations", ids: ["finance", "delivery", "returns", "support"] },
  { label: "Growth", ids: ["reports", "marketing", "notifications"] },
  { label: "Administration", ids: ["staff", "activity", "settings"] },
];

export const adminSubNavigation: { id: AdminTab; label: string; parent: AdminTab; permission: string }[] = [
  { id: "product-catalog", label: "Product catalogue", parent: "products", permission: "CATALOG" },
  { id: "inventory", label: "Stock by product", parent: "products", permission: "INVENTORY" },
  { id: "inventory-history", label: "Stock movement history", parent: "products", permission: "INVENTORY" },
  { id: "report-sales", label: "Sales Reports", parent: "reports", permission: "REPORTS" },
  { id: "orders-all", label: "All Orders", parent: "orders", permission: "ORDERS" },
  { id: "orders-new", label: "New Orders", parent: "orders", permission: "ORDERS" },
  { id: "orders-pending", label: "Pending Orders", parent: "orders", permission: "ORDERS" },
  { id: "orders-confirmed", label: "Confirmed Orders", parent: "orders", permission: "ORDERS" },
  { id: "orders-out-delivery", label: "Out for Delivery", parent: "orders", permission: "ORDERS" },
  { id: "orders-delivered", label: "Delivered Orders", parent: "orders", permission: "ORDERS" },
  { id: "orders-cancelled", label: "Cancelled Orders", parent: "orders", permission: "ORDERS" },
  { id: "report-orders", label: "Order Reports", parent: "reports", permission: "REPORTS" },
  { id: "report-retailers", label: "Retailer Reports", parent: "reports", permission: "REPORTS" },
  { id: "report-products", label: "Product Reports", parent: "reports", permission: "REPORTS" },
  { id: "report-inventory", label: "Inventory Reports", parent: "reports", permission: "REPORTS" },
  { id: "report-purchases", label: "Purchase Reports", parent: "reports", permission: "REPORTS" },
  { id: "report-finance", label: "Finance Reports", parent: "reports", permission: "REPORTS" },
  { id: "report-delivery", label: "Delivery Reports", parent: "reports", permission: "REPORTS" },
  { id: "report-gst", label: "GST Reports", parent: "reports", permission: "REPORTS" },
  { id: "report-exports", label: "Export Reports (PDF / Excel)", parent: "reports", permission: "REPORTS" },
  { id: "delivery-all", label: "All Deliveries", parent: "delivery", permission: "DELIVERY" },
  { id: "delivery-pending", label: "Pending Deliveries", parent: "delivery", permission: "DELIVERY" },
  { id: "delivery-assign", label: "Assign Delivery", parent: "delivery", permission: "DELIVERY" },
  { id: "delivery-staff", label: "Delivery Staff", parent: "delivery", permission: "DELIVERY" },
  { id: "delivery-active", label: "Active Deliveries", parent: "delivery", permission: "DELIVERY" },
  { id: "delivery-delivered", label: "Delivered Orders", parent: "delivery", permission: "DELIVERY" },
  { id: "delivery-failed", label: "Failed Deliveries", parent: "delivery", permission: "DELIVERY" },
  { id: "delivery-charges", label: "Delivery Charges", parent: "delivery", permission: "DELIVERY" },
  { id: "retailer-all", label: "All Retailers", parent: "retailers", permission: "RETAILERS" },
  { id: "retailer-pending", label: "Pending Verification", parent: "retailers", permission: "RETAILERS" },
  { id: "retailer-verified", label: "Verified Retailers", parent: "retailers", permission: "RETAILERS" },
  { id: "retailer-rejected", label: "Rejected Retailers", parent: "retailers", permission: "RETAILERS" },
  { id: "retailer-documents", label: "Retailer Documents", parent: "retailers", permission: "RETAILERS" },
  { id: "retailer-credit-limit", label: "Retailer Due & Credit Limit", parent: "retailers", permission: "FINANCE" },
  { id: "retailer-order-history", label: "Retailer Order History", parent: "retailers", permission: "ORDERS" },
  { id: "suppliers", label: "Supplier directory", parent: "purchases", permission: "RETAILERS" },
  { id: "promotion-all", label: "All Promotions", parent: "marketing", permission: "CATALOG" },
  { id: "promotion-create", label: "Create New Offer", parent: "marketing", permission: "CATALOG" },
  { id: "promotion-discounts", label: "Discount Management", parent: "marketing", permission: "CATALOG" },
  { id: "promotion-coupons", label: "Coupon Codes", parent: "marketing", permission: "CATALOG" },
  { id: "promotion-banners", label: "Promotional Banners", parent: "marketing", permission: "CATALOG" },
  { id: "promotion-featured", label: "Featured Products", parent: "marketing", permission: "CATALOG" },
  { id: "notification-all", label: "All Notifications", parent: "notifications", permission: "NOTIFICATIONS" },
  { id: "notification-send", label: "Send Notification", parent: "notifications", permission: "NOTIFICATIONS" },
  { id: "notification-retailers", label: "Retailer Notifications", parent: "notifications", permission: "NOTIFICATIONS" },
  { id: "notification-orders", label: "Order Notifications", parent: "notifications", permission: "NOTIFICATIONS" },
  { id: "notification-payments", label: "Payment Notifications", parent: "notifications", permission: "NOTIFICATIONS" },
  { id: "notification-stock", label: "Stock Alerts", parent: "notifications", permission: "NOTIFICATIONS" },
  { id: "users", label: "All user accounts", parent: "staff", permission: "USERS" },
  { id: "staff-all", label: "All Staff", parent: "staff", permission: "STAFF" },
  { id: "staff-add", label: "Add New Staff", parent: "staff", permission: "STAFF" },
  { id: "staff-admins", label: "Admin Accounts", parent: "staff", permission: "STAFF" },
  { id: "staff-roles", label: "Role Management", parent: "staff", permission: "STAFF" },
  { id: "staff-permissions", label: "Permission Management", parent: "staff", permission: "STAFF" },
  { id: "activity-all", label: "All Activities", parent: "activity", permission: "ACTIVITY" },
  { id: "activity-admin", label: "Admin Activity", parent: "activity", permission: "ACTIVITY" },
  { id: "activity-staff", label: "Staff Activity", parent: "activity", permission: "ACTIVITY" },
  { id: "activity-finance", label: "Finance Activity", parent: "activity", permission: "ACTIVITY" },
  { id: "activity-inventory", label: "Inventory Changes", parent: "activity", permission: "ACTIVITY" },
  { id: "activity-login", label: "Login History", parent: "activity", permission: "ACTIVITY" },
  { id: "activity-security", label: "Security Logs", parent: "activity", permission: "ACTIVITY" },
  { id: "support-all", label: "All Support Tickets", parent: "support", permission: "RETAILERS" },
  { id: "support-new", label: "New Complaints", parent: "support", permission: "RETAILERS" },
  { id: "support-pending", label: "Pending Tickets", parent: "support", permission: "RETAILERS" },
  { id: "support-progress", label: "In Progress", parent: "support", permission: "RETAILERS" },
  { id: "support-resolved", label: "Resolved Tickets", parent: "support", permission: "RETAILERS" },
  { id: "catalog", label: "Categories & brands", parent: "settings", permission: "CATALOG" },
  { id: "home-cards", label: "Homepage images", parent: "settings", permission: "CATALOG" },
  { id: "mobile-home", label: "Website & App Home", parent: "settings", permission: "SETTINGS" },
  { id: "community-stats", label: "Community counts", parent: "settings", permission: "SETTINGS" },
  { id: "settings-advanced", label: "Advanced settings", parent: "settings", permission: "SETTINGS" },
  { id: "backups", label: "Database backups", parent: "settings", permission: "SETTINGS" },
  { id: "return-all", label: "All Return Requests", parent: "returns", permission: "ORDERS" },
  { id: "return-pending", label: "Pending Requests", parent: "returns", permission: "ORDERS" },
  { id: "return-approved", label: "Approved Returns", parent: "returns", permission: "ORDERS" },
  { id: "return-rejected", label: "Rejected Returns", parent: "returns", permission: "ORDERS" },
  { id: "return-replacements", label: "Replacement Requests", parent: "returns", permission: "ORDERS" },
  { id: "return-refunds", label: "Refund Requests", parent: "returns", permission: "ORDERS" },
  { id: "settings-general", label: "General Settings", parent: "settings", permission: "SETTINGS" },
  { id: "settings-company", label: "Company Information", parent: "settings", permission: "SETTINGS" },
  { id: "settings-branding", label: "Branding & Logo", parent: "settings", permission: "SETTINGS" },
  { id: "settings-gst", label: "GST & Tax Settings", parent: "settings", permission: "SETTINGS" },
  { id: "settings-payments", label: "Payment Settings", parent: "settings", permission: "SETTINGS" },
  { id: "settings-delivery", label: "Delivery Settings", parent: "settings", permission: "SETTINGS" },
  { id: "settings-orders", label: "Order Settings", parent: "settings", permission: "SETTINGS" },
  { id: "settings-invoice", label: "Invoice Settings", parent: "settings", permission: "SETTINGS" },
  { id: "settings-notifications", label: "Notification Settings", parent: "settings", permission: "SETTINGS" },
  { id: "settings-app", label: "App & Website Settings", parent: "settings", permission: "SETTINGS" },
  { id: "settings-security", label: "Security Settings", parent: "settings", permission: "SETTINGS" },
  { id: "settings-backup", label: "Backup & Restore", parent: "settings", permission: "SETTINGS" },
];

export const adminTabPermissions: Partial<Record<AdminTab, string>> = {
  overview: "REPORTS", products: "CATALOG", catalog: "CATALOG", "home-cards": "CATALOG",
  "community-stats": "SETTINGS", "settings-advanced": "SETTINGS", backups: "SETTINGS",
  retailers: "RETAILERS", support: "RETAILERS", suppliers: "PURCHASING", users: "USERS", staff: "STAFF",
  "retailer-all": "RETAILERS", "retailer-pending": "RETAILERS", "retailer-verified": "RETAILERS", "retailer-rejected": "RETAILERS",
  "retailer-documents": "RETAILERS", "retailer-credit-limit": "FINANCE", "retailer-order-history": "ORDERS",
  orders: "ORDERS", returns: "ORDERS", inventory: "INVENTORY", ledger: "FINANCE",
  "orders-all": "ORDERS", "orders-new": "ORDERS", "orders-pending": "ORDERS", "orders-confirmed": "ORDERS",
  "orders-out-delivery": "ORDERS", "orders-delivered": "ORDERS", "orders-cancelled": "ORDERS",
  finance: "FINANCE", delivery: "DELIVERY", offers: "CATALOG", marketing: "CATALOG",
  reports: "REPORTS", notifications: "NOTIFICATIONS", activity: "ACTIVITY",
  "report-sales": "REPORTS", "report-orders": "REPORTS", "report-products": "REPORTS",
  "report-retailers": "REPORTS", "report-inventory": "REPORTS", "report-purchases": "REPORTS", "report-finance": "REPORTS",
  "report-delivery": "REPORTS", "report-gst": "REPORTS", "report-exports": "REPORTS",
  "delivery-all": "DELIVERY", "delivery-pending": "DELIVERY", "delivery-assign": "DELIVERY", "delivery-staff": "DELIVERY",
  "delivery-active": "DELIVERY", "delivery-delivered": "DELIVERY", "delivery-failed": "DELIVERY", "delivery-charges": "DELIVERY",
  "promotion-all": "CATALOG", "promotion-create": "CATALOG", "promotion-discounts": "CATALOG",
  "promotion-coupons": "CATALOG", "promotion-banners": "CATALOG", "promotion-featured": "CATALOG",
  "notification-all": "NOTIFICATIONS", "notification-send": "NOTIFICATIONS", "notification-retailers": "NOTIFICATIONS",
  "notification-orders": "NOTIFICATIONS", "notification-payments": "NOTIFICATIONS", "notification-stock": "NOTIFICATIONS",
  "support-all": "RETAILERS", "support-new": "RETAILERS", "support-pending": "RETAILERS", "support-progress": "RETAILERS", "support-resolved": "RETAILERS",
  "staff-all": "STAFF", "staff-add": "STAFF", "staff-admins": "STAFF", "staff-roles": "STAFF", "staff-permissions": "STAFF",
  "activity-all": "ACTIVITY", "activity-admin": "ACTIVITY", "activity-staff": "ACTIVITY", "activity-finance": "ACTIVITY",
  "activity-inventory": "ACTIVITY", "activity-login": "ACTIVITY", "activity-security": "ACTIVITY",
  "settings-general": "SETTINGS", "settings-company": "SETTINGS", "settings-branding": "SETTINGS", "settings-gst": "SETTINGS",
  "settings-payments": "SETTINGS", "settings-delivery": "SETTINGS", "settings-orders": "SETTINGS", "settings-invoice": "SETTINGS",
  "settings-notifications": "SETTINGS", "settings-app": "SETTINGS", "settings-security": "SETTINGS", "settings-backup": "SETTINGS",
  "return-all": "ORDERS", "return-pending": "ORDERS", "return-approved": "ORDERS", "return-rejected": "ORDERS", "return-replacements": "ORDERS", "return-refunds": "ORDERS",
  settings: "SETTINGS", purchases: "PURCHASING",
};

export const financeSections: { id: FinanceSection; label: string; icon: string }[] = [
  { id: "overview", label: "Finance Overview", icon: "◈" },
  { id: "sales-revenue", label: "Sales Revenue", icon: "↗" },
  { id: "purchase-payments", label: "Purchase Payments", icon: "⇅" },
  { id: "expenses", label: "Expense Management", icon: "−" },
  { id: "retailer-payments-due", label: "Retailer Payments & Due", icon: "↘" },
  { id: "supplier-payments-due", label: "Supplier Payments & Due", icon: "⇄" },
  { id: "refund-management", label: "Refund Management", icon: "↶" },
  { id: "accounts", label: "Cash & Bank Accounts", icon: "₹" },
  { id: "gst-management", label: "GST Management", icon: "%" },
  { id: "profit-loss", label: "Profit & Loss", icon: "±" },
  { id: "transactions", label: "Transaction History", icon: "≡" },
];
