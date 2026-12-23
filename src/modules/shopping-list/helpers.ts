import {
  ParsedShoppingEntry,
  ShoppingItem,
  ShoppingListDocument,
  ShoppingListPayload,
  ShoppingListSummary,
  ShoppingListTab,
} from "./types";

const QUANTITY_FIRST_PATTERN = /^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)?\s+(.+)$/;
const NAME_FIRST_PATTERN = /^(.*?)[,\s]+(\d+(?:\.\d+)?)\s*([a-zA-Z]+)?$/;
const updatedDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function createItemId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function parseSmartEntry(text: string): ParsedShoppingEntry {
  const trimmed = text.trim();

  // Try quantity first: "10 eggs" or "2kg Milk"
  const qFirstMatch = trimmed.match(QUANTITY_FIRST_PATTERN);
  if (qFirstMatch) {
    // In "2 green apples", green belongs to the item, not the unit.
    const unit = qFirstMatch[2];
    if (
      unit &&
      /^\d+(?:\.\d+)?\s/.test(trimmed) &&
      !/^(?:kg|g|gm|gms|mg|lbs?|oz|ml|l|ltr|litres?|liters?|pcs?|packs?|packets?|boxes|box|cans?|bags?|bottles?|dozen|bunch|loaves|jars?|rolls?)$/i.test(
        unit,
      )
    ) {
      return {
        name: trimmed.slice(qFirstMatch[1].length).trim(),
        quantity: qFirstMatch[1],
      };
    }
    return {
      name: qFirstMatch[3].trim(),
      quantity: qFirstMatch[1],
      unit: qFirstMatch[2] || undefined,
    };
  }

  // Try name first: "Milk 2 ltr" or "Apples, 1.5kg"
  const nFirstMatch = trimmed.match(NAME_FIRST_PATTERN);
  if (nFirstMatch) {
    return {
      name: nFirstMatch[1].trim(),
      quantity: nFirstMatch[2],
      unit: nFirstMatch[3] || undefined,
    };
  }

  return { name: trimmed };
}

export function summarizeList(
  payload: ShoppingListPayload | undefined,
): ShoppingListSummary {
  const items = payload?.items ?? [];
  const totalItems = items.length;
  const purchasedItems = items.filter((item) => item.purchased).length;
  const remainingItems = totalItems - purchasedItems;

  return {
    totalItems,
    purchasedItems,
    remainingItems,
    completionPercent:
      totalItems === 0 ? 0 : Math.round((purchasedItems / totalItems) * 100),
  };
}

export function filterLists(
  lists: ShoppingListDocument[],
  activeTab: ShoppingListTab,
  searchQuery: string,
): ShoppingListDocument[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return [...lists]
    .filter(
      (list) =>
        list.payload.is_completed === (activeTab === "completed") &&
        (normalizedQuery.length === 0 ||
          list.payload.title.toLowerCase().includes(normalizedQuery) ||
          list.payload.items.some((item) =>
            item.name.toLowerCase().includes(normalizedQuery),
          )),
    )
    .sort(
      (left, right) =>
        new Date(right.created_at).getTime() -
        new Date(left.created_at).getTime(),
    );
}

export function partitionItems(items: ShoppingItem[]) {
  const remainingItems: ShoppingItem[] = [];
  const purchasedItems: ShoppingItem[] = [];

  items.forEach((item) => {
    if (item.purchased) {
      purchasedItems.push(item);
    } else {
      remainingItems.push(item);
    }
  });

  return { remainingItems, purchasedItems };
}

export function buildSuggestionNames(
  lists: ShoppingListDocument[],
  selectedListId: string | null,
): string[] {
  if (!selectedListId) {
    return [];
  }

  const selectedList = lists.find((list) => list._id === selectedListId);
  if (!selectedList) {
    return [];
  }

  const currentNames = new Set(
    selectedList.payload.items.map((item) => item.name.trim().toLowerCase()),
  );

  const frequencies = new Map<string, { label: string; count: number }>();

  lists.forEach((list) => {
    if (list._id === selectedListId) {
      return;
    }

    const seenInList = new Set<string>();

    list.payload.items.forEach((item) => {
      const normalized = item.name.trim().toLowerCase();
      if (
        !normalized ||
        currentNames.has(normalized) ||
        seenInList.has(normalized)
      ) {
        return;
      }

      seenInList.add(normalized);
      const existing = frequencies.get(normalized);

      frequencies.set(normalized, {
        label: existing?.label ?? item.name.trim(),
        count: (existing?.count ?? 0) + 1,
      });
    });
  });

  return [...frequencies.values()]
    .sort(
      (left, right) =>
        right.count - left.count || left.label.localeCompare(right.label),
    )
    .slice(0, 4)
    .map((entry) => entry.label);
}

export function formatUpdatedDate(updatedAt: string) {
  const date = new Date(updatedAt);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return updatedDateFormatter.format(date);
}

export function parseShoppingLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(parseSmartEntry);
}

export function validateShoppingEntry(entry: ParsedShoppingEntry) {
  if (!entry.name.trim() || entry.name.length > 100)
    return "Use 1 to 100 characters for each item name.";
  if ((entry.quantity?.length ?? 0) > 50)
    return "Keep each quantity to 50 characters or fewer.";
  if ((entry.unit?.length ?? 0) > 20)
    return "Keep each unit to 20 characters or fewer.";
}
