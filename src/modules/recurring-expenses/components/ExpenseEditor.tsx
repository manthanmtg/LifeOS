"use client";
import { ModuleChannels } from "@/components/notifications/ModuleChannels";

import { useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight,
  Bell,
  BellOff,
  Check,
  ChevronDown,
  Link2,
  Plus,
  Repeat2,
  X,
} from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { formatCurrency } from "@/lib/formatters";
import { NOTIFICATION_OFFSET_PRESETS } from "@/lib/notifications/contracts";
import {
  buildRecurringRenewalNotificationPreferences,
  getRecurringRenewalOffsets,
  normalizeNotificationOffsetsDays,
  resolveRecurringExpenseNotificationPreferences,
} from "@/lib/notifications/recurring-preferences";
import { cn } from "@/lib/utils";
import { monthlyEquivalent } from "../analytics";
import { BILLING_CYCLES, getRecurringCurrencySymbol } from "../config";
import type {
  BillingCycle,
  RecurringExpensePayload,
  RecurringExpenseSettings,
} from "../types";

const maxReminders = 10;
const field =
  "mt-1.5 block h-11 min-w-0 w-full rounded-xl border border-zinc-700 bg-(--surface) px-3 text-base font-normal text-zinc-50 placeholder:text-zinc-400 hover:border-zinc-500 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 sm:text-sm";
const label = "min-w-0 text-sm font-medium text-zinc-200";
const secondary =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800";

function formatDate(date: string, daysBefore = 0) {
  if (!date) return "—";
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() - daysBefore);
  return day.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-zinc-100">
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className="flex h-6 w-10 shrink-0 items-center rounded-full bg-zinc-600 p-1 ring-1 ring-inset ring-zinc-400/50 peer-checked:bg-(--ink-panel) peer-checked:[&>span]:translate-x-4 peer-checked:[&>span]:bg-(--ink-chart) peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2"
      >
        <span className="size-4 rounded-full bg-(--ink-text) motion-safe:transition-transform" />
      </span>
      {label}
    </label>
  );
}

function ReminderDays({
  custom,
  setCustom,
  offsets,
  onChange,
  requireOne = false,
}: {
  custom: string | null;
  setCustom: (day: string | null) => void;
  offsets: number[];
  onChange: (offsets: number[]) => void;
  requireOne?: boolean;
}) {
  const customInput = useRef<HTMLInputElement>(null);
  const choices = Array.from(
    new Set<number>([...NOTIFICATION_OFFSET_PRESETS, ...offsets]),
  ).sort((a, b) => a - b);
  const full = offsets.length >= maxReminders;

  function addCustom() {
    if (!custom || !customInput.current?.reportValidity()) return;
    onChange(normalizeNotificationOffsetsDays([...offsets, Number(custom)]));
    setCustom(null);
  }

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Days before renewal</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((day) => {
          const selected = offsets.includes(day);
          const text =
            day === 0 ? "Renewal day" : day === 1 ? "1 day" : day + " days";
          return (
            <label
              key={day}
              className={cn(
                "relative inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-3 text-xs font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent has-disabled:cursor-default has-disabled:opacity-50",
                selected
                  ? "border-(--ink-chart)/70 bg-(--ink-panel) text-(--ink-text)"
                  : "border-zinc-700 text-zinc-300 hover:border-zinc-500",
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                aria-label={day ? text + " before" : text}
                checked={selected}
                disabled={
                  (full && !selected) ||
                  (requireOne && selected && offsets.length === 1)
                }
                onChange={() =>
                  onChange(
                    selected
                      ? offsets.filter((d) => d !== day)
                      : normalizeNotificationOffsetsDays([...offsets, day]),
                  )
                }
              />
              {selected && (
                <Check
                  aria-hidden="true"
                  className="absolute -top-1.5 -right-1.5 size-4 rounded-full bg-(--ink-chart) p-0.5 text-(--ink-panel)"
                  strokeWidth={3}
                />
              )}
              {text}
            </label>
          );
        })}
        {!full && custom === null && (
          <button
            type="button"
            className={cn(
              secondary,
              "border border-dashed border-zinc-600 text-xs",
            )}
            onClick={() => setCustom("")}
          >
            <Plus className="size-3.5" />
            Custom
          </button>
        )}
      </div>
      {full && (
        <p className="mt-2 text-xs text-zinc-300">
          Remove a reminder to add another. You can set up to {maxReminders}.
        </p>
      )}
      {!full && custom !== null && (
        <div className="mt-3 flex flex-wrap items-center gap-1 text-xs sm:gap-2 sm:text-sm">
          <input
            autoFocus
            ref={customInput}
            aria-label="Custom day offset"
            type="number"
            min={0}
            max={365}
            step={1}
            inputMode="numeric"
            placeholder="0–365"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustom();
              }
            }}
            className={cn(field, "mt-0 w-20 px-2 sm:w-24")}
          />
          days before
          <button
            type="button"
            aria-label="Add reminder"
            disabled={!custom}
            onClick={addCustom}
            className={cn(
              secondary,
              "border border-zinc-700 disabled:opacity-50",
            )}
          >
            Add <span className="hidden sm:inline">reminder</span>
          </button>
          <button
            type="button"
            aria-label="Cancel custom reminder"
            onClick={() => setCustom(null)}
            className={secondary}
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </fieldset>
  );
}

