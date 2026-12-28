# Shell Components (`src/components/shell`)

Navigation chrome and layout primitives shared across the private admin workspace (`/admin/*`) and public portfolio routes (`/`, `/blog`, `/[module]`, `/resume`).

## File Map

| File                     | Exports                                                        | Responsibility                                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AdminNavigation.tsx`    | `default` (`AdminLink`), `AdminNavigation`, `useAdminNavigate` | Optimistic navigation context, top progress bar / status pill, and `/admin/*` link wrapper that respects unsaved-change guards                                        |
| `AdminSidebar.tsx`       | `default` (`AdminSidebar`), `ADMIN_SIDEBAR_CACHE_KEY`          | Desktop collapsible sidebar and mobile slide-over drawer with cached module ordering, pinning, domain grouping, inbox button, settings, public view, and logout       |
| `AdminHeader.tsx`        | `default` (`AdminHeader`)                                      | Mobile unified top bar (hamburger, responsive quick-access shortcuts with overflow menu, inbox, quick capture) and desktop quick-access bar with search and `⌘K` hint |
| `GlobalModuleSearch.tsx` | `default` (`GlobalModuleSearch`)                               | Fuzzy module combobox (`default`, `sidebar`, and `header` variants) with match highlighting, keyboard navigation, and unsaved-change checks                           |
| `PublicHeader.tsx`       | `default` (`PublicHeader`)                                     | Sticky public navigation bar with scroll-responsive compaction, dynamic public module links (excluding `portfolio`), Admin link, and animated mobile dropdown         |
| `PublicFooter.tsx`       | `default` (`PublicFooter`)                                     | Public footer displaying Life OS attribution, filtered social links, and copyright year                                                                               |
| `footer-links.ts`        | `SocialLink`, `getRenderableSocialLinks`                       | Shared type and filter removing social link entries missing `platform` or `url`                                                                                       |

## Architecture & Data Flow

```mermaid
flowchart LR
  AdminLayout["src/app/admin/layout.tsx"] --> Nav["AdminNavigation"]
  Nav --> Sidebar["AdminSidebar"]
  Nav --> Header["AdminHeader"]
  Sidebar --> Search["GlobalModuleSearch (sidebar)"]
  Header --> HeaderSearch["GlobalModuleSearch (header)"]
  AdminPage["src/app/admin/page.tsx"] --> DefaultSearch["GlobalModuleSearch (default)"]
  Sidebar --> System["fetchSystem()"]
  Header --> System
  Search --> System
  Sidebar --> Inbox["InboxButton"]
  Header --> Inbox
  PublicRoutes["Public pages & loading shells"] --> PubHeader["PublicHeader"]
  PublicRoutes --> PubFooter["PublicFooter"]
  PubFooter --> FooterLinks["footer-links.ts"]
```

## Admin Shell Contracts

### `AdminNavigation` & `AdminLink` (`AdminNavigation.tsx`)

- Wraps the admin tree in a React context providing `navigate(href)` backed by `startTransition` and `useOptimistic`.
- Renders a `role="status"` progress bar and pill (`Opening {destination}…`) positioned above drawers and menus (`z-[250]`) until the route transition settles.
- `AdminLink` (default export) intercepts navigation via Next.js `<Link onNavigate>` — which runs after click handlers such as unsaved-change guards — only when all of the following hold:
  - inside an `AdminNavigation` provider,
  - `href` is a string matching `/^\/admin(?:[/?#]|$)/`,
  - `onNavigate`, `replace`, and `scroll` props are omitted.
- `useAdminNavigate()` returns the transition-aware navigator inside the provider, falling back to `router.push`.

### `AdminSidebar` (`AdminSidebar.tsx`)

- Persists UI preferences in `localStorage` (all reads/writes fail silently when unavailable):
  - `lifeos-admin-sidebar-order-v1` (`ADMIN_SIDEBAR_CACHE_KEY`) — cached ordered module slugs shown while `fetchSystem()` loads.
  - `sidebar.compact` — `"1"` / `"0"` collapsed desktop width (`w-[76px]` vs `w-60`).
  - `sidebar.groups` — `"1"` / `"0"` domain grouping toggle (`Pinned`, `Money`, `Wellness`, `Work`, `Library`, fallback `Home & outdoors`).
  - `sidebar.pins` — JSON array of pinned `/admin/<slug>` hrefs.
- Updates `<link rel="icon">` and `<link rel="apple-touch-icon">` when `config.site_icon` is set.
- Opens the mobile drawer (`useDialogAccessibility` with `Escape` and backdrop dismiss) when receiving the window event `"open-mobile-sidebar"`.
- Marks all chrome containers with `data-zen-chrome` so Zen Mode can hide them.
- Syncs `IconMap` with `src/registry.ts` whenever new module icons are added.

### `AdminHeader` (`AdminHeader.tsx`)

- Fetches `pageVisits` and `moduleRegistry` via `fetchSystem()`, excludes disabled modules (`enabled === false`), sorts by visit count descending, and keeps the top **8** shortcuts.
- On mobile, uses `ResizeObserver` to compute how many square tap targets fit in the quick-access row and moves overflow items into `ActionMenu` ("More shortcuts").
- Dispatches two browser events:
  - `"open-mobile-sidebar"` — from the hamburger button (handled by `AdminSidebar`).
  - `"quick-capture-note"` — from the quick-capture button (rendered only when `notes` is enabled).
- Hides the desktop header on `/admin` where the Command Center provides its own layout.
- Marks both mobile and desktop wrappers with `data-zen-chrome`.

### `GlobalModuleSearch` (`GlobalModuleSearch.tsx`)

- Accepts `{ initialConfig?: SystemConfig | null; onSelect?: () => void; variant?: "default" | "sidebar" | "header" }`.
- Skips calling `fetchSystem()` when `initialConfig` is explicitly passed (including `null`).
- Uses `getOrderedAdminModules()` and `getModuleSearchResults()` / `highlightText()` for fuzzy matching, returning up to **8** results with a query and **6** when empty.
- Supports `ArrowDown`, `ArrowUp`, `Escape`, and `Enter`; `Enter` checks `canNavigate()` from `@/hooks/useUnsavedChanges` before calling `useAdminNavigate()`.
- Resets query and closes the listbox whenever `pathname` changes, and announces result count via a `role="status"` live region.

## Public Shell Contracts

### `PublicHeader` (`PublicHeader.tsx`)

- Accepts `{ initialUserName?: string; publicModules?: PublicModuleLink[] }`.
- Filters out `slug === "portfolio"` from the navigation bar (the title links to `/`) and appends an `Admin` link pointing to `/admin/login`.
- Switches to compact scrolled styling when `window.scrollY > 60`.

### `PublicFooter` & `footer-links.ts`

- Accepts `{ socialLinks?: SocialLink[] }` and filters entries with `getRenderableSocialLinks()` so incomplete links (missing `platform` or `url`) are omitted.
- Renders copyright year with `suppressHydrationWarning`.

## Example Usage

```tsx
import { AdminNavigation } from "@/components/shell/AdminNavigation";
import AdminSidebar from "@/components/shell/AdminSidebar";
import AdminHeader from "@/components/shell/AdminHeader";
import GlobalModuleSearch from "@/components/shell/GlobalModuleSearch";
import PublicHeader from "@/components/shell/PublicHeader";
import PublicFooter from "@/components/shell/PublicFooter";

// Admin layout
<AdminNavigation>
  <AdminSidebar />
  <main>
    <AdminHeader />
    {/* page content */}
  </main>
