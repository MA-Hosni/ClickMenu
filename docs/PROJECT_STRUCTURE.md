# Project structure

The Next.js App Router lives at the repository root; there is no src/ directory.

    app/
      admin/{categories,login,menu,orders,qr,restaurant,tables}/page.tsx
      admin/layout.tsx
      admin/page.tsx
      api/
        admin/
          catalog/route.ts
          catalog/review/route.ts
          dine-in/orders/route.ts
          dine-in/orders/{[id],summary}/route.ts
          images/route.ts
          images/cleanup/route.ts
          orders/route.ts
          tables/route.ts
          tables/[id]/route.ts
          tables/[id]/{recover,rotate}/route.ts
        auth/{login,signout}/route.ts
        {catalog,me,orders}/route.ts
        dine-in/orders/route.ts
        dine-in/orders/[id]/tracking/route.ts
        health/db/route.ts
        health/live/route.ts
        images/[id]/route.ts
      menu/page.tsx
      t/[token]/page.tsx
      track/[orderId]/page.tsx
      page.tsx
      layout.tsx
      auth.ts
      globals.css
    components/
      admin/{auth,categories,layout,menu,orders,qr,restaurant,tables}/
      customer/{menu,ordering,restaurant,shared}/
      ui/
    features/
      admin/
      catalog/
        images/
      orders/
        legacy/
      storefront/
      tables/
    db/
    drizzle/
    lib/
    public/
    scripts/
    tests/

## Responsibilities

### app/

Owns App Router conventions: route page.tsx files, layouts, metadata, and HTTP route handlers. Customer routes are /, /menu, /t/[token], and /track/[orderId] (order status tracking). Staff sign in at /admin/login to access /admin/menu, /admin/categories, /admin/orders, /admin/restaurant, /admin/history and /admin/tables. For authenticated staff /admin redirects to /admin/tables and /admin/qr redirects to /admin/tables?manage=1.

The isolated runner generates browser-test routes outside the production app. Harness source lives in `tests/browser/`.

app/auth.ts is the framework-specific adapter that reads Next.js request headers and delegates administrator session lookup to features/admin/auth/.

### app/api/

Owns HTTP method handling, request parsing, same-origin checks, authentication boundaries, and response status codes. Keep HTTP contracts here; delegate reusable validation and data operations to features or lib.

### components/admin/

Admin-only presentation grouped by auth, categories, layout, menu, orders, restaurant, tables, and qr. `components/admin/qr/QrPage.tsx` is only a redirect shim for the retired `/admin/qr` URL. Shared catalog state and admin localization come from features/admin.

The orders folder is split by responsibility: `OrdersPage.tsx` owns the switch between the live board and the past-order archive, `DineInOrdersPanel.tsx` owns the board and its polling, `DineInOrdersSummary.tsx` renders the board figures, `DineInOrderTicket.tsx` renders one order, `DineInOrderDetailDrawer.tsx` renders the full order, and `HistoricalOrders.tsx` reads the searchable archive.

### components/customer/

Customer presentation grouped under restaurant, menu, ordering (including cart presentation), and shared components. Route definitions remain in app/.

### components/ui/

Generic interface primitives without ClickMenu-specific business behavior. The configured shadcn style is `base-maia`, with `@base-ui/react` as its underlying component implementation. Tailwind CSS v4 utilities and semantic theme tokens are available through the PostCSS integration and `app/globals.css`.

### features/admin/

Owns the one AdminProvider, catalog lifecycle and save reconciliation, the admin orders board controllers and card actions, and admin localization under features/admin/i18n/. Order UI state remains independent of catalog state.

Administrator password/session logic and its PostgreSQL auth store live in features/admin/auth/. app/auth.ts remains the Next.js headers adapter used by protected handlers.

### features/catalog/

Owns catalog validation, operations, singleton persistence, public catalog response logic, and catalog image workflows. The app/ route files still own their public URLs and HTTP contracts.

### features/tables/

Owns table-token operations, table persistence, and reusable table API handler factories. Route handlers remain under app/api/admin/tables/.

### features/orders/

Owns the normalized dine-in order domain on the server side: request canonicalization, catalog-derived pricing, persistence, the list/detail/status queries, the dashboard summary, customer tracking, and tracking-token recovery.
The preserved legacy order-history implementation lives in features/orders/legacy/ and remains separate from normalized orders.

### features/storefront/

Owns storefront catalog/cart and checkout hooks plus customer translations under features/storefront/i18n/. Feature modules must not import from app/ or components/.

### lib/

Shared types, money and text utilities, request security, rate limiting, cryptographic helpers, and generic infrastructure adapters. Keep React UI out of lib. Database-dependent modules must remain server-only. `lib/legacy-restaurant-key.ts` remains a documented temporary exception used only by the legacy order store.

### db/

Drizzle schema and database clients. db/schema.ts defines the PostgreSQL tables; db/index.ts selects Neon by default or an explicitly configured local node-postgres client, with the driver choice, pool, and transaction helpers in db/driver-config.ts, db/pool.ts, and db/transaction.ts.

### drizzle/

Committed SQL migrations and Drizzle metadata. Update the schema and generate/review a migration only when a schema change is requested.

## Where to put changes

- New route: app/<segment>/page.tsx or the relevant App Router special file.
- Admin UI: components/admin/<feature>/.
- Customer UI: components/customer/<feature>/.
- Generic primitive: components/ui/.
- Business logic: the owning feature or shared lib module.
- Feature hooks/state: features/admin/, features/orders/, or features/storefront/.
- Translations: the feature's i18n/ directory.
- Database operations: server-only modules in the owning feature using db/.
- Tests: tests/<domain>/ with *.test.mjs files.

Keep dependencies directed inward: app may compose components and features; components may depend on features and lib; features may depend on features, lib, and the shared db/schema constants, but not app or components.
