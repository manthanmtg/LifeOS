# Wishlist Module

Private Life OS module (`slug: "wishlist"`, `name: "Wishlist"`, `icon: "Gift"`, `defaultPublic: false`, `contentType: "wishlist_list"`) for organizing named wishlists, planned purchases, gift ideas, target deal prices, and explicit wish reminders.

- **Admin route:** `/admin/wishlist` (supports `?wish=<id>` deep links to open a wish detail dialog)
- **Registry entry:** `src/registry.ts` (`wishlist`)
- **CLI resources:** `wishlist` and `wishlist.items` (defined in `src/lib/cli/catalog.ts`, handled by `src/lib/cli/adapters/wishlist.ts`)
- **Notification source:** `wishlist_item` (`src/lib/notifications/sources/wishlist.ts`)

## Data Schema

All records live in the shared MongoDB `content` collection using the discriminator pattern, validated by `SchemaRegistry` in `src/lib/schemas.ts`.

### `wishlist_list` (`WishlistListSchema`)

| Field         | Type / Constraint                                                                                     | Default | Description                           |
| ------------- | ----------------------------------------------------------------------------------------------------- | ------- | ------------------------------------- |
| `title`       | `string` (trimmed, 1–120 chars, required)                                                             | —       | Folder/list display name              |
| `description` | `string` (trimmed, max 500, optional)                                                                 | —       | Optional list description             |
| `icon`        | `"Gift" \| "Cpu" \| "PawPrint" \| "House" \| "Plane" \| "BookOpen" \| "Headphones" \| "Heart"` (opt.) | auto    | Folder icon (`FOLDER_ICONS`)          |
| `color`       | `"accent" \| "warning" \| "success" \| "danger"` (optional)                                           | auto    | Folder accent token (`FOLDER_COLORS`) |
| `occasion`    | `string` (trimmed, max 80, optional)                                                                  | —       | Event or occasion label               |
| `target_date` | `YYYY-MM-DD` (`CalendarDateSchema`, optional)                                                         | —       | Optional target date                  |
| `budget`      | `number` (`>= 0`, optional)                                                                           | —       | Optional budget cap for active wishes |
| `currency`    | 3-letter uppercase ISO code (`CurrencyCodeSchema`)                                                    | `"USD"` | List budget/display currency          |
| `is_archived` | `boolean`                                                                                             | `false` | Hides the folder from home by default |

When `icon` or `color` is omitted, `appearance()` in `components/WishlistFolder.tsx` infers a default from the list title (`pet`/`dog`/`cat` → `PawPrint`/`warning`, `tech`/`desk`/`electronics`/`gadgets` → `Cpu`/`accent`, otherwise `Gift`/`accent`).

### `wishlist_item` (`WishlistItemSchema`)

| Field             | Type / Constraint                                                  | Default     | Description                                       |
| ----------------- | ------------------------------------------------------------------ | ----------- | ------------------------------------------------- |
| `title`           | `string` (trimmed, 1–200 chars, required)                          | —           | Wish title                                        |
| `list_id`         | 24-hex ObjectId (`ObjectIdStringSchema`, optional)                 | —           | Parent list ID; omitted items appear in **Inbox** |
| `status`          | `"wanted" \| "purchased" \| "archived"`                            | `"wanted"`  | Only `"wanted"` counts as active                  |
| `priority`        | `"low" \| "medium" \| "high" \| "must_have"`                       | `"medium"`  | Sort order and high-priority highlighting         |
| `category`        | `string` (trimmed, 1–80 chars)                                     | `"General"` | Item category                                     |
| `price`           | `number` (`>= 0`, optional)                                        | —           | Saved/listed price                                |
| `target_price`    | `number` (`>= 0`, optional)                                        | —           | Deal alert threshold (`price <= target_price`)    |
| `currency`        | 3-letter uppercase ISO code (`CurrencyCodeSchema`)                 | `"USD"`     | Item currency                                     |
| `purchased_price` | `number` (`>= 0`, optional)                                        | —           | Actual amount paid when purchased                 |
| `purchased_at`    | ISO date or datetime (`IsoCalendarDateOrDateTimeSchema`, optional) | —           | Purchase timestamp                                |
| `target_date`     | `YYYY-MM-DD` (`CalendarDateSchema`, optional)                      | —           | Optional target purchase date                     |
| `reminder_date`   | `YYYY-MM-DD` (`CalendarDateSchema`, optional)                      | —           | Explicit notification reminder date               |
| `url`             | HTTP/HTTPS URL (max 2048, optional)                                | —           | Product link                                      |
| `image_url`       | HTTP/HTTPS URL (max 2048, optional)                                | —           | Preview image (falls back to icon on error)       |
| `store`           | `string` (trimmed, max 100, optional)                              | —           | Retailer or store name                            |
| `recipient`       | `string` (trimmed, max 100, optional)                              | —           | Gift recipient                                    |
| `tags`            | `string[]` (trimmed, 1–50 chars each, max 15)                      | `[]`        | Free-form tags                                    |
| `notes`           | `string` (trimmed, max 2000, optional)                             | —           | Notes                                             |

### Preferences

