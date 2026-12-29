# Calculators Module

## Overview

The **Calculators** module provides a configurable catalog of finance and utility calculators for the public site. Admin users control which categories and calculator tools are visible; all pages render from that visibility config.

The calculator catalog itself is defined in `src/modules/calculators/catalog.ts` and is **static code data**. User-facing visibility is stored as module settings under the global system config key `calculatorsSettings`.

## Registration

- **Module slug**: `calculators`
- **Registry name**: `Calculators`
- **Icon**: `Calculator`
- **Default visibility**: `false`
- **Primary content type**: `calculator_profile`
- **Admin route**: `/admin/calculators`
- **Public route**: `/calculators`
- **Dashboard widget**: `/admin` tile via `src/modules/calculators/Widget.tsx`

## Data Contracts

### Settings Storage (`/api/system`)

`useModuleSettings` persists module settings in `SystemConfig` under key `calculatorsSettings`.

- **Route (read/write)**: `/api/system` (admin-protected)
- **Content schema**: `CalculatorProfileSchema` validates `calculator_profile` payloads. The settings UI instead saves an object under `calculatorsSettings`; `/api/system` does not apply that content schema to the settings object.

| Field                | Type                      | Notes                                                                                                                      |
| -------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `enabledCategories`  | `Record<string, boolean>` | Optional map of calculator category IDs (`core`, `debt`, `tax`, `returns`, `conversion`, `utilities`) to visibility flags. |
| `enabledCalculators` | `Record<string, boolean>` | Optional map of individual calculator IDs to visibility flags (e.g., `sip`, `emi`, `cagr`, etc.).                          |
| Additional keys      | `unknown()`               | Additional keys are currently tolerated for forward compatibility.                                                         |

### Static Catalog (Non-persistent)

The calculator tool definitions are static in `src/modules/calculators/catalog.ts` and include:

- `CALCULATOR_CATEGORIES`: six category groups.
- `CALCULATOR_DEFINITIONS`: 28 calculator definitions.
- `CalculatorDefinition` and `CalculatorInputDefinition` types in `src/modules/calculators/types.ts`.

## Features

- **Admin controls**:
  - Load/sync persisted visibility settings from system config.
  - Toggle each category and each calculator independently.
  - Open Visibility to filter or toggle tools. Bulk actions are available when the filters are clear.
  - Review the effective visible count, then use Save changes to apply the draft or Cancel to discard it.
  - The admin catalog doubles as the public preview and retains the last confirmed settings if a save fails. The dialog stays open so the save can be retried.
  - If settings cannot be loaded, the page offers a reload instead of showing an unconfirmed catalog.
- **Widget behavior**:
  - Dashboard card reads the same settings via `useModuleSettings`.
  - Shows enabled calculator count and mini-stats by category (Investing, Debt, Tax).
  - Deep-link target is `/admin/calculators`.
- **Public behavior**:
  - The server reads `calculatorsSettings` and passes only known, visible calculator IDs to the public view; visitors do not need access to `/api/system`.
  - Search and category filtering over all enabled calculators.
  - A focused calculator dialog computes and renders results client-side.
  - Results expose primary value, optional secondary value, and a concise breakdown.
  - URL is `/calculators`, no extra query parameters required for baseline navigation.
  - Disabling a category hides its calculators without overwriting their individual visibility choices.

## Data Flow

```mermaid
flowchart LR
  AdminView["/admin/calculators"] --> |read settings| SystemAPI["/api/system"]
  SystemAPI --> SystemDoc["system config: calculatorsSettings"]
  SystemDoc --> Widget["Admin widget"]
  SystemDoc --> |server-side visibility filter| PublicView["/calculators"]
  PublicView --> Catalog["catalog.ts + visible calculator IDs"]
  Catalog --> Rendering["CalculatorCard renderers"]
```

## API Notes

```http
GET /api/system
PUT /api/system
Content-Type: application/json
```

`PUT` accepts base system fields and module settings keys ending in `Settings`. A settings object replaces the stored object for that key. Missing calculator and category flags default to enabled; explicitly setting a category to `false` hides all its calculators.

Example body to disable the debt category and the SIP calculator while leaving other flags at their defaults:

```json
{
  "calculatorsSettings": {
    "enabledCategories": {
      "debt": false
    },
    "enabledCalculators": {
      "sip": false
    }
  }
}
```

## Core Files

- `src/modules/calculators/AdminView.tsx` — admin configuration UI.
- `src/modules/calculators/Widget.tsx` — dashboard widget and loading path.
- `src/modules/calculators/PublicView.tsx` — searchable public catalog and calculators.
- `src/modules/calculators/catalog.ts` — canonical calculator catalog and formulas.
- `src/modules/calculators/types.ts` — category, input, and result type contracts.
- `src/modules/calculators/info.md` — short user-oriented feature notes.