</AdminNavigation>

// Dashboard hero search
<GlobalModuleSearch variant="default" initialConfig={config} />

// Public layout
<PublicHeader initialUserName="Life OS" publicModules={publicModules} />
<PublicFooter socialLinks={socialLinks} />
```

## Consumers

- [`src/app/admin/layout.tsx`](../../app/admin/layout.tsx) — mounts `AdminNavigation`, `AdminSidebar`, and `AdminHeader`.
- [`src/app/admin/page.tsx`](../../app/admin/page.tsx) — renders `GlobalModuleSearch`.
- Public pages and loading shells (`src/app/(home)/loading.tsx`, `src/app/[module]/PublicModuleClient.tsx`, `src/app/[module]/loading.tsx`, `src/app/blog/(index)/page.tsx`, `src/app/blog/[slug]/page.tsx`, `src/app/blog/[slug]/reader-skeleton.tsx`, `src/app/resume/loading.tsx`, and `src/modules/portfolio/View.tsx`) — render `PublicHeader` and `PublicFooter`.
- [`src/lib/public-data.ts`](../../lib/public-data.ts) and [`src/app/[module]/PublicModuleClient.tsx`](../../app/%5Bmodule%5D/PublicModuleClient.tsx) — import `SocialLink` from `footer-links.ts`.
- Dashboard, notification, settings, UI, and module components (`WidgetCard.tsx`, `Panels.tsx`, `Inbox.tsx`, `CliAccessSettings.tsx`, `Routes.tsx`, `CommandPalette.tsx`, and module views) — import `AdminLink` or `useAdminNavigate` from `AdminNavigation.tsx`.

## Tests

Run the focused unit tests for this directory:

```bash
NODE_ENV=test pnpm vitest run src/components/shell
```
