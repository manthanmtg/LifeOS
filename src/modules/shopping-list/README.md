# Shopping List Module

A practical shopping list manager for grocery and household runs with mobile-first list creation, smart item parsing, quick checkoffs, and completed-item cleanup.

## Overview

The module stores shopping lists in the shared `content` collection using the discriminator pattern (`module_type = "shopping_list"`). It is registered as `shopping-list` in `src/registry.ts` (`defaultPublic: false`, icon `ShoppingBag`).

### Core behavior

- Accessible tabs (`role="tablist"`) separate **active** and **completed** lists.
- Open **New list** to create a blank list or customize one of four optional templates. Search by title or item name; `filterLists` sorts results newest-first by `created_at`.
- Add items with free-text parsing via `parseSmartEntry`, paste multiple lines, or choose suggestions. Edit list titles and individual item names, quantities and units in place.
- On phones, sticky filters switch between remaining and purchased items, with search, one-step undo and an add-items sheet. On desktop, remaining and purchased items are split into separate sections; the **Purchased** section is collapsible (`aria-expanded` / `aria-controls`) and includes a **Clear** action.
- Lists can be marked complete/restored, duplicated, and deleted (with confirmation dialog) from admin screens.
- `useShoppingLists` applies edits optimistically and serializes PUTs per list against the last successful payload. Failed edits roll back and show an error toast. Deletes wait for confirmation from the API.
- Loading states render a 6-card skeleton (`ShoppingListSkeleton`).

## Data Schema

Payload is validated with `ShoppingListSchema` in `src/lib/schemas.ts` (all string fields except `completed_at` are trimmed).

| Field          | Type             | Constraints / Default                  |
| -------------- | ---------------- | -------------------------------------- |
| `title`        | `string`         | Required, trimmed, 1–200 characters    |
| `items`        | `ShoppingItem[]` | Defaults to `[]`                       |
| `is_completed` | `boolean`        | Defaults to `false`                    |
| `completed_at` | `string`         | Optional ISO date-time string          |
| `notes`        | `string`         | Optional, trimmed, max 2000 characters |

### `ShoppingItem`

| Field       | Type      | Constraints / Default                |
| ----------- | --------- | ------------------------------------ |
| `id`        | `string`  | Required, trimmed, 1–100 characters  |
| `name`      | `string`  | Required, trimmed, 1–100 characters  |
| `quantity`  | `string`  | Optional, trimmed, max 50 characters |
| `unit`      | `string`  | Optional, trimmed, max 20 characters |
| `purchased` | `boolean` | Defaults to `false`                  |

## API Contract

- Fetch all lists:
  - `GET /api/content?module_type=shopping_list`
- Create list:
  - `POST /api/content`
  - body: `{ module_type: "shopping_list", is_public: false, payload }`
  - `payload` must match `ShoppingListPayload`
- Update list:
  - `PUT /api/content/:id`
  - body: `{ payload }`
- Delete list:
  - `DELETE /api/content/:id`

### Dashboard Widget Summary

`Widget.tsx` calls `fetchWidgetSummary` against:

- `GET /api/widgets/summary?module_type=shopping_list`

The endpoint returns:

```json
{
  "total": 4,
  "openCount": 2,
  "remaining": 7
}
```

- `total`: total number of shopping list documents.
- `openCount`: number of lists where `is_completed` is falsy.
- `remaining`: count of unpurchased items across open lists.

The widget uses an `AbortController` for cleanup, animates with `framer-motion`, displays a remaining-item highlight (`"No lists yet"`, `"Ready for the next trip"`, `"Nothing left to buy"`, or `"<n> left to buy"`), and renders a warning state (`"Unable to load shopping lists"` / `"Open Shopping List to retry"`) if the summary fetch fails.

## Feature Notes

- **Smart entry parsing** (`parseSmartEntry`) supports decimals and optional separators:
  - quantity-first (`"10 eggs"`, `"2kg Milk"`)
  - name-first (`"Milk 2 ltr"`, `"Apples, 1.5kg"`)
