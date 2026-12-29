import type { Bill, BillFolder } from "./types";

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getArchive(
  bills: Bill[],
  folders: BillFolder[],
  current: string | null,
) {
  const byId = new Map(folders.map((f) => [f._id, f]));
  const counts = new Map<string | null, number>([[null, bills.length]]);
  // Count each bill once at every level of its folder path.
  const scoped = bills.filter(({ payload }) => {
    let id = payload.folder_id;
    const path = new Set<string>();
    while (id && byId.has(id) && !path.has(id)) {
      path.add(id);
      id = byId.get(id)?.payload.parent_id;
    }
    if (!path.size) path.add("unfiled");
    for (const key of path) counts.set(key, (counts.get(key) ?? 0) + 1);
    return !current || path.has(current);
  });
  const months = Array.from(
    new Set(bills.map((b) => b.payload.bill_date.slice(0, 7))),
  )
    .sort()
    .reverse();
  return { byId, counts, scoped, months };
}

export function getBreadcrumbPath(
  folders: BillFolder[],
  folderId: string | null,
): { id: string | null; name: string }[] {
  const path: { id: string | null; name: string }[] = [
    { id: null, name: "All Bills" },
  ];
  if (!folderId) return path;

  const chain: BillFolder[] = [];
  let current = folders.find((f) => f._id === folderId);
  const seen = new Set<string>();
  while (current && !seen.has(current._id)) {
    seen.add(current._id);
    chain.unshift(current);
    current = current.payload.parent_id
      ? folders.find((f) => f._id === current!.payload.parent_id)
      : undefined;
  }
  for (const f of chain) {
    path.push({ id: f._id, name: f.payload.name });
  }
  return path;
}

export function getAllDescendantFolderIds(
  folders: BillFolder[],
  parentId: string,
): string[] {
  const ids: string[] = [];
  const seen = new Set([parentId]);
  function visit(id: string) {
    for (const child of folders) {
      if (child.payload.parent_id !== id || seen.has(child._id)) continue;
      seen.add(child._id);
      ids.push(child._id);
      visit(child._id);
    }
  }
  visit(parentId);
  return ids;
}

export const sortOptions = {
  recent: "Recently added",
  newest: "Newest date",
  oldest: "Oldest date",
  name: "Name A–Z",
  amount: "Highest amount",
};
export type BillSort = keyof typeof sortOptions;

export function filterBills(
  bills: Bill[],
  query: string,
  month: string,
  sort: BillSort,
) {
  const q = query.trim().toLowerCase();
  return bills
    .filter(({ payload: p }) => {
      if (!p.bill_date.startsWith(month)) return false;
      return (
        !q ||
        [
          p.name,
          p.description,
          p.notes,
          ...(p.tags ?? []),
          ...(p.attachments ?? []).map((a) => a.filename),
        ].some((value) => value?.toLowerCase().includes(q))
      );
    })
    .sort(({ payload: a, created_at: ac }, { payload: b, created_at: bc }) => {
      switch (sort) {
        case "recent":
          return bc.localeCompare(ac);
        case "name":
          return a.name.localeCompare(b.name, undefined, { numeric: true });
        case "newest":
          return b.bill_date.localeCompare(a.bill_date);
        case "oldest":
          return a.bill_date.localeCompare(b.bill_date);
        case "amount":
          return (b.amount ?? -1) - (a.amount ?? -1);
      }
    });
}

const amountFormatters = new Map<string, Intl.NumberFormat>();

export function formatAmount(amount: number, currency = "INR") {
  let formatter = amountFormatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    });
    amountFormatters.set(currency, formatter);
  }
  return formatter.format(amount);
}

export function summarizeBills(bills: Bill[]) {
  const totals = new Map<string, number>();
  let priced = 0;
  for (const {
    payload: { amount, currency = "INR" },
  } of bills) {
    if (amount == null) continue;
    priced++;
    totals.set(currency, (totals.get(currency) ?? 0) + amount);
  }
  return {
    priced,
    totals: Array.from(totals, ([code, value]) => formatAmount(value, code)),
  };
}
