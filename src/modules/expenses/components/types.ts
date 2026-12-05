import type { UseRecurringSweepResult } from "../hooks/useRecurringSweep";
import type { AccountName } from "../lib/format";
import type {
  UseExpenseDataResult,
  CreateExpenseInput,
} from "../hooks/useExpenseData";

export type ExpenseType = "income" | "expense";

export interface ExpensePayload {
  amount: number;
  currency: string;
  description: string;
  merchant?: string;
  account?: AccountName;
  category: string;
  subcategory?: string;
  tags?: string[];
  date: string;
  type: ExpenseType;
  is_recurring: boolean;
  recurring_source_id?: string;
  receipt_url?: string;
}

export interface Expense {
  _id: string;
  payload: ExpensePayload;
  created_at: string;
}

/** A category with its optional subcategory list (settings shape). */
export interface CategoryConfig {
  name: string;
  subcategories: string[];
}

export type ExpenseThemeId = "calm" | "ledger" | "ops";

export interface ExpenseSettings {
  categories: CategoryConfig[];
  defaultCurrency: string;
  defaultAccount: AccountName;
  monthlyBudget: number;
  categoryBudgets: Record<string, number>;
  numberFormat: "western" | "indian";
  theme: ExpenseThemeId;
  monthStartDay: number;
  [key: string]: unknown;
}

/** Names of all configured categories, in order. */
export function categoryNames(settings: ExpenseSettings): string[] {
  return settings.categories.map((c) => c.name);
}

/** Subcategories configured for one category (empty when unknown). */
export function subcategoriesFor(
  settings: ExpenseSettings,
  category: string,
): string[] {
  return (
    settings.categories.find((c) => c.name === category)?.subcategories ?? []
  );
}

export type ExpenseDataApi = Omit<UseExpenseDataResult, "expenses"> & {
  expenses: Expense[];
};

export interface DashboardTabProps {
  sweep: UseRecurringSweepResult;
  data: ExpenseDataApi;
  settings: ExpenseSettings;
}

export interface LedgerTabProps {
  data: ExpenseDataApi;
  settings: ExpenseSettings;
}

export type QuickAddPayload = CreateExpenseInput;

export interface AnalyticsTabProps {
  expenses: Expense[];
  loading: boolean;
  settings: ExpenseSettings;
}

export interface SettingsTabProps {
  settings: ExpenseSettings;
  onUpdateSettings: (updates: Partial<ExpenseSettings>) => Promise<boolean>;
  /** Used to warn when deleting categories that still have entries. */
  expenses?: Expense[];
}

export interface Prediction {
  description: string;
  merchant?: string;
  account: AccountName;
  category: string;
  subcategory?: string;
  tags: string[];
  frequency: number;
}

export const DEFAULT_CATEGORIES: CategoryConfig[] = [
  { name: "Housing", subcategories: ["Rent", "Mortgage", "Repairs"] },
  { name: "Food", subcategories: ["Groceries", "Dining Out", "Delivery"] },
  { name: "Transportation", subcategories: ["Fuel", "Transit", "Rideshare"] },
  { name: "Utilities", subcategories: ["Electricity", "Water", "Internet"] },
  { name: "Entertainment", subcategories: ["Movies", "Games", "Events"] },
  { name: "Tech/Recurring", subcategories: [] },
  { name: "Health", subcategories: ["Pharmacy", "Doctor", "Fitness"] },
  { name: "Shopping", subcategories: [] },
  { name: "Education", subcategories: [] },
  { name: "Travel", subcategories: ["Flights", "Hotels", "Local"] },
  { name: "Insurance", subcategories: [] },
  { name: "Investments", subcategories: [] },
  { name: "Subscriptions", subcategories: ["Streaming", "Software"] },
  { name: "Personal Care", subcategories: [] },
  { name: "Gifts/Donations", subcategories: [] },
  { name: "Taxes", subcategories: [] },
  { name: "Business Expenses", subcategories: [] },
  { name: "Home Maintenance", subcategories: [] },
  { name: "Other", subcategories: [] },
];
