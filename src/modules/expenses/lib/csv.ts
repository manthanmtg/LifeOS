import type {
  Expense,
  ExpenseSettings,
  ExpenseType,
} from "../components/types";
import { ACCOUNTS, type AccountName } from "./format";

/**
 * CSV export/import for expense records. Export keeps the historical header
 * order (Date, Type, Description, Merchant, Amount, Currency, Category,
 * Account, Tags) and appends Subcategory + Receipt URL. Import auto-maps
 * headers case-insensitively, tolerates both the legacy and extended header
 * sets, and validates rows against the same rules as ExpenseSchema.
 */

export const CSV_HEADERS = [
  "Date",
  "Type",
  "Description",
  "Merchant",
  "Amount",
  "Currency",
  "Category",
  "Subcategory",
  "Account",
  "Tags",
  "Receipt URL",
] as const;

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function expensesToCsv(expenses: Expense[]): string {
  const rows = expenses.map((e) => {
    const p = e.payload;
    const cells: string[] = [
      p.date.slice(0, 10),
      p.type || "expense",
      p.description,
      p.merchant || "",
      String(p.amount),
      p.currency,
      p.category,
      p.subcategory || "",
      p.account || "UPI",
      (p.tags || []).join("; "),
      p.receipt_url || "",
    ];
    return cells.map(csvEscape).join(",");
  });
  return [CSV_HEADERS.join(","), ...rows].join("\n");
}

/** RFC-4180-ish single-line CSV parser supporting quoted cells. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    if (row.length > 1 || row[0] !== "") rows.push(row);
  }
  return rows;
}

export interface ParsedExpenseRow {
  amount: number;
  currency: string;
  description: string;
  merchant?: string;
  account: AccountName;
  category: string;
  subcategory?: string;
  tags: string[];
  date: string;
  type: ExpenseType;
  receipt_url?: string;
}

export interface CsvImportResult {
  valid: ParsedExpenseRow[];
  invalid: { rowNumber: number; errors: string[] }[];
}

function normalizeDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // ISO already?
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const d = new Date(`${trimmed}T00:00:00.000Z`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function matchAccount(raw: string): AccountName | null {
  const value = raw.trim();
  if (!value) return null;
  const found = ACCOUNTS.find((a) => a.toLowerCase() === value.toLowerCase());
  return found ?? null;
}

export function parseExpensesCsv(
  text: string,
  settings: ExpenseSettings,
): CsvImportResult {
  const rows = parseCsv(text);
  if (rows.length === 0) return { valid: [], invalid: [] };

  const headerRow = rows[0].map((h) => h.trim().toLowerCase());
  const indexOf = (name: string) => headerRow.indexOf(name);

  const idx = {
    date: indexOf("date"),
    type: indexOf("type"),
    description: indexOf("description"),
    merchant: indexOf("merchant"),
    amount: indexOf("amount"),
    currency: indexOf("currency"),
    category: indexOf("category"),
    subcategory: indexOf("subcategory"),
    account: indexOf("account"),
    tags: indexOf("tags"),
    receipt: indexOf("receipt url"),
  };

  if (idx.date === -1 || idx.amount === -1 || idx.description === -1) {
    return {
      valid: [],
      invalid: [
        {
          rowNumber: 1,
          errors: ["CSV must include Date, Amount and Description columns"],
        },
      ],
    };
  }

  const valid: ParsedExpenseRow[] = [];
  const invalid: { rowNumber: number; errors: string[] }[] = [];

  rows.slice(1).forEach((cells, i) => {
    const rowNumber = i + 2;
    const errors: string[] = [];
    const get = (j: number) => (j >= 0 ? (cells[j] ?? "").trim() : "");

    const dateIso = normalizeDate(get(idx.date));
    if (!dateIso) errors.push("Invalid or missing date");

    const amount = parseFloat(get(idx.amount).replace(/[^0-9.\-]/g, ""));
    if (!Number.isFinite(amount) || amount <= 0) {
      errors.push("Amount must be a positive number");
    }

    const description = get(idx.description);
    if (description.length < 2)
      errors.push("Description must be at least 2 characters");

    if (errors.length > 0) {
      invalid.push({ rowNumber, errors });
      return;
    }

    const typeRaw = get(idx.type).toLowerCase();
    const type: ExpenseType = typeRaw === "income" ? "income" : "expense";
    const currency = (get(idx.currency) || settings.defaultCurrency || "USD")
      .toUpperCase()
      .slice(0, 3);
    const category = get(idx.category) || "Other";
    const account =
      matchAccount(get(idx.account)) ?? settings.defaultAccount ?? "UPI";
    const subcategory = get(idx.subcategory);
    const merchant = get(idx.merchant);
    const receipt = get(idx.receipt);
    const tags = get(idx.tags)
      .split(/[;|]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20);

    valid.push({
      amount,
      currency,
      description: description.slice(0, 200),
      ...(merchant ? { merchant: merchant.slice(0, 100) } : {}),
      account,
      category: category.slice(0, 80),
      ...(subcategory ? { subcategory: subcategory.slice(0, 80) } : {}),
      tags,
      date: dateIso as string,
      type,
      ...(receipt && /^https?:\/\//.test(receipt)
        ? { receipt_url: receipt }
        : {}),
    });
  });

  return { valid, invalid };
}

export function downloadCsv(csv: string, filename: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
