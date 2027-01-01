"use client";

import { useEffect, useState } from "react";
import { adminNavigation, legacyAdminMenuPermissions } from "@/components/admin/navigation";

type AccessAccount = {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  role: string;
  adminPermissions?: string[];
  supplierPermissions?: string[];
  isSuperAdmin?: boolean;
};

type PermissionOption = { key: string; label: string; detail: string; icon: string };
type Props = {
  account: AccessAccount;
  busy?: boolean;
  onSave: (id: string, permissions: string[]) => Promise<boolean>;
};

const menuDetails: Record<string, string> = {
  DASHBOARD: "Dashboard summary and key business indicators",
  ORDERS: "Orders, fulfillment and order status",
  RETAILERS: "Retailer accounts, verification and records",
  PRODUCTS: "Products, stock, categories and inventory",
  PURCHASING: "Purchase orders and supplier directory",
  FINANCE: "Payments, ledgers, collections and balances",
  DELIVERY: "Shipments, assignments and tracking",
  RETURNS: "Return requests, refunds and replacements",
  SUPPORT: "Support tickets and retailer complaints",
  REPORTS: "Marketplace and business reports",
  PROMOTIONS: "Offers, discounts, coupons and banners",
  NOTIFICATIONS: "Platform announcements and stock alerts",
  STAFF: "Staff accounts, access and roles",
  ACTIVITY: "Audit history and platform activity",
  SETTINGS: "Platform settings and backups",
};

const adminPermissions: PermissionOption[] = adminNavigation.map((item) => ({
  key: item.permission,
  label: item.label,
  detail: menuDetails[item.permission],
  icon: item.icon,
}));

const supplierPermissions: PermissionOption[] = [
  { key: "CATALOG", label: "Product listings", detail: "Submit supplier products and offers for review", icon: "\u25A7" },
  { key: "ORDERS", label: "Supplier orders", detail: "View orders and accept or reject fulfillment", icon: "\u25A3" },
  { key: "INVENTORY", label: "Stock updates", detail: "Change stock quantities on supplier offers", icon: "\u25A6" },
];

export function AdminPermissionEditor({ account, busy = false, onSave }: Props) {
  const isSupplier = account.role === "SUPPLIER";
  const options = isSupplier ? supplierPermissions : adminPermissions;
  const currentPermissions = isSupplier
    ? account.supplierPermissions ?? []
    : adminPermissions.filter((permission) => {
        const legacy = legacyAdminMenuPermissions[permission.key] ?? [];
        return account.adminPermissions?.includes(permission.key) || legacy.some((key) => account.adminPermissions?.includes(key));
      }).map((permission) => permission.key);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>(currentPermissions);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    const previousScrollBehavior = document.documentElement.style.scrollBehavior;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    document.documentElement.style.scrollBehavior = "auto";
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
    };
  }, [open]);

  async function save() {
    setSaving(true);
    try {
      if (await onSave(account.id, draft)) setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  if (account.isSuperAdmin) return <span className="admin-access-root-badge">Super Admin {"\u00B7"} all access</span>;

  return <>
    <button type="button" className="admin-access-open" onClick={() => { setDraft(currentPermissions); setOpen(true); }}>
      <span>Manage access</span><b>{currentPermissions.length}/{options.length}</b>
    </button>
    {open && <div className="admin-modal-backdrop admin-access-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="admin-product-modal admin-access-modal" role="dialog" aria-modal="true" aria-labelledby="access-title">
        <header>
          <div className="admin-access-heading">
            <span className="admin-access-mark" aria-hidden="true">{"\u2713"}</span>
            <div>
              <span className="admin-access-eyebrow">SUPER ADMIN {"\u00B7"} ACCESS CONTROL</span>
              <h2 id="access-title">Manage permissions</h2>
              <p>{account.name} {"\u00B7"} {isSupplier ? "Supplier" : `${account.role.toLowerCase()} staff`} account {"\u00B7"} {account.username ? `Login ID: ${account.username}` : account.email}</p>
            </div>
          </div>
          <button type="button" className="admin-access-close" aria-label="Close permissions" onClick={() => setOpen(false)}>×</button>
        </header>
        <div className="admin-access-toolbar">
          <div className="admin-access-summary"><span className="admin-access-summary-mark">{"\u2713"}</span><span><b>{draft.length} of {options.length}</b><small>permissions enabled</small></span></div>
          <div className="admin-access-progress" aria-label={`${draft.length} of ${options.length} permissions enabled`}><span style={{ width: `${(draft.length / options.length) * 100}%` }} /></div>
          <button type="button" onClick={() => setDraft(draft.length === options.length ? [] : options.map((item) => item.key))}>{draft.length === options.length ? "Turn all off" : "Turn all on"}</button>
        </div>
        <div className="admin-access-options">
          {options.map((permission) => {
            const enabled = draft.includes(permission.key);
            return <article key={permission.key} className={enabled ? "is-enabled" : ""}>
              <span className="admin-access-option-icon" aria-hidden="true">{permission.icon}</span>
              <div><b>{permission.label}</b><small>{permission.detail}</small></div>
              <span className={enabled ? "admin-access-state is-on" : "admin-access-state"}>{enabled ? "ON" : "OFF"}</span>
              <button type="button" role="switch" aria-label={`${permission.label} access`} aria-checked={enabled} className={enabled ? "admin-access-switch is-on" : "admin-access-switch"} onClick={() => setDraft((previous) => enabled ? previous.filter((item) => item !== permission.key) : [...previous, permission.key])}><span /></button>
            </article>;
          })}
        </div>
        <footer>
          <button type="button" className="admin-secondary" disabled={saving} onClick={() => setOpen(false)}>Cancel</button>
          <button type="button" className="admin-primary" disabled={busy || saving} onClick={() => void save()}>{saving ? "Saving…" : "Save permissions"}</button>
        </footer>
      </section>
    </div>}
  </>;
}
