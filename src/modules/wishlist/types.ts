import type { NumberFormat } from "@/lib/formatters";

export type WishlistStatus = "wanted" | "purchased" | "archived";
export type WishlistPriority = "low" | "medium" | "high" | "must_have";
export type WishlistSortOption =
  | "priority"
  | "newest"
  | "price_asc"
  | "price_desc"
  | "target_date";

export const FOLDER_ICONS = [
  "Gift",
  "Cpu",
  "PawPrint",
  "House",
  "Plane",
  "BookOpen",
  "Headphones",
  "Heart",
] as const;
export const FOLDER_COLORS = [
  "accent",
  "warning",
  "success",
  "danger",
] as const;

export interface WishlistListPayload {
  icon?: (typeof FOLDER_ICONS)[number];
  color?: (typeof FOLDER_COLORS)[number];
  title: string;
  description?: string;
  occasion?: string;
  target_date?: string;
  budget?: number;
  currency: string;
  is_archived: boolean;
}

export interface WishlistList {
  _id: string;
  module_type?: "wishlist_list";
  is_public?: boolean;
  created_at: string;
  updated_at?: string;
  payload: WishlistListPayload;
}

export interface WishlistItemPayload {
  list_id?: string;
  title: string;
  status: WishlistStatus;
  priority: WishlistPriority;
  category: string;
  price?: number;
  target_price?: number;
  currency: string;
  purchased_price?: number;
  purchased_at?: string;
  target_date?: string;
  url?: string;
  image_url?: string;
  reminder_date?: string;
  store?: string;
  recipient?: string;
  tags: string[];
  notes?: string;
}

export interface WishlistItem {
  _id: string;
  module_type?: "wishlist_item";
  is_public?: boolean;
  created_at: string;
  updated_at?: string;
  payload: WishlistItemPayload;
}

export interface WishlistSettings {
  defaultCurrency: string;
  numberFormat: NumberFormat;
  categories: string[];
}

export const WISHLIST_CURRENCIES = [
  "USD",
  "INR",
  "EUR",
  "GBP",
  "JPY",
  "AUD",
  "CAD",
  "CHF",
  "CNY",
  "BRL",
] as const;

export const WISHLIST_CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  INR: "₹",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
  AUD: "A$",
  CAD: "C$",
  CHF: "CHF",
  CNY: "¥",
  BRL: "R$",
};

export const WISHLIST_DEFAULTS: WishlistSettings = {
  defaultCurrency: "USD",
  numberFormat: "western",
  categories: ["General", "Tech", "Home", "Gear", "Books", "Gifts", "Travel"],
};

export const WISHLIST_STATUSES: readonly WishlistStatus[] = [
  "wanted",
  "purchased",
  "archived",
];

export const WISHLIST_PRIORITIES: readonly WishlistPriority[] = [
  "must_have",
  "high",
  "medium",
  "low",
];

export const STATUS_LABELS: Record<WishlistStatus, string> = {
  wanted: "Wanted",
  purchased: "Purchased",
  archived: "Archived",
};

export const STATUS_STYLES: Record<WishlistStatus, string> = {
  wanted: "bg-accent/15 text-accent border-accent/25",
  purchased: "bg-success/15 text-success border-success/25",
  archived: "bg-zinc-500/15 text-zinc-400 border-zinc-500/25",
};

export const PRIORITY_LABELS: Record<WishlistPriority, string> = {
  must_have: "Must Have",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const PRIORITY_STYLES: Record<WishlistPriority, string> = {
  must_have: "bg-danger/15 text-danger border-danger/30",
  high: "bg-warning/15 text-warning border-warning/30",
  medium: "bg-accent/15 text-accent border-accent/25",
  low: "bg-zinc-500/15 text-zinc-400 border-zinc-500/25",
};

export const PRIORITY_RANK: Record<WishlistPriority, number> = {
  must_have: 0,
  high: 1,
  medium: 2,
  low: 3,
};
