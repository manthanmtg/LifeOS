# AGENTS.md

This file provides consolidated guidance to all AI agents (Antigravity, Claude Code, Cascade, Cursor, etc.) working within this repository.

## Commands

- `pnpm dev` — Start dev server on `http://localhost:3091`
- `pnpm build` — Production build (includes memory fix)
- `pnpm start` — Start production server on `http://localhost:3091`
- `pnpm lint` — Run ESLint (`eslint` via flat config in `eslint.config.mjs`)
- `pnpm typecheck` — Run TypeScript type checking (includes memory fix)
- `pnpm test` — Run tests using Vitest with `NODE_ENV=test`
- `pnpm test:watch` — Run tests in watch mode with `NODE_ENV=test`
- `pnpm test:coverage` — Run tests with coverage report under `NODE_ENV=test`
- `pnpm test:ui` — Run tests with Vitest UI (does not set `NODE_ENV=test`)
- `pnpm format` — Format code with Prettier
- `pnpm format:check` — Check formatting with Prettier
- `pnpm check` — Run full CI check (lint, typecheck, build, test)
- Vitest v4 is the configured test framework

### Agent Guidelines

### Autonomous Prompt Runs

When executing files from `prompts/`, read `prompts/README.md` first and treat it as the run contract. For random autonomous runs, use `prompts/random_selector.md`, update `prompts/prompts_metadata.json` selection and terminal outcome counters in the same branch, include the selected prompt in the commit body, and keep the selected prompt's changes small enough for quick review. If a prompt cannot be completed safely, log the reason in `issues_to_look/` instead of inventing new policy.

- `prompts/random_selector.md` uses eligibility and scheduling from `prompts/prompts_metadata.json`: it selects only `enabled` and `autonomousSafe` prompts where `totalNoop < totalCompleted`, applies weighted selection with a three-run recency cooldown when more than three candidates exist, and treats `prompts_optimizer.md` as a rare (~1 in 25) maintenance run. A no-op may retry another eligible prompt up to `maxNoopRetries`, excluding prompts already tried in the run.
- For terminal outcomes, increment exactly one of `totalCompleted` / `totalNoop` / `totalFailed`, set `lastOutcome`, `lastCompletedAt`, and refresh the corresponding prompt and top-level `updatedAt` timestamps together.

### Quality Verification

**Whenever you make changes, once the feature is complete, run `pnpm check` to verify linting, types, build, and tests.** This ensures no regressions were introduced. At minimum, run `pnpm lint` and `pnpm format` before finishing your work.

### Architecture

Life OS is a Next.js 16 App Router application — a "shell" that dynamically renders a public portfolio and a private admin dashboard. It uses React 19, the MongoDB Node.js driver v7, Tailwind CSS v4, Zod v4, and Framer Motion v12.

The admin dashboard includes several core shell features:

- **Command Palette** (`src/components/ui/CommandPalette.tsx`) — Accessible via `Cmd+K` (or `Ctrl+K`), allows quick navigation to any module, the dashboard, or settings.
- **Zen Mode** (`src/components/ZenMode.tsx`) — A distraction-free mode that can be toggled to hide/show UI elements.
- **Global Module Search** (`src/components/shell/GlobalModuleSearch.tsx`) — Available in the sidebar, admin header, and dashboard for quickly finding modules.

### Polymorphic Data Layer

Module content records generally live in the MongoDB `content` collection using a discriminator pattern. Some supporting module data uses separate collections, such as `expense_space_shares` for expense-space share records:

- `module_type` — string discriminator (e.g., `"expense"`, `"blog_post"`, `"compass_task"`)
- `payload` — module-specific data validated by Zod schemas in `src/lib/schemas.ts`
- `is_public` — controls public visibility
- Timestamps (`created_at`, `updated_at`) are ISO strings managed by the API

