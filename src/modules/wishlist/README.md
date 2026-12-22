# Wishlist Module

Private Life OS module (`slug: "wishlist"`) for organizing multiple named wishlists and individual wish items.

## Data Model

All records live in the shared `content` collection using two discriminators validated by `SchemaRegistry`:

- `wishlist_list` (`WishlistListSchema`): Named lists with optional `icon`, `color`, `occasion`, `target_date`, `budget`, `currency`, and `is_archived`.
- `wishlist_item` (`WishlistItemSchema`): Individual wishes with optional `list_id`, `status` (`wanted` | `purchased` | `archived`), `priority` (`low` | `medium` | `high` | `must_have`), `category`, `price`, `target_price`, `currency`, `purchased_price`, `purchased_at`, `target_date`, `url`, `image_url`, `reminder_date`, `store`, `recipient`, `tags`, and `notes`.

Per-module preferences (`defaultCurrency`, `numberFormat`, `categories`) are stored in `system.wishlistSettings` via `useModuleSettings`.

## Files

- `AdminView.tsx` — Folder home and wish browser (`/admin/wishlist`)
- `Widget.tsx` — Dashboard tile consuming `/api/widgets/summary?module_type=wishlist_list`
- `types.ts` / `helpers.ts` — Shared types, priority/status styles, filtering, sorting, and metric calculations
- `components/` — `WishlistFolder`, `WishlistReminders`, `WishlistMetrics`, `WishlistFilters`, `WishlistCard`, `WishlistForm`, `WishlistListModal`, `WishlistSettingsPanel`
- `src/lib/cli/adapters/wishlist.ts` — First-class `lifeos` CLI adapters for `wishlist` and `wishlist.items`

The notification source in `src/lib/notifications/sources/wishlist.ts` schedules explicit reminders for wanted wishes using the system delivery window. The dispatcher deduplicates each wish and date per channel. Existing target dates stay independent of reminders.
