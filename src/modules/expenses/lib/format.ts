import {
  formatNumber,
  formatCurrency,
  type NumberFormat,
} from "@/lib/formatters";

export type { NumberFormat };
export { formatNumber, formatCurrency };

export const CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "INR",
  "JPY",
  "AUD",
  "CAD",
  "CHF",
  "CNY",
  "BRL",
] as const;

export const CURR_SYM: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  JPY: "¥",
  AUD: "A$",
  CAD: "C$",
  CHF: "CHF",
  CNY: "¥",
  BRL: "R$",
};

export function currencySymbol(currency: string): string {
  return CURR_SYM[currency] || currency;
}

export function formatExpenseAmount(
  amount: number,
  currency: string,
  format: NumberFormat,
): string {
  return new Intl.NumberFormat(format === "indian" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    currencyDisplay: "symbol",
  }).format(amount);
}

export const ACCOUNTS = [
  "Cash",
  "Debit Card",
  "Credit Card",
  "Bank Transfer",
  "UPI",
  "Other",
] as const;

export type AccountName = (typeof ACCOUNTS)[number];

const CATEGORY_COLORS: Record<string, string> = {
  Housing: "bg-accent/15 text-accent border-accent/20",
  Food: "bg-warning/15 text-warning border-warning/20",
  Transportation: "bg-accent/15 text-accent border-accent/20",
  Utilities: "bg-warning/15 text-warning border-warning/20",
  "Health & Care": "bg-success/15 text-success border-success/20",
  Shopping: "bg-danger/15 text-danger border-danger/20",
  Entertainment: "bg-danger/15 text-danger border-danger/20",
  Subscriptions: "bg-accent/15 text-accent border-accent/20",
  Travel: "bg-success/15 text-success border-success/20",
  Education: "bg-accent/15 text-accent border-accent/20",
  "Family & Pets": "bg-warning/15 text-warning border-warning/20",
  "Gifts & Donations": "bg-warning/15 text-warning border-warning/20",
  Insurance: "bg-warning/15 text-warning border-warning/20",
  Investments: "bg-success/15 text-success border-success/20",
  "Loans & Debt": "bg-danger/15 text-danger border-danger/20",
  "Taxes & Fees": "bg-danger/15 text-danger border-danger/20",
  Business: "bg-zinc-500/15 text-zinc-400 border-zinc-500/20",
  Income: "bg-success/15 text-success border-success/20",
  Other: "bg-zinc-500/15 text-zinc-400 border-zinc-500/20",
  // Legacy category names kept for historical entries
  "Tech/Recurring": "bg-accent/15 text-accent border-accent/20",
  Health: "bg-success/15 text-success border-success/20",
  "Personal Care": "bg-success/15 text-success border-success/20",
  "Gifts/Donations": "bg-warning/15 text-warning border-warning/20",
  Taxes: "bg-danger/15 text-danger border-danger/20",
  "Business Expenses": "bg-zinc-500/15 text-zinc-400 border-zinc-500/20",
  "Home Maintenance": "bg-zinc-500/15 text-zinc-400 border-zinc-500/20",
  Childcare: "bg-success/15 text-success border-success/20",
  "Pet Care": "bg-warning/15 text-warning border-warning/20",
  "Fees & Charges": "bg-warning/15 text-warning border-warning/20",
};

const DYNAMIC_COLORS = [
  "bg-accent/15 text-accent border-accent/20",
  "bg-warning/15 text-warning border-warning/20",
  "bg-success/15 text-success border-success/20",
  "bg-danger/15 text-danger border-danger/20",
  "bg-zinc-500/15 text-zinc-400 border-zinc-500/20",
];

export function getCategoryColor(cat: string, allCats: string[]): string {
  if (CATEGORY_COLORS[cat]) return CATEGORY_COLORS[cat];
  const idx = allCats.indexOf(cat);
  return (
    DYNAMIC_COLORS[idx % DYNAMIC_COLORS.length] ||
    "bg-zinc-500/15 text-zinc-400 border-zinc-500/20"
  );
}