export function DefaultReminderDays({
  offsets,
  onChange,
}: {
  offsets: number[];
  onChange: (days: number[]) => void;
}) {
  const [custom, setCustom] = useState<string | null>(null);
  return (
    <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/40 p-4 md:col-span-2">
      <h3 className="text-sm font-medium text-zinc-200">
        Default days before renewal
      </h3>
      <p className="text-xs text-zinc-400">
        Changes apply to all expenses using the default schedule. Keep at least
        one day selected.
      </p>
      <ReminderDays
        requireOne
        custom={custom}
        setCustom={setCustom}
        offsets={normalizeNotificationOffsetsDays(offsets)}
        onChange={(days) => {
          if (days.length >= maxReminders) setCustom(null);
          onChange(days);
        }}
      />
    </div>
  );
}

interface EditorProps {
  original?: RecurringExpensePayload;
  settings: RecurringExpenseSettings;
  onSave: (payload: RecurringExpensePayload) => Promise<void>;
  onClose: () => void;
}

export default function ExpenseEditor({
  original,
  settings,
  onSave,
  onClose,
}: EditorProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [cost, setCost] = useState(original?.cost.toString() ?? "");
  const [cycle, setCycle] = useState<BillingCycle>(
    original?.billing_cycle ?? "monthly",
  );
  const [renewal, setRenewal] = useState(
    () =>
      original?.next_renewal_date.slice(0, 10) ??
      new Date().toLocaleDateString("sv-SE"),
  );
  const [active, setActive] = useState(original?.is_active ?? true);
  const defaults = normalizeNotificationOffsetsDays(
    settings.defaultNotificationOffsetsDays,
  );
  const [initial] = useState(() => {
    const prefs = resolveRecurringExpenseNotificationPreferences(
      original,
      defaults,
    );
    const rule = prefs.rules.find((rule) => rule.event === "renewal");
    return {
      enabled: original ? prefs.enabled && !!rule : settings.enableReminders,
      override:
        original?.notifications && rule
          ? {
              ids: rule.channel_ids ?? [],
              offsets: getRecurringRenewalOffsets(prefs, defaults),
            }
          : null,
    };
  });
  const [custom, setCustom] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [override, setOverride] = useState(initial.override);
  const ids = override?.ids ?? [];
  const offsets = override?.offsets ?? defaults;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const currency = original?.currency ?? settings.defaultCurrency;
  const symbol = getRecurringCurrencySymbol(currency);
  const category = original?.category || settings.categories[0] || "Other";
  const monthly = monthlyEquivalent(Number(cost), cycle);
  const money = (value: number) =>
    value > 0 && Number.isFinite(value)
      ? formatCurrency(
          value,
          symbol,
          settings.numberFormat,
          Number.isInteger(value) ? 0 : 2,
        )
      : "—";
  const missingTiming = enabled && !offsets.length;
  const pendingCustom = enabled && offsets.length < maxReminders && !!custom;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || missingTiming || pendingCustom) return;
    const data = new FormData(event.currentTarget);
    const notifications =
      original && enabled === initial.enabled && override === initial.override
        ? original.notifications
        : enabled && !override
          ? undefined
          : buildRecurringRenewalNotificationPreferences(enabled, offsets, ids);
    setSaving(true);
    setError("");
    try {
      await onSave({
        ...original,
        name: String(data.get("name")).trim(),
        cost: Number(cost),
        currency,
        category: String(data.get("category")),
        billing_cycle: cycle,
        next_renewal_date: new Date(renewal).toISOString(),
        url: String(data.get("url")).trim() || undefined,
        is_active: active,
        enable_reminders: enabled,
        notifications,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save this expense. Try again.",
      );
      setSaving(false);
    }
  }

  return createPortal(
    <Dialog
      isOpen
      aria-labelledby="expense-editor-title"
      initialFocusRef={nameRef}
      onClose={() => {
        if (!saving) onClose();
      }}
      closeOnBackdrop={false}
      className="max-w-3xl rounded-2xl bg-(--surface) text-zinc-50"
      backdropClassName="bg-(--ink-panel)/50"
    >
      <form
        onSubmit={submit}
        className="flex max-h-[calc(100dvh-3rem)] flex-col"
      >
        <header className="flex shrink-0 items-center justify-between gap-2 overflow-hidden bg-(--ink-panel) px-4 pt-3 text-(--ink-text) sm:px-6 sm:pt-4">
          <h2
            id="expense-editor-title"
            className="flex items-center gap-2.5 text-base font-semibold tracking-tight sm:text-lg"
          >
            <Repeat2 className="size-5 shrink-0 text-(--ink-chart)" />
            {original ? "Edit recurring expense" : "New recurring expense"}
          </h2>
          <button
            type="button"
            aria-label="Close expense editor"
            disabled={saving}
            onClick={onClose}
            className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-(--ink-text)/10"
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:var(--zinc-700)_transparent]">
          <dl
            aria-label="Estimated cost and renewal"
            className="grid grid-cols-[1fr_1fr_1.15fr] gap-2 bg-(--ink-panel) px-4 pt-2 pb-5 text-(--ink-text) sm:gap-6 sm:px-6 sm:pt-3 sm:pb-6"
          >
            {[
              ["Monthly", money(monthly)],
              ["Yearly", money(monthly * 12)],
              ["Next renewal", formatDate(renewal)],
            ].map(([title, value], index) => (
              <div
                key={title}
                className="min-w-0 border-(--ink-text)/20 not-first:border-l not-first:pl-2 sm:not-first:pl-6"
              >
                <dt className="text-xs text-(--ink-text)/80">{title}</dt>
                <dd
                  className={cn(
                    "mt-1 text-sm font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-2xl",
                    index === 0 && "text-(--ink-chart)",
                  )}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <fieldset
            disabled={saving}
            className="grid min-w-0 grid-cols-2 gap-x-4 gap-y-4 p-4 sm:grid-cols-6 sm:p-6"
          >
            <label className={cn(label, "col-span-2 sm:col-span-4")}>
              Name
              <input
                ref={nameRef}
                name="name"
                defaultValue={original?.name}
                required
                pattern=".*\S.*"
                title="Enter a name with at least one non-space character."
                maxLength={100}
                placeholder="e.g. Health insurance"
                className={field}
              />
            </label>
            <label className={cn(label, "col-span-2")}>
              Category
              <span className="relative block">
                <select
                  name="category"
                  defaultValue={category}
                  className={cn(field, "appearance-none pr-8")}
                >
                  {Array.from(new Set([...settings.categories, category])).map(
                    (c) => (
                      <option key={c}>{c}</option>
                    ),
                  )}
                </select>
                <ChevronDown className="pointer-events-none absolute top-3.5 right-3 size-4 text-zinc-400" />
              </span>
            </label>
            <label className={cn(label, "sm:col-span-2")}>
              Cost{" "}
              <span
                aria-hidden="true"
                className="text-xs font-normal text-zinc-400"
              >
                {currency}
              </span>
              <span className="relative mt-1.5 flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3 text-zinc-400"
                >
                  {symbol}
                </span>
                <input
                  aria-label="Cost"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  required
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder="0.00"
                  className={cn(
                    field,
                    "mt-0 tabular-nums",
                    symbol.length === 1 ? "pl-8" : "pl-12",
                  )}
                />
              </span>
            </label>
            <label className={cn(label, "sm:col-span-2")}>
              Billing cycle
              <span className="relative block">
                <select
                  className={cn(field, "appearance-none pr-8")}
                  value={cycle}
                  onChange={(e) => setCycle(e.target.value as BillingCycle)}
                >
                  {BILLING_CYCLES.map((c) => (
                    <option key={c} value={c}>
                      {c.charAt(0).toUpperCase() + c.slice(1)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-3.5 right-3 size-4 text-zinc-400" />
              </span>
            </label>
            <label className={cn(label, "col-span-2")}>
              Next renewal
              <input
                type="date"
                required
                max="9999-12-31"
                value={renewal}
                onChange={(e) => setRenewal(e.target.value)}
                className={cn(field, "[html:not(.light)_&]:scheme-dark")}
              />
            </label>
            <label className={cn(label, "col-span-full")}>
              Website{" "}
              <span className="font-normal text-zinc-400">(optional)</span>
              <span className="relative block">
                <Link2 className="pointer-events-none absolute top-3.5 left-3 size-4 text-zinc-400" />
                <input
                  name="url"
                  type="url"
                  defaultValue={original?.url}
                  maxLength={2048}
                  placeholder="https://…"
                  className={cn(field, "pl-9")}
                />
              </span>
            </label>
          </fieldset>
          <fieldset
            disabled={saving}
            className="mx-4 min-w-0 space-y-3 border-t border-zinc-800 pt-3 pb-5 sm:mx-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <Toggle
                label="Notify of renewal"
                checked={enabled}
                onChange={setEnabled}
              />
              <a
                href="/admin/settings?tab=notifications"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Notification settings"
                className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-zinc-300 hover:underline"
              >
                <span className="hidden sm:inline">Notification settings</span>
                <span className="sm:hidden">Settings</span>{" "}
                <ArrowUpRight className="size-3.5" />
              </a>
            </div>
            {enabled && (
              <ReminderDays
                custom={custom}
                setCustom={setCustom}
                offsets={offsets}
                onChange={(days) => {
                  setOverride({ ids, offsets: days });
                  if (days.length >= maxReminders) setCustom(null);
                }}
              />
            )}
            {enabled && (
              <ModuleChannels
                source="recurring_expense"
                ids={ids}
                onChange={(nextIds) => setOverride({ ids: nextIds, offsets })}
              />
            )}
            {enabled &&
              (override ? (
                <button
                  className="min-h-11 text-left text-xs font-medium text-accent hover:underline"
                  type="button"
                  onClick={() => {
                    setOverride(null);
                    setCustom(null);
                  }}
                >
                  Use default days and all module channels
                </button>
              ) : (
                <p className="text-xs text-zinc-400">
                  Uses the default days and all module channels. Changes to the
                  defaults apply automatically.
                </p>
              ))}
            {pendingCustom ? (
              <p className="text-sm text-zinc-300">
                Add or cancel the custom reminder before saving.
              </p>
            ) : missingTiming ? (
              <p role="alert" className="text-sm text-danger">
                Choose a reminder day or turn off notifications.
              </p>
            ) : (
              <p
                aria-live="polite"
                className="flex items-start gap-2 text-xs leading-5 text-zinc-300"
              >
                {active && enabled ? (
                  <Bell className="mt-0.5 size-4 shrink-0 text-accent" />
                ) : (
                  <BellOff className="mt-0.5 size-4 shrink-0" />
                )}
                {!active
                  ? "Inactive expenses are excluded from totals and reminders."
                  : !enabled
                    ? "Included in totals. No renewal alerts or overdue badges."
                    : renewal
                      ? (offsets.length === 1
                          ? "Reminder · "
                          : "Reminders · ") +
                        [...offsets]
                          .reverse()
                          .map((day) => formatDate(renewal, day))
                          .join(" · ")
                      : "Choose a renewal date to preview reminders."}
              </p>
            )}
          </fieldset>
        </div>
        <footer className="shrink-0 border-t border-zinc-800 bg-zinc-950/50 px-4 py-3 sm:px-6 sm:py-4">
          {error && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {error}
            </p>
          )}
          <fieldset
            disabled={saving}
            className="flex min-w-0 flex-wrap items-center justify-end gap-1 sm:gap-2"
          >
            <div className="mr-auto">
              <Toggle label="Active" checked={active} onChange={setActive} />
            </div>
            <button
              type="button"
              onClick={onClose}
              className={cn(secondary, "px-2 sm:px-3")}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || missingTiming || pendingCustom}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-zinc-50 px-3 sm:px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
            >
              <Check className="hidden size-4 sm:block" />
              {saving ? "Saving…" : original ? "Save changes" : "Add expense"}
            </button>
          </fieldset>
        </footer>
      </form>
    </Dialog>,
    document.body,
  );
}