- **Module settings (`system.wishlistSettings`):** Managed via `useModuleSettings("wishlistSettings", WISHLIST_DEFAULTS)` with `defaultCurrency` (`"USD"`), `numberFormat` (`"western"`), and `categories` (`["General", "Tech", "Home", "Gear", "Books", "Gifts", "Travel"]`).
- **View mode (`localStorage["wishlist.view"]`):** Stores `"grid"` or `"list"` per browser (defaults to grid).

## Features

- **Folder Home & Shortcuts:** Shows **All wishes**, **Inbox** (items without `list_id`), and **Purchased** shortcuts above named folders, each displaying up to two wanted item image/icon previews.
- **Filtering, Sorting & Search:** Searches across `title`, `category`, `store`, `recipient`, `notes`, and `tags` from home or inside a folder; supports status, priority, and category filters plus sorting by `priority`, `newest`, `price_asc`, `price_desc`, and `target_date`.
- **Insights & Budgets:** Opens via **Insights** (`WishlistMetrics`) to report active count, estimated cost by currency, budget remaining/overage for the active list, high-priority count, target-price deals, and purchased spend.
- **Safe Status & List Actions:** Changing item status clears `reminder_date`, sets `purchased_at` only when transitioning to `purchased` (clearing it otherwise), and offers an **Undo** toast action. Deleting a list detaches its items first (removing `list_id`) so wishes remain in **Inbox**.
- **Reminders & Notifications:** `WishlistReminders` sets `reminder_date` on wanted items using quick presets (Tomorrow, In 3 days, In 7 days) or a date input, displaying the effective delivery time from `notificationSettings` merged with `routes.wishlist_item.deliveryTime`. `wishlistNotificationSource` collects due `wanted` wishes for event `wish_reminder` with deep link `/admin/wishlist?wish=<id>`, respects `systemConfig.moduleRegistry.wishlist.enabled`, and keeps `target_date` independent.

## Dashboard Widget

`Widget.tsx` renders a constrained Bento Grid tile linked via `WidgetCard` `href="/admin/wishlist"`. It fetches:

```text
GET /api/widgets/summary?module_type=wishlist_list
```

Response `data` shape (implemented in `src/app/api/widgets/summary/route.ts`):

- `listCount` — count of non-archived lists
- `activeCount` — count of `wanted` wishes
- `mustHaveCount` — count of active `must_have` and `high` priority wishes
- `purchasedCount` — count of `purchased` wishes
- `topPriority` — highest-priority (newest tiebreak) active wish `{ title, price, currency, priority, listTitle } | null`

When loading fails or `summary` is missing, the widget renders a fallback `WidgetStat` (`"—"`, `"summary unavailable"`) paired with a warning `WidgetHighlight`.

## Example Usage

### Content API

Requires an authenticated admin session cookie (and same-origin `Origin`/`Referer` on mutations).

```bash
# Create a wishlist folder
curl -X POST http://localhost:3091/api/content \
  -H "Content-Type: application/json" \
  -d '{
    "module_type": "wishlist_list",
    "is_public": false,
    "payload": {
      "title": "Desk Setup",
      "budget": 1500,
      "currency": "USD",
      "icon": "Cpu",
      "color": "accent"
    }
  }'

# Add a wish to that list
curl -X POST http://localhost:3091/api/content \
  -H "Content-Type: application/json" \
  -d '{
    "module_type": "wishlist_item",
    "is_public": false,
    "payload": {
      "list_id": "<list_object_id>",
      "title": "Split Keyboard",
      "priority": "high",
      "category": "Tech",
      "price": 280,
      "target_price": 240,
      "currency": "USD"
    }
  }'
```

### `lifeos` CLI

| Resource         | Actions                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- |
| `wishlist`       | `list`, `get`, `create`, `update`, `delete`, `ensure`, `get-with-items`, `summary`, `settings-get`, `settings-update` |
| `wishlist.items` | `list`, `get`, `create`, `update`, `delete`, `mark-purchased`, `move`                                                 |

```bash
lifeos list wishlist --filter archived false --format json
lifeos create wishlist --title "Desk Setup" --budget 1500 --currency USD
lifeos create wishlist.items --title "Split Keyboard" --list-name "Desk Setup" --create-list true --price 280 --currency USD
lifeos run wishlist summary --format json
lifeos run wishlist.items mark-purchased "$item_id" --version "$version"
lifeos run wishlist.items move "$item_id" --version "$version" --input '{"list_name":"Birthday","create_list_if_missing":true}'
```

## Files

- `AdminView.tsx` — Folder home, wish browser, deep-link handling, reminders, and list/item CRUD (`/admin/wishlist`)
- `Widget.tsx` — Dashboard summary tile consuming `/api/widgets/summary?module_type=wishlist_list`
- `types.ts` — Shared types, `FOLDER_ICONS`, `FOLDER_COLORS`, currencies, defaults, and status/priority style maps
- `helpers.ts` — Currency formatting, `isActiveStatus`, filtering/sorting, aggregate metrics, and list counts
- `info.md` — In-app module help content served by `/api/module-info/wishlist`
- `components/` — `WishlistFolder`, `WishlistReminders`, `WishlistMetrics`, `WishlistFilters`, `WishlistCard`, `WishlistForm`, `WishlistListModal`, `WishlistSettingsPanel`
- `__tests__/` — `AdminView.test.tsx`, `Widget.test.tsx`, `helpers.test.ts`
