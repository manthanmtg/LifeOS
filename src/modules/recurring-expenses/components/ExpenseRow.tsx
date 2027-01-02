"use client";

import { memo, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  BellOff,
  BookOpen,
  ChevronDown,
  Cloud,
  Copy,
  CreditCard,
  Dumbbell,
  Edit3,
  Ellipsis,
  ExternalLink,
  Gamepad2,
  GraduationCap,
  GripVertical,
  HeartPulse,
  House,
  Landmark,
  Music,
  Notebook,
  Plane,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Tv,
  Zap,
  type LucideIcon,
} from "lucide-react";
import ActionMenu from "@/components/ui/ActionMenu";
import { cn } from "@/lib/utils";
import { formatCurrency, type NumberFormat } from "@/lib/formatters";
import { monthlyEquivalent, renewalRemindersEnabled } from "../analytics";
import { getRecurringCurrencySymbol } from "../config";
import type { RecurringExpense, RecurringSortMode } from "../types";

const icons: Record<string, LucideIcon> = {
  emi: Landmark,
  insurance: ShieldCheck,
  investment: TrendingUp,
  housing: House,
  streaming: Tv,
  "cloud/saas": Cloud,
  music: Music,
  news: BookOpen,
  gaming: Gamepad2,
  fitness: Dumbbell,
  productivity: Notebook,
  utilities: Zap,
  education: GraduationCap,
  health: HeartPulse,
  travel: Plane,
};
const cycleLabel = {
  daily: "day",
  weekly: "week",
  monthly: "month",
  quarterly: "quarter",
  yearly: "year",
};
const columns =
  "@4xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_5.5rem] @4xl:gap-4 @4xl:px-5";

export function LedgerHead({
  sort,
  onSort,
  yearly,
}: {
  sort: RecurringSortMode;
  onSort: (sort: RecurringSortMode) => void;
  yearly: boolean;
}) {
  return (
    <div
      className={cn(
        "hidden border-b border-zinc-800 bg-zinc-800/20 text-xs font-semibold text-zinc-400 @4xl:grid",
        columns,
      )}
    >
      {(
        [
          ["Expense", "name"],
          ["Billing amount", "cost"],
          [yearly ? "Yearly equivalent" : "Monthly equivalent", "monthly-eq"],
          ["Next due", "renewal"],
        ] as const
      ).map(([label, key], i) => {
        const active = sort.startsWith(key + "-");
        const next: RecurringSortMode =
          sort === `${key}-asc` ? `${key}-desc` : `${key}-asc`;
        const Arrow = sort === `${key}-asc` ? ArrowUp : ArrowDown;
        return (
          <button
            key={key}
            onClick={() => onSort(next)}
            aria-label={`Sort by ${label} ${next.endsWith("asc") ? "ascending" : "descending"}`}
            className={cn(
              "flex min-h-11 items-center gap-1 text-left transition-colors hover:text-zinc-100",
              i === 0 && "pl-7",
              (i === 1 || i === 2) && "justify-end text-right",
              i === 3 && "pl-2 @5xl:pl-12",
              active && "text-zinc-100",
            )}
          >
            {label}
            {active && <Arrow className="size-3.5 shrink-0" />}
          </button>
        );
      })}
    </div>
  );
}

interface Props {
  expense: RecurringExpense;
  numberFormat: NumberFormat;
  days: number | null;
  warningDays: number;
  grid: boolean;
  yearly: boolean;
  busy: boolean;
  reordering: boolean;
  onRenew: (s: RecurringExpense) => void;
  onDeRenew: (s: RecurringExpense) => void;
  onEdit: (s: RecurringExpense) => void;
  onDuplicate: (s: RecurringExpense) => void;
  onDelete: (id: string) => void;
}

const action =
  "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50";
