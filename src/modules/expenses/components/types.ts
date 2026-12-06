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
  /**
   * IANA timezone used to interpret entry times and group days/months.
   * Empty string means "use the device timezone".
   */
  timezone: string;
  /** When false, income entries are hidden and new ones cannot be created. */
  trackIncome: boolean;
  /** When false, budget UI (monthly + per-category) is hidden everywhere. */
  trackBudgets: boolean;
  /**
   * Highest CATEGORY_SEED_REV whose default categories were merged into
   * `categories`. Absent (treated as 0) in settings saved before the
   * migration existed; bumped automatically on the next load.
   */
  defaultsMergedRev?: number;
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
  {
    name: "Housing",
    subcategories: [
      "Rent",
      "Mortgage",
      "Repairs & Maintenance",
      "Cleaning",
      "Furnishing",
      "Security Deposit",
    ],
  },
  {
    name: "Food",
    subcategories: ["Groceries", "Dining Out", "Delivery", "Snacks", "Drinks"],
  },
  {
    name: "Transportation",
    subcategories: [
      "Fuel",
      "Public Transit",
      "Rideshare",
      "Parking & Tolls",
      "Vehicle Maintenance",
    ],
  },
  {
    name: "Utilities",
    subcategories: [
      "Electricity",
      "Water & Gas",
      "Internet",
      "Mobile",
      "Waste Disposal",
    ],
  },
  {
    name: "Health & Care",
    subcategories: [
      "Doctor & Labs",
      "Pharmacy",
      "Dentist & Eyecare",
      "Fitness",
      "Therapy",
      "Grooming & Salon",
      "Skincare & Hygiene",
    ],
  },
  {
    name: "Shopping",
    subcategories: [
      "Clothing",
      "Electronics & Gadgets",
      "Home Goods",
      "Accessories",
    ],
  },
  {
    name: "Entertainment",
    subcategories: [
      "Movies",
      "Games",
      "Events & Concerts",
      "Nightlife & Sports",
    ],
  },
  {
    name: "Subscriptions",
    subcategories: [
      "Streaming & Music",
      "Software & Apps",
      "Cloud & Hosting",
      "News & Memberships",
    ],
  },
  {
    name: "Travel",
    subcategories: [
      "Flights",
      "Hotels",
      "Trains & Buses",
      "Local Transport",
      "Activities & Visas",
    ],
  },
  {
    name: "Education",
    subcategories: ["Tuition", "Courses & Certifications", "Books", "Supplies"],
  },
  {
    name: "Family & Pets",
    subcategories: [
      "Childcare & School",
      "Toys & Activities",
      "Pet Food & Supplies",
      "Vet & Grooming",
    ],
  },
  {
    name: "Gifts & Donations",
    subcategories: ["Gifts", "Charity & Religious", "Celebrations"],
  },
  {
    name: "Insurance",
    subcategories: ["Health", "Life", "Vehicle", "Home & Travel"],
  },
  {
    name: "Investments",
    subcategories: [
      "Mutual Funds",
      "Stocks",
      "Retirement",
      "Fixed Deposits & Gold",
      "Crypto",
    ],
  },
  {
    name: "Loans & Debt",
    subcategories: ["EMI", "Credit Card Payment", "Interest", "Late Fees"],
  },
  {
    name: "Taxes & Fees",
    subcategories: [
      "Income Tax",
      "Property Tax",
      "GST / VAT",
      "Bank & Service Fees",
      "Penalties",
    ],
  },
  {
    name: "Business",
    subcategories: [
      "Tools & Software",
      "Office Supplies",
      "Travel & Client Meals",
      "Contractors & Marketing",
    ],
  },
  {
    name: "Income",
    subcategories: ["Salary", "Freelance", "Dividends & Interest", "Refunds"],
  },
  { name: "Other", subcategories: [] },
];
