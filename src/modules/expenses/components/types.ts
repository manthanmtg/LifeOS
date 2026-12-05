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
      "Property Tax",
      "Repairs",
      "Furnishing",
      "Security Deposit",
    ],
  },
  {
    name: "Food",
    subcategories: [
      "Groceries",
      "Dining Out",
      "Delivery",
      "Coffee & Tea",
      "Snacks",
      "Bakery",
    ],
  },
  {
    name: "Transportation",
    subcategories: [
      "Fuel",
      "Public Transit",
      "Rideshare",
      "Parking",
      "Tolls",
      "Vehicle Maintenance",
    ],
  },
  {
    name: "Utilities",
    subcategories: [
      "Electricity",
      "Water",
      "Gas",
      "Internet",
      "Mobile Bill",
      "Waste Disposal",
    ],
  },
  {
    name: "Entertainment",
    subcategories: [
      "Movies",
      "Games",
      "Events",
      "Concerts",
      "Nightlife",
      "Sports",
    ],
  },
  {
    name: "Tech/Recurring",
    subcategories: [
      "Gadgets",
      "Cloud Storage",
      "Domains & Hosting",
      "App Purchases",
      "Device Repairs",
    ],
  },
  {
    name: "Health",
    subcategories: [
      "Pharmacy",
      "Doctor",
      "Dentist",
      "Lab Tests",
      "Fitness",
      "Therapy",
      "Eyecare",
    ],
  },
  {
    name: "Shopping",
    subcategories: [
      "Clothing",
      "Electronics",
      "Home Goods",
      "Beauty",
      "Accessories",
    ],
  },
  {
    name: "Education",
    subcategories: [
      "Tuition",
      "Courses",
      "Books",
      "Supplies",
      "Certifications",
    ],
  },
  {
    name: "Travel",
    subcategories: [
      "Flights",
      "Hotels",
      "Trains & Buses",
      "Local Transport",
      "Activities",
      "Visa & Fees",
    ],
  },
  {
    name: "Insurance",
    subcategories: ["Health", "Life", "Vehicle", "Home", "Travel"],
  },
  {
    name: "Investments",
    subcategories: [
      "Mutual Funds",
      "Stocks",
      "Crypto",
      "Retirement",
      "Fixed Deposits",
      "Gold",
    ],
  },
  {
    name: "Subscriptions",
    subcategories: [
      "Streaming",
      "Music",
      "Software",
      "News",
      "Cloud Storage",
      "Memberships",
    ],
  },
  {
    name: "Personal Care",
    subcategories: ["Grooming", "Salon & Spa", "Skincare", "Hygiene"],
  },
  {
    name: "Gifts/Donations",
    subcategories: ["Gifts", "Charity", "Religious", "Celebrations"],
  },
  {
    name: "Taxes",
    subcategories: [
      "Income Tax",
      "Property Tax",
      "VAT/GST",
      "Professional Tax",
      "Penalties",
    ],
  },
  {
    name: "Business Expenses",
    subcategories: [
      "Tools & Software",
      "Travel",
      "Client Meals",
      "Office Supplies",
      "Contractors",
      "Marketing",
    ],
  },
  {
    name: "Home Maintenance",
    subcategories: [
      "Repairs",
      "Cleaning",
      "Pest Control",
      "Plumbing",
      "Electrical",
      "Gardening",
    ],
  },
  {
    name: "Childcare",
    subcategories: ["School Fees", "Toys", "Babysitting", "Activities"],
  },
  {
    name: "Pet Care",
    subcategories: ["Pet Food", "Vet", "Grooming", "Supplies"],
  },
  {
    name: "Loans & Debt",
    subcategories: ["EMI", "Credit Card Payment", "Interest", "Late Fees"],
  },
  {
    name: "Fees & Charges",
    subcategories: [
      "Bank Fees",
      "ATM Charges",
      "Convenience Fees",
      "Penalties",
    ],
  },
  { name: "Other", subcategories: [] },
];
