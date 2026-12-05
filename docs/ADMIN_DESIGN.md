# Admin console design update

Updated: 2026-12-05 (Asia/Kolkata)

## Menu structure

- **Workspace:** Dashboard
- **Marketplace:** Orders, Retailers, Products & Inventory
- **Operations:** Purchases, Finance, Delivery, Returns
- **Growth:** Reports, Promotions, Notifications
- **Administration:** Staff & Access, Activity log, Settings

Related pages stay grouped under their parent section: Inventory movements, Supplier directory, Payment ledger, Offers & Promotions, All user accounts, Support tickets, Categories & brands, Homepage card images, and Mobile App Home. Permission-scoped users only see the sections available to them.

## Visual system

- Green marks primary actions and approved/success states.
- Blue marks navigation, links, and informational states.
- Red marks errors and destructive actions.
- Overview metric cards use eleven distinct deep green, blue, red, orange, purple, and teal backgrounds with white labels, values, notes, and icons for clear contrast.
- The six lower dashboard panels use deeper aqua, slate, rose, lavender, cream, and steel backgrounds with dark readable content.
- Dashboard panel headings, descriptions, rows, table text, and quick actions have larger type for easier reading on desktop and mobile.
- Sidebar menu labels, icons, and related-page controls are larger, with taller touch targets on mobile.
- Shared styling gives each admin page the same readable tables, filters, forms, cards, status labels, focus states, dialogs, and responsive spacing.
- Desktop navigation uses grouped sidebar sections; mobile navigation scrolls horizontally and retains the selected section's related pages.

## Verification

- Root ESLint and TypeScript checks pass.
- The admin route returned HTTP 200 after the update.
- The production build generated its `.next/BUILD_ID` and route manifests.