Core workflows use these MongoDB collections: `system` (global config), `content` (module content records), `metrics` (analytics events), `ai_providers` (AI provider configuration and sync metadata), `notification_channels` (encrypted notification adapter connections), `notification_deliveries` (90-day delivery ledger), `notification_inbox` (in-app notices), `backup_schedules` (scheduled backup config and lease state), `backup_runs` (90-day backup execution ledger), `cli_credentials` (digest-only CLI PAT records), and `cli_device_logins` (10-minute CLI device-login state and sealed token handoff). See `src/lib/types.ts` for `SystemConfig` and `ContentDocument` interfaces.

### Module System

Each module is a self-contained folder under `src/modules/[name]/`. Its entry points can include:

- `AdminView.tsx` — CRUD interface, rendered at `/admin/[name]` via dynamic import
- `Widget.tsx` — Dashboard summary card for the admin bento grid at `/admin`
- `PublicView.tsx` (optional) — Read-only public view

The `src/registry.ts` maps module slugs to `ModuleConfig` (name, icon, defaultPublic, contentType, description, tags). The `src/lib/schemas.ts` has a `SchemaRegistry` mapping `contentType` strings to Zod schemas for validation.

The dynamic admin route (`src/app/admin/[module]/page.tsx`) rejects unregistered slugs with a 404, then imports `@/modules/${moduleName}/AdminView` at runtime, falling back to `_template/AdminView` if the import fails. Crop history uses a dedicated import so its view receives the server-side sharing flag.

### Widget Contract

Widgets are **compact, single-link dashboard tiles**, not mini-apps. `WidgetCard` grows with enlarged text instead of enforcing a fixed pixel cap or clipping overflow; interactive dashboard panels live separately alongside tiles in `src/components/dashboard/Panels.tsx` so controls are never nested inside a link. See `src/components/README.md` for Command Center layout and view details.

**Rules:**

1. Show one hero metric + at most one detail. That's the entire widget.
2. Use the compact primitives from `src/components/dashboard/widget-primitives.tsx`: `WidgetStat`, `WidgetHighlight`, `WidgetMiniStats`, `WidgetList`.
3. Fetch from `/api/widgets/summary` endpoints via `fetchWidgetSummary` — never pull full collections into a widget.
4. No interactive elements (buttons, forms, inputs) inside widgets. The whole card is clickable via `WidgetCard`'s `href` prop.
5. No `window.location` navigation — use `href` on `WidgetCard` instead.
6. Keep animations minimal; the card handles hover transitions.

**Recommended layouts (pick ONE per widget):**

- **A)** `WidgetStat` + `WidgetHighlight` — hero number + spotlight row
- **B)** `WidgetStat` + `WidgetMiniStats` — hero number + up to 3 mini stat cells
- **C)** `WidgetStat` + `WidgetList` — hero number + up to 2 list items
- **D)** `WidgetStat` alone — just the hero metric

Reference implementation: `src/modules/analytics/Widget.tsx`

### Adding a New Module

1. Register in `src/registry.ts` with slug, name, icon (Lucide React name), defaultPublic, contentType, description, and tags
2. Add a CLI catalog entry in `src/lib/cli/catalog.ts` or `src/lib/cli/catalog-extended.ts`; every registry module must be classified, including modules that are not yet available in the CLI.
3. Add Zod schema to `src/lib/schemas.ts` and register in `SchemaRegistry`
4. Create `src/modules/[name]/AdminView.tsx` — fetch data via `/api/content?module_type=<contentType>`
5. Create `src/modules/[name]/Widget.tsx` following the Widget Contract (see above) and add dynamic import to `src/app/admin/page.tsx`
6. Add icon to `IconMap` in `src/components/shell/AdminSidebar.tsx`, `src/components/shell/AdminHeader.tsx`, `src/components/shell/GlobalModuleSearch.tsx`, and `src/components/ui/CommandPalette.tsx`
7. For public modules: create `PublicView.tsx` and register it in `src/app/[module]/PublicModuleClient.tsx`

### Module Analytics