export default memo(function ExpenseRow({
  expense,
  numberFormat,
  days,
  warningDays,
  grid,
  yearly,
  busy,
  reordering,
  onRenew,
  onDeRenew,
  onEdit,
  onDuplicate,
  onDelete,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: expense._id, disabled: reordering });
  const p = expense.payload;
  const category = p.category.toLowerCase();
  const Icon = Object.hasOwn(icons, category) ? icons[category] : CreditCard;
  const monthly = monthlyEquivalent(p.cost, p.billing_cycle);
  const money = (amount: number) =>
    formatCurrency(
      amount,
      getRecurringCurrencySymbol(p.currency),
      numberFormat,
    );
  const date = new Date(p.next_renewal_date).toLocaleDateString("en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const muted = !renewalRemindersEnabled(p);
  const highlight = days !== null && days <= warningDays;
  const due = !p.is_active
    ? "Inactive"
    : days === null
      ? date
      : days < 0
        ? "Overdue"
        : days === 0
          ? "Today"
          : days === 1
            ? "Tomorrow"
            : date;
  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      aria-label={p.name}
      className={cn(
        "relative min-w-0 text-sm text-zinc-100 tabular-nums transition-colors hover:bg-accent/5 has-[[role=group]]:z-10",
        grid
          ? "rounded-2xl border border-zinc-800 bg-zinc-900"
          : "border-b border-zinc-800/75 last:border-0",
        isDragging && "opacity-30",
      )}
    >
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-1 px-3 py-3 sm:px-4",
          grid ? "gap-y-3" : columns,
        )}
      >
        <div className="flex min-w-0 items-center">
          <button
            {...attributes}
            {...listeners}
            aria-label={`Drag ${p.name}`}
            className="flex h-11 w-6 shrink-0 touch-none cursor-grab items-center text-zinc-500 transition-colors hover:text-zinc-200 active:cursor-grabbing"
          >
            <GripVertical className="size-4" />
          </button>
          <button
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <span
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent",
                ["insurance", "housing", "health"].includes(category) &&
                  "bg-(--series-secondary)/10 text-(--series-secondary)",
                ["investment", "utilities", "music"].includes(category) &&
                  "bg-(--series-primary)/10 text-(--series-primary)",
                !p.is_active && "bg-zinc-800 text-zinc-400",
              )}
            >
              <Icon strokeWidth={1.8} className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block wrap-anywhere font-semibold text-zinc-50">
                {p.name}
              </span>
              <span className="block wrap-anywhere text-xs text-zinc-400">
                {p.category}
              </span>
            </span>
            <ChevronDown
              className={cn(
                "size-3.5 shrink-0 text-zinc-500 motion-safe:transition-transform",
                expanded && "rotate-180",
              )}
            />
          </button>
        </div>
        <div
          className={cn(
            "col-start-1 row-start-2 wrap-anywhere",
            !grid && "@4xl:col-auto @4xl:row-auto @4xl:text-right",
          )}
        >
          {money(p.cost)}{" "}
          <span className="text-zinc-400">/ {cycleLabel[p.billing_cycle]}</span>
        </div>
        <div
          className={cn(
            "row-start-2 text-right font-semibold text-zinc-50",
            !grid && "row-span-2 @4xl:row-auto @4xl:text-base",
          )}
        >
          {money(monthly * (yearly ? 12 : 1))}
          <span
            className={cn(
              "block text-xs font-normal text-zinc-400",
              !grid && "@4xl:hidden",
            )}
          >
            {yearly ? "Yearly" : "Monthly"} eq.
          </span>
        </div>
        <div
          className={cn(
            "flex min-h-6 flex-wrap items-center gap-2 text-zinc-300",
            grid
              ? "col-span-2"
              : "col-start-1 row-start-3 text-xs @4xl:col-auto @4xl:row-auto @4xl:text-sm @4xl:pl-2 @5xl:pl-12",
          )}
        >
          <time
            title={date}
            dateTime={p.next_renewal_date}
            className={cn(
              highlight &&
                "rounded-md px-2 py-1 text-xs font-semibold text-zinc-100",
              highlight && (days < 0 ? "bg-danger/15" : "bg-warning/15"),
            )}
          >
            {due}
          </time>
          {muted && (
            <span title="Reminders off">
              <BellOff
                aria-label="Reminders off"
                className="size-4 text-zinc-400"
              />
            </span>
          )}
        </div>
        <div
          className={cn(
            "col-start-2 row-start-1 flex justify-end",
            !grid && "@4xl:col-auto @4xl:row-auto",
          )}
        >
          <button
            aria-label="Mark as renewed"
            title="Mark as renewed"
            disabled={busy}
            onClick={() => onRenew(expense)}
            className="grid size-11 place-items-center rounded-xl text-zinc-400 transition-colors hover:bg-accent/10 hover:text-accent disabled:opacity-50"
          >
            {busy ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <RotateCw className="size-4" />
            )}
          </button>
          <ActionMenu label={`Actions for ${p.name}`} icon={Ellipsis}>
            <button
              className={action}
              disabled={busy}
              onClick={() => onEdit(expense)}
            >
              <Edit3 className="size-4" />
              Edit expense
            </button>
            <button
              className={action}
              disabled={busy}
              onClick={() => onDuplicate(expense)}
            >
              <Copy className="size-4" />
              Duplicate expense
            </button>
            <button
              className={action}
              disabled={busy}
              onClick={() => onDeRenew(expense)}
            >
              <RotateCcw className="size-4" />
              Previous billing cycle
            </button>
            {p.url && (
              <a
                className={action}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="size-4" />
                Open URL
              </a>
            )}
            <button
              className={cn(action, "text-danger")}
              disabled={busy}
              onClick={() => onDelete(expense._id)}
            >
              <Trash2 className="size-4" />
              Delete expense
            </button>
          </ActionMenu>
        </div>
      </div>
      {expanded && (
        <div className="mx-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-zinc-800 py-4 text-sm text-zinc-300">
          <span>
            {yearly ? "Monthly" : "Annual"} equivalent{" "}
            <strong>{money(monthly * (yearly ? 1 : 12))}</strong>
          </span>
          <span>Renewal · {date}</span>
          <span>Reminders {muted ? "off" : "on"}</span>
          {p.last_auto_post && (
            <span>
              Last automatic posting ·{" "}
              {new Date(p.last_auto_post.posted_at).toLocaleDateString(
                "en-GB",
                { dateStyle: "medium" },
              )}
            </span>
          )}
          {p.notes && (
            <p className="w-full whitespace-pre-wrap wrap-anywhere">
              {p.notes}
            </p>
          )}
        </div>
      )}
    </article>
  );
});
