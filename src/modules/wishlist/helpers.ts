import { formatCurrency, type NumberFormat } from "@/lib/formatters";
import {
  PRIORITY_RANK,
  WISHLIST_CURRENCY_SYMBOLS,
  type WishlistItem,
  type WishlistList,
  type WishlistPriority,
  type WishlistSortOption,
  type WishlistStatus,
} from "./types";

export function wishlistCurrencySymbol(currency: string): string {
  return WISHLIST_CURRENCY_SYMBOLS[currency] ?? currency;
}

export function formatWishlistMoney(
  amount: number,
  currency: string,
  numberFormat: NumberFormat = "western",
): string {
  const decimals = Number.isInteger(amount) ? 0 : 2;
  return formatCurrency(
    amount,
    wishlistCurrencySymbol(currency),
    numberFormat,
    decimals,
  );
}

export interface WishlistFilterOptions {
  listId: string; // "all" | "unassigned" | <list._id>
  status: WishlistStatus | "all" | "active";
  priority: WishlistPriority | "all";
  category: string;
  search: string;
  sortBy: WishlistSortOption;
}

export function isActiveStatus(status: WishlistStatus): boolean {
  return status === "wanted" || status === "saved";
}

export function filterAndSortWishlistItems(
  items: WishlistItem[],
  options: WishlistFilterOptions,
): WishlistItem[] {
  const query = options.search.trim().toLowerCase();

  const filtered = items.filter((item) => {
    const p = item.payload;

    if (options.listId === "unassigned") {
      if (p.list_id) return false;
    } else if (options.listId !== "all") {
      if (p.list_id !== options.listId) return false;
    }

    if (options.status === "active") {
      if (!isActiveStatus(p.status)) return false;
    } else if (options.status !== "all" && p.status !== options.status) {
      return false;
    }

    if (options.priority !== "all" && p.priority !== options.priority) {
      return false;
    }

    if (options.category !== "all" && p.category !== options.category) {
      return false;
    }

    if (query) {
      const haystack = [
        p.title,
        p.category,
        p.store ?? "",
        p.recipient ?? "",
        p.notes ?? "",
        ...(p.tags ?? []),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  return filtered.sort((a, b) => compareWishlistItems(a, b, options.sortBy));
}

export function compareWishlistItems(
  a: WishlistItem,
  b: WishlistItem,
  sortBy: WishlistSortOption,
): number {
  const pa = a.payload;
  const pb = b.payload;

  if (sortBy === "priority") {
    const activeDiff =
      Number(isActiveStatus(pb.status)) - Number(isActiveStatus(pa.status));
    if (activeDiff !== 0) return activeDiff;
    const rankDiff =
      (PRIORITY_RANK[pa.priority] ?? 99) - (PRIORITY_RANK[pb.priority] ?? 99);
    if (rankDiff !== 0) return rankDiff;
    return Date.parse(b.created_at) - Date.parse(a.created_at);
  }

  if (sortBy === "price_asc") {
    const priceA = pa.price ?? Number.POSITIVE_INFINITY;
    const priceB = pb.price ?? Number.POSITIVE_INFINITY;
    if (priceA !== priceB) return priceA - priceB;
    return Date.parse(b.created_at) - Date.parse(a.created_at);
  }

  if (sortBy === "price_desc") {
    const priceA = pa.price ?? -1;
    const priceB = pb.price ?? -1;
    if (priceA !== priceB) return priceB - priceA;
    return Date.parse(b.created_at) - Date.parse(a.created_at);
  }

  if (sortBy === "target_date") {
    const dateA = pa.target_date ?? "9999-12-31";
    const dateB = pb.target_date ?? "9999-12-31";
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    return Date.parse(b.created_at) - Date.parse(a.created_at);
  }

  return Date.parse(b.created_at) - Date.parse(a.created_at);
}

export interface WishlistAggregateMetrics {
  totalItems: number;
  activeCount: number;
  wantedCount: number;
  savedCount: number;
  purchasedCount: number;
  archivedCount: number;
  highPriorityCount: number;
  totalsByCurrency: Record<string, number>;
  purchasedTotalsByCurrency: Record<string, number>;
  dealTargetsCount: number;
}

export function computeWishlistMetrics(
  items: WishlistItem[],
): WishlistAggregateMetrics {
  const totalsByCurrency: Record<string, number> = {};
  const purchasedTotalsByCurrency: Record<string, number> = {};
  let activeCount = 0;
  let wantedCount = 0;
  let savedCount = 0;
  let purchasedCount = 0;
  let archivedCount = 0;
  let highPriorityCount = 0;
  let dealTargetsCount = 0;

  for (const item of items) {
    const p = item.payload;
    if (p.status === "wanted") {
      wantedCount += 1;
      activeCount += 1;
    } else if (p.status === "saved") {
      savedCount += 1;
      activeCount += 1;
    } else if (p.status === "purchased") {
      purchasedCount += 1;
    } else if (p.status === "archived") {
      archivedCount += 1;
    }

    if (isActiveStatus(p.status)) {
      if (p.priority === "must_have" || p.priority === "high") {
        highPriorityCount += 1;
      }
      if (typeof p.price === "number" && Number.isFinite(p.price)) {
        const cur = p.currency || "USD";
        totalsByCurrency[cur] = (totalsByCurrency[cur] ?? 0) + p.price;
      }
      if (
        typeof p.price === "number" &&
        typeof p.target_price === "number" &&
        p.price <= p.target_price
      ) {
        dealTargetsCount += 1;
      }
    } else if (p.status === "purchased") {
      const paid = p.purchased_price ?? p.price;
      if (typeof paid === "number" && Number.isFinite(paid)) {
        const cur = p.currency || "USD";
        purchasedTotalsByCurrency[cur] =
          (purchasedTotalsByCurrency[cur] ?? 0) + paid;
      }
    }
  }

  return {
    totalItems: items.length,
    activeCount,
    wantedCount,
    savedCount,
    purchasedCount,
    archivedCount,
    highPriorityCount,
    totalsByCurrency,
    purchasedTotalsByCurrency,
    dealTargetsCount,
  };
}

export function computeListCounts(
  lists: WishlistList[],
  items: WishlistItem[],
): Map<string, { active: number; total: number }> {
  const counts = new Map<string, { active: number; total: number }>();
  for (const list of lists) {
    counts.set(list._id, { active: 0, total: 0 });
  }

  for (const item of items) {
    const listId = item.payload.list_id;
    if (!listId) continue;
    const entry = counts.get(listId);
    if (!entry) continue;
    entry.total += 1;
    if (isActiveStatus(item.payload.status)) {
      entry.active += 1;
    }
  }

  return counts;
}