- **Duplicate flow** appends `"(Copy)"` to the title, resets `is_completed` to `false`, clears `completed_at`, and resets every item's `purchased` flag to `false`.
- **Suggestions** (`buildSuggestionNames`) aggregate items from other lists (counting each item name once per list), exclude items already on the selected list, sort by frequency then alphabetically, and return up to 4 common picks.
- **Item IDs** (`createItemId`) use `crypto.randomUUID()` with a timestamp + random fallback.
- **Date formatting** (`formatUpdatedDate`) uses `Intl.DateTimeFormat` and returns `"Unknown date"` for invalid timestamps.
- **Accessibility**: explicit `aria-label`s on icon buttons and inputs, `role="tablist"` / `aria-selected` view tabs, `aria-pressed` item toggles, `aria-expanded` / `aria-controls` on the collapsible purchased section, and `focus-visible` ring styles.

## Example Usage

### `parseSmartEntry`

```ts
import { parseSmartEntry } from "@/modules/shopping-list/helpers";

parseSmartEntry("10 eggs");
// { name: "eggs", quantity: "10", unit: undefined }

parseSmartEntry("Milk 2 ltr");
// { name: "Milk", quantity: "2", unit: "ltr" }

parseSmartEntry("Apples, 1.5kg");
// { name: "Apples", quantity: "1.5", unit: "kg" }
```

### `summarizeList`

```ts
import { summarizeList } from "@/modules/shopping-list/helpers";

const payload = {
  title: "Weekend Groceries",
  items: [
    { id: "1", name: "Milk", purchased: true },
    { id: "2", name: "Bread", purchased: false },
  ],
  is_completed: false,
};

summarizeList(payload);
// { totalItems: 2, purchasedItems: 1, remainingItems: 1, completionPercent: 50 }
```

### Filter lists by tab and search

```ts
import { filterLists } from "@/modules/shopping-list/helpers";

const active = filterLists(lists, "active", "grocer");
const completed = filterLists(lists, "completed", "");
```

## Local Files

- `AdminView.tsx` — Shell connecting `useShoppingLists`, grid/detail views, delete confirmation dialog, and toasts.
- `Widget.tsx` — Compact Bento Grid widget fetching `/api/widgets/summary?module_type=shopping_list` with error fallback.
- `hooks/useShoppingLists.ts` — API CRUD hook with optimistic updates, error rollback, and toast state.
- `helpers.ts` — `createItemId`, `parseSmartEntry`, `summarizeList`, `filterLists`, `partitionItems`, `buildSuggestionNames`, and `formatUpdatedDate`.
- `types.ts` — TypeScript interfaces for items, payloads, documents, parsed entries, summaries, and tabs.
- `components/ShoppingListHeader.tsx` — Illustrated module header, remaining count and New list button.
- `components/ShoppingListGridView.tsx` — Accessible tabs, search, responsive card grid, retry and empty states.
- `components/NewListDialog.tsx` — List name form and optional templates with item selection. Illustrations live in `public/shopping-list/`.
- `components/ShoppingEditor.tsx` — Rename a list or edit an item.
- `components/ListActions.tsx` — Duplicate and delete menu.
- `components/MobileChecklist.tsx` — Phone checklist, item search, undo and add-items sheet.
- `components/QuickAdd.tsx` — Shared free-text entry and suggestions.
- `components/ShoppingListDetailView.tsx` — Detail header actions, quick-add form with live Smart Preview, and item sections.
- `components/ItemSection.tsx` — Remaining and purchased items with check-off, edit and remove actions.
- `components/ListCard.tsx` — List summary card with item preview, progress, updated date and actions menu.
- `components/ShoppingListSkeleton.tsx` — 6-card loading shimmer built with `SkeletonBlock`.
- `info.md` — Module guidance markdown served in the admin UI.
- `__tests__/AdminView.test.tsx` and `__tests__/helpers.test.ts` — Unit tests for helpers and admin view behavior.