Follow [the analytics contract](src/modules/analytics/README.md#module-analytics-contract). Page visits, generic content writes, and CLI actions are instrumented centrally. Map secondary content types in `src/lib/metrics/server.ts`. Use `withModuleAnalytics` for dedicated write handlers or `recordMutation` after a confirmed write. Never duplicate these events in the browser or send payloads, IDs, credentials, or free text. Run `pnpm test src/lib/metrics` when extending a module.

### API Routes

- `/api/content` — GET (query by `module_type`, `is_public`) / POST (creates with Zod validation)
- `/api/content/[id]` — GET / PUT / PATCH / DELETE single item
- `/api/system` — GET / PUT global config
- `/api/auth/login` — POST password-based JWT login
- `/api/auth/logout` — POST clears the auth cookie
- `/api/widgets/summary` — GET compact per-module summaries for dashboard widgets
- `/api/module-info/[slug]` — GET module info markdown for admin module guidance
- `/api/portfolio/resume` — GET public resume PDF content from portfolio data
- `/api/metrics` — GET / POST analytics events
- `/api/db-stats` — GET database collection stats for admin diagnostics
- `/api/backups` — GET / PUT / POST scheduled and manual backup overview, schedule settings, and dispatch
- `/api/export` / `/api/import` — Backup and restore
- `/api/notifications/*` — Notification settings, channels (Telegram, Slack, Discord), deliveries, manual dispatch, encryption key, inbox, overview, and preview
- `/api/bills/*` — Bill, folder, move, and attachment operations backed by `content`
- `/api/ai-usage/*` — Provider, sync, limits, and debug operations backed by `ai_providers` and `content`
- Maintenance task CRUD uses `/api/content?module_type=maintenance_task`; there are currently no dedicated `/api/maintenance/*` route files.

### Auth & Middleware

`src/proxy.ts` is the Next.js middleware. It protects `/admin/*`, `/portfolio-preview`, admin-only API families (`/api/system`, `/api/portfolio/themes`, `/api/ai-usage`, `/api/backups`, `/api/export`, `/api/import`, `/api/db-stats`, `/api/widgets`, `/api/notifications`, `/api/maintenance`, `/api/module-info`, `/api/notes`, `/api/bills`, `/api/crop-history/`, `/api/binge`, `/api/warranty`, `/api/insurance/`, `/api/lending`, `/api/expense-spaces`, `/api/expenses`, `/api/health/`, `/api/fitness/`), GET `/api/metrics`, and non-GET `/api/content` requests using JWT tokens (jose library) stored in the `lifeos_token` HTTP-only cookie. The proxy allows GET requests to `/api/content` and its item routes through without authentication, but the route handlers restrict unauthenticated reads to public records and require admin authentication for certain module types even when marked public. Some domain-managed types must use their dedicated APIs.

`/api/maintenance` does not currently map to dedicated route files in `src/app/api`; maintenance tasks are read/written through `/api/content?module_type=maintenance_task`.

Before `DEV_BYPASS_AUTH` cookie synthesis, `/api/cli/v1` and its descendants exit early (bearer PAT auth only, no browser CSRF check), while `/api/backups` (exact path), `/api/admin/cli-token` and `/api/admin/cli-device` and their descendants, `/api/crop-history/shares`, and `/api/notes/shares` require a real signed admin session (`sub === "admin"` on shares). The middleware also adds private no-store, no-index, no-referrer, and nosniff headers on `/shared/crop-history/*`, `/shared/notes/*`, and `/shared/expense-space/*`, rejects methods other than GET and HEAD on shared crop-history and notes pages with HTTP 405, redirects authenticated users from `/` to `/admin` unless `?public=1` is present, redirects authenticated `/admin/login` visits to `/admin`, and requires an `Origin` or `Referer` header whose host matches the request host on non-GET/non-HEAD `/api/*` requests as CSRF protection.

Shared crop-history and note readers also receive `x-lifeos-crop-reader` or `x-lifeos-note-reader` request headers from the proxy. `src/app/layout.tsx` uses these to render a minimal reader layout and generic metadata without loading site branding or the analytics tracker.

### Key Files

- `src/lib/mongodb.ts` — Cached MongoClient singleton (global in dev for HMR)
- `src/lib/types.ts` — Shared TypeScript interfaces and ContentDocument structure
- `src/lib/schemas.ts` — Zod schemas and the `SchemaRegistry` for module payload validation
- `src/components/ui/CommandPalette.tsx` — Global command palette (Cmd+K)
- `src/components/ZenMode.tsx` — Zen mode provider and toggle
- `src/components/shell/GlobalModuleSearch.tsx` — Sidebar module search
- `src/components/shell/README.md` — Admin and public shell navigation, accessibility, and data-flow contracts
- `src/lib/auth.ts` — JWT sign/verify with jose
- `src/lib/api-response.ts` — `ApiSuccess`, `ApiError`, `ApiValidationError` helpers
- `src/lib/utils.ts` — `cn()` class merge utility
- `src/lib/seed.ts` — First-run DB seeder
- `src/hooks/useModuleSettings.ts` — Hook for per-module settings persisted in system config

### Loading States

Every data-fetching component must show a rich skeleton/shimmer loading state — never a blank screen or bare spinner. Shared skeleton components live in `src/components/ui/Skeletons.tsx` (`SkeletonBlock`, `WidgetSkeleton`, `DashboardSkeleton`, `AdminModuleSkeleton`, `ContentListSkeleton`, `BlogListSkeleton`, `BlogPostSkeleton`, `PublicModuleSkeleton`, `PortfolioSkeleton`, `FinanceListSkeleton`).

- **Widget components** — Track a `loading` state via `useState(true)`, set `false` in `.finally()`. Return an `animate-pulse` skeleton while loading.
- **Dynamic imports** — Always pass a `{ loading: () => <Skeleton /> }` option to `next/dynamic`. Note: Next.js requires this to be an **object literal**, not a shared variable.
- **Page-level loading** — Route segments use `loading.tsx` files (`src/app/admin/loading.tsx`, `src/app/(home)/loading.tsx`, `src/app/[module]/loading.tsx`, etc.) that Next.js renders during server-side navigation. Public blog routes do not have `src/app/blog/loading.tsx`; delayed navigation skeletons are rendered by `src/modules/blog/components/BlogLink.tsx`, and `src/app/blog/[slug]/reader-skeleton.tsx` provides the post-loading shell.
- **Client fetches** — Use `BlogListSkeleton`, `PublicModuleSkeleton`, etc. from the shared library instead of plain spinners.

When adding a new module, ensure both its `Widget.tsx` and `AdminView.tsx` follow this pattern. If a new page route is added, create a corresponding `loading.tsx`.

### CLI (lifeos)

Design contract, motivated by the [Harness CLI announcement](https://www.harness.io/blog/announcing-harness-cli) — **no deviation**:

1. **One binary, one grammar, one auth flow.** Every command is
   `lifeos <verb> <noun> [identifier] [flags]` with the core verbs
   `list`, `get`, `create`, `update`, `delete` plus named `run` actions.
   New module surfaces plug into that grammar; never add a second CLI, a
   parallel flag style, or a separate auth pattern for a module.
2. **The surface is self-describing.** `lifeos modules`, `lifeos describe
RESOURCE [ACTION]`, `--help` at every level, Levenshtein-based
   "did you mean" suggestions on typos, and `GET /api/cli/v1/capabilities`
   as the machine-readable action graph. Nothing is hidden; nothing fails silently —
   every error carries a code, a message and a hint.
3. **Closed, enumerable grammar for agents.** An agent can exhaustively
   enumerate every verb/action from the catalog. `lifeos fuzzy` is a
   human affordance only — machine callers must use the closed grammar with
   `--format json` and stable field names.
4. **Stable output contracts.** `--format` on every command; JSON success to
   stdout, the error envelope to stderr with empty stdout; lists carry
   `meta.nextCursor`; unknown server fields are tolerated.
5. **Deterministic exit codes** (0, 2–9, 130) so callers can tell a rejected
   operation (7) from a failed write (6) from transport (9).
6. **Same guardrails as the UI.** Every CLI call flows through the same
   dispatcher checks — feature flag, bearer PAT, catalog eligibility, module
   enablement, token mode — the CLI never gets a permission path the browser
   doesn't have. Structured rollout logs (`logCliAccess`) cover every call.
7. **Self-upgrading.** `lifeos update-self` fetches install-info from the
   configured server, verifies the published SHA-256 and reinstalls in
   place; the wheel ships with the app (`public/cli/`), so server and client
   upgrade together.

The repo ships a Python CLI (`cli/`, package and binary `lifeos`) backed by
first-party server routes (`/api/cli/v1/*`). Full agent-facing usage guide:
`cli/README.md` ("Using the CLI as an automation or agent"). Wire contract as
implemented: `docs/cli-api.md` — that document and `cli/README.md` are
authoritative; `cli_plan/` is the original design plan and is stale where
noted.

**File map**

- `src/lib/cli/catalog.ts` (with extended resources imported from `src/lib/cli/catalog-extended.ts`) — every module/action classified (`available` / `planned` / `ineligible` with reasons + waves). Registry parity with `src/registry.ts` is test-enforced in both directions.
- `src/lib/cli/dispatch.ts` — guarded dispatcher: feature flag → client-version check → bearer auth → catalog resolution → module enablement → token mode → handler. Emits structured rollout logs (`logCliAccess`).
- `src/lib/cli/token.ts` — named multi-token PAT lifecycle (per-token docs in `cli_credentials`, digest-only, one-time reveal, lazy "default" migration of the legacy singleton, cap of 10, rotate/revoke/delete); Settings → CLI renders the token manager, `/admin/cli/link` approves same-machine CLI logins (loopback delivery), and `/admin/cli/device` + `src/lib/cli/device.ts` run the cross-machine device flow (userCode approval, token parked encrypted, polled once).
- `src/lib/cli/version.ts` — version digests, keyset cursors, `stripUndefinedDeep` (BSON writes `undefined` as null; stripping keeps digests stable across round trips).
- `src/lib/cli/adapters/` — wave-A `expenses.ts`, generic wave-B `content.ts` CRUD, and dedicated per-module adapters.
- `src/app/api/cli/v1/*`, `src/app/api/admin/cli-token/*`, `src/app/api/admin/cli-device/*`, `src/app/api/cli/{wheel,install-info}/route.ts` — routes; `src/proxy.ts` routes `/api/cli/v1/*` before dev-bypass/CSRF handling and `/api/admin/cli-{token,device}/*` before dev-bypass (keeping CSRF checks on mutations).
- `src/components/settings/CliAccessSettings.tsx` — Settings → CLI panel (token lifecycle + install/update help modal); hidden when the feature is disabled.
- `public/cli/` — committed wheel + sdist served by the app; `cli/` — the Python client (`auth`, `commands`, `config`, `errors`, `fuzzy`, `http`, `output`, `update`).
- `cli/src/lifeos/render.py` — tty-aware Rich rendering for classic commands (piped output stays byte-identical plain text; `--format json` untouched).
- `cli/src/lifeos/ui/` — the `lifeos tui` Textual app (`context.py` AppContext, `data.py` server access, `app.py` LifeosApp, `screens/`, `widgets/`); shares `CliHttpClient` and catalog parsing with the classic grammar — never a second API path.

**Test commands**

- Server: `NODE_ENV=test pnpm vitest run src/lib/cli` (mock-Mongo based; helper in `src/lib/cli/__tests__/mongo-mock.ts`).
- Client: `cd cli && python -m pytest --cov=lifeos --cov-fail-under=90 && python -m ruff check .` (dev install: `pip install -e '.[dev]'`; pytest-asyncio + Textual's pilot drive the TUI end-to-end against an in-process fake server in `tests/fake_server.py`).
- End-to-end: use a disposable Mongo database, never a developer's configured one.

**Extension rules (enforced by tests — do not bypass)**

1. Moving an action from `planned` to `available` requires, in the same change: the adapter handler, the catalog descriptor (input schema, filters, requirements), and tests covering happy path + failure modes. `available` actions must resolve to exactly one handler and vice versa.
2. New registry modules must get a catalog entry in the same PR (registry-parity test fails otherwise).
3. `planned`/`ineligible` actions always carry a concrete `reason`; ineligible ones also carry a browser `uiHint`.
4. The client version in `src/lib/cli/release.ts` must match `cli/pyproject.toml` (and `lifeos.__version__`, test-pinned) **and** the committed artifacts in `public/cli/` — after a version bump run `cd cli && python -m build && cp dist/* ../public/cli/` or the release test fails.
5. Never log or echo record values, Authorization headers or token responses; rollout logs carry only ids, codes, status and duration.
6. **Naming contract.** The package, console script and binary are `lifeos`; the single source of truth is `cli/pyproject.toml` `[project.scripts]`. Renaming requires coordinated updates (pyproject, keyring service name, docs, server hints, this section) plus a client version bump so `update-self` propagates it — never rename ad-hoc.
7. **Client grammar/output changes ship together.** Any change to the grammar, flags, output shapes or exit codes requires, in the same PR: a client version bump, refreshed `public/cli/` artifacts, and matching updates to `cli/README.md` and `docs/cli-api.md`. The wheel ships inside the app, so one commit keeps server routes and client artifacts in lockstep.
8. **Fuzzy must stay enumerable.** Fuzzy command entries may only surface verbs/actions that exist in the catalog (for humans); they never become a second machine-callable grammar and never bypass dispatch eligibility checks.

## Code Style

- `"use client"` directive on all interactive components
- Tailwind CSS with `zinc-*` palette and CSS variable-based semantic colors
- **Semantic colors** — Never use hardcoded Tailwind color names. This includes `red-*`, `green-*`, `emerald-*`, `amber-*`, `yellow-*`, `rose-*`, `orange-*`, `purple-*`, `cyan-*`, `sky-*`, `indigo-*`, `teal-*`, `pink-*`, `violet-*`, `fuchsia-*`. Also never use `text-white` or `text-black` — use `text-zinc-50` / `text-zinc-950` instead, since the theme system remaps the zinc scale for light/dark modes. Only use the theme-aware semantic tokens defined in `src/app/globals.css`:
  - `success` / `success-muted` — positive states (active, completed, budget OK)
  - `warning` / `warning-muted` — caution states (pending, under review, approaching limit)
  - `danger` / `danger-muted` — negative states (errors, overdue, over budget, delete actions)
  - `accent` / `accent-hover` — primary action color
  - `zinc-50` through `zinc-950` — neutral scale (adapts to light/dark via CSS variables)
  - Each theme in `globals.css` redefines these variables so colors stay harmonious across themes
- Lucide React for all icons
- `cn()` from `@/lib/utils` for conditional class merging
- Components are self-contained with local state management
- Concise, lowercase commit messages

## Known Issues

### `tsc` OOM (Out of Memory)

The TypeScript compiler can hit Node's default heap limit (~1.5–2 GB) during type-checking, especially on memory-constrained servers. Common causes: large codebase, deeply inferred types (e.g., Zod's `.infer`), or `skipLibCheck: false` forcing type-checking of all `node_modules` `.d.ts` files.

**Fixes:**

- **Increase Node heap**: Already configured in `package.json` scripts (`--max-old-space-size=4096`).
- **Enable `skipLibCheck`**: Set `"skipLibCheck": true` in `tsconfig.json` `compilerOptions` (Done).
- **Narrow `include`**: Keep `tsconfig.json` focused on app-relevant TypeScript files (`src/**/*.ts(x)`, `next-env`/`next.config`, Vitest config) rather than the repo root (Done).
- **Add swap space**: On low-RAM servers, adding swap prevents hard OOM kills.

## Visual Verification with Playwright MCP

After making UI changes, use the **Playwright MCP** to visually verify that nothing is broken. This is the preferred way to catch layout regressions, styling issues, and broken interactions.

### Prerequisites

- The app must be running locally on `http://localhost:3091`
- A valid `.env.local` with `MONGODB_URI`, `ADMIN_PASSWORD`, and `JWT_SECRET`

### Step-by-Step

1. **Start the dev server** (if not already running):

   ```bash
   pnpm dev
   ```

   Wait until you see `✓ Ready` in the output.

2. **Navigate to the page under test** using Playwright MCP's `browser_navigate`:
   - Public home: `http://localhost:3091`
   - Admin dashboard: `http://localhost:3091/admin`
   - Specific module: `http://localhost:3091/admin/<module-slug>`
   - Public blog: `http://localhost:3091/blog`

3. **Log in** (for admin pages):
   - Navigate to `http://localhost:3091/admin` — it will redirect to the login page.
   - Use `browser_type` to fill in the admin password from `.env.local` and submit.
   - Alternatively, navigate to the login page and complete the auth flow.

4. **Take screenshots** using `browser_screenshot` to capture the current state of the page. Do this:
   - After login, on the admin dashboard
   - On the specific module page you modified
   - At different viewport sizes (use `browser_resize` if available) to verify responsiveness

5. **Interact and verify**:
   - Use `browser_click` to open modals, toggle states, or trigger actions
   - Take a screenshot after each interaction to confirm the UI responds correctly
   - Check for: broken layouts, overlapping elements, missing data, console errors

6. **Stop the dev server** when done.

### Key Pages to Check

| Page              | URL             | What to verify                                     |
| ----------------- | --------------- | -------------------------------------------------- |
| Dashboard         | `/admin`        | Widget grid renders, no overflow, all widgets load |
| Modified module   | `/admin/<slug>` | CRUD works, forms render, data displays            |
| Public home       | `/`             | Portfolio renders, no auth required                |
| Blog (if changed) | `/blog`         | Post list loads, post detail renders               |

### Tips

- Always screenshot **before and after** your changes if possible — compare visually.
- Check both **desktop** and **mobile** viewports (resize to ~375px width for mobile).
- If a page shows a loading skeleton that never resolves, there's likely a data-fetching or API error.

## Environment Variables

Required in `.env.local`: `MONGODB_URI`, `ADMIN_PASSWORD`, `JWT_SECRET`

Optional for notification channels and dispatch: `NOTIFICATION_ENCRYPTION_KEY`
(base64 32-byte key; generate with `openssl rand -base64 32`). If omitted,
admin Settings → Notifications can generate and store
`notificationEncryptionKey` in MongoDB (`system`). For shared secret-box
encryption (such as CLI device-login tokens), `src/lib/secret-box.ts` checks
`LIFEOS_SECRET_KEY`, then `NOTIFICATION_ENCRYPTION_KEY`, then
`system.notificationEncryptionKey`.

Other optional flags and overrides (see `.env.local.example`):
`DEV_BYPASS_AUTH` (`"true"` or `"1"` to skip login in `development`, excluding
routes checked before bypass in `src/proxy.ts`), `LIFEOS_CLI_ENABLED` (on by
default; `"false"` disables `/api/cli/*` and `/api/admin/cli-{token,device}/*`),
`LIFEOS_CLI_WHEEL_URL` (override redirect target for `/api/cli/wheel`),
`LIFEOS_APP_ORIGIN` (base URL for links in notification messages),
`LIFEOS_NOTIFICATION_WORKER` (`"on"` / `"off"` override for the background
worker; defaults on in production and off in development), and
`CROP_HISTORY_SHARING_ENABLED` (defaults to `"true"`; any other value disables
Crop History sharing).
