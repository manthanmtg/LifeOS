"use client";
import CategoryMark from "../components/CategoryMark";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { ContentListSkeleton } from "@/components/ui/Skeletons";
import ConfirmDialog from "../components/ConfirmDialog";
import type { ExpenseScheduleRecord } from "@/lib/expenses/schedules";
import { ACCOUNTS, CURRENCIES } from "../lib/format";
import {
  categoryNames,
  subcategoriesFor,
  type ExpenseSettings,
} from "../components/types";

const field =
  "min-h-11 min-w-0 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-zinc-100";
const button =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-700 px-4 text-sm font-medium hover:bg-zinc-800 disabled:opacity-50";
const cycles = ["daily", "weekly", "monthly", "quarterly", "yearly"];

async function request(path: string, options?: RequestInit) {
  const response = await fetch(`/api/expenses/${path}`, options);
  const body = await response.json();
  if (!response.ok) {
    const issue = Object.values(body.details?.fieldErrors ?? {}).flat()[0];
    throw Object.assign(
      new Error(typeof issue === "string" ? issue : body.error),
      { status: response.status },
    );
  }
  return body.data;
}

export default function SchedulesTab({
  settings,
  onPosted,
}: {
  settings: ExpenseSettings;
  onPosted: () => Promise<void>;
}) {
  const [schedules, setSchedules] = useState<ExpenseScheduleRecord[]>([]);
  const [editing, setEditing] = useState<ExpenseScheduleRecord | "new" | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [deleteTarget, setDeleteTarget] =
    useState<ExpenseScheduleRecord | null>(null);

  const refresh = useCallback(async () => {
    try {
      const fresh: ExpenseScheduleRecord[] = await request("schedules");
      setSchedules(fresh);
      return fresh;
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const input: Record<string, unknown> = {
      ...Object.fromEntries(values),
      amount: Number(values.get("amount")),
      active: values.has("active"),
    };
    // Empty subcategory or merchant means "none" — omit them instead of "".
    if (!input.subcategory) delete input.subcategory;
    if (!input.merchant) delete input.merchant;
    const record = editing === "new" ? null : editing;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await request("schedules", {
        method: record ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          record ? { id: record.id, version: record.version, input } : input,
        ),
      });
      setEditing(null);
      setStatus("Schedule saved.");
      await refresh();
    } catch (err) {
      setError((err as Error).message);
      if (record && (err as { status?: number }).status === 409) {
        const fresh = await refresh();
        if (fresh) {
          const latest = fresh.find(({ id }) => record.id === id);
          openEditor(latest?.posting_pending ? null : (latest ?? null));
          setError(
            latest?.posting_pending
              ? "This schedule has pending entries. Post due entries before editing it."
              : "The schedule changed. Review the latest values before saving again.",
          );
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!deleteTarget) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await request("schedules", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: deleteTarget.id,
          version: deleteTarget.version,
        }),
      });
      setDeleteTarget(null);
      setStatus("Schedule deleted.");
      await refresh();
    } catch (err) {
      setError((err as Error).message);
      if ((err as { status?: number }).status === 409) {
        setDeleteTarget(null);
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function postDue() {
    setBusy(true);
    setStatus("");
    setError("");
    try {
      const result = await request("auto-post", { method: "POST" });
      setStatus(
        `Posted ${result.created}. Skipped ${result.skipped} outside the catch-up window.`,
      );
      if (result.failed)
        setError(`${result.failed} schedule(s) failed. Try posting again.`);
      await Promise.all([refresh(), onPosted()]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const record = editing === "new" ? null : editing;
  const categories = new Set([
    ...categoryNames(settings),
    ...(record ? [record.category] : []),
  ]);
  // The subcategory list follows the currently chosen category. Editing keeps
  // the record's own category/subcategory even when settings no longer list it.
  const [formCategory, setFormCategory] = useState("");
  const categoryValue = formCategory || record?.category || [...categories][0];
  const subcategoryOptions = [
    ...new Set([
      ...subcategoriesFor(settings, categoryValue),
      ...(record?.subcategory ? [record.subcategory] : []),
    ]),
  ];

  function openEditor(value: ExpenseScheduleRecord | "new" | null) {
    setFormCategory("");
    setEditing(value);
  }

  return (
    <section className="min-w-0 space-y-3 lg:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-semibold text-xl text-zinc-50 lg:text-2xl">
            Scheduled expenses
          </h2>
          <p className="mt-1 max-w-lg text-xs leading-relaxed text-zinc-400 lg:text-sm">
            Due entries post when you open the dashboard or choose Post due
            entries. Each schedule catches up on its latest three dates.
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap gap-2 max-lg:[&>button]:px-3">
          <button
            className={button}
            disabled={busy || loading || !!editing}
            onClick={() => void postDue()}
          >
            Post due entries
          </button>
          <button
            className={`${button} border-accent/40 bg-accent/15 text-accent`}
            disabled={busy || !!editing}
            onClick={() => openEditor("new")}
          >
            <Plus size={16} aria-hidden="true" /> New schedule
          </button>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-danger/10 p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="text-sm text-success">
          {status}
        </p>
      )}
      {editing && (
        <form
          key={record?.version ?? "new"}
          onSubmit={save}
          className="grid min-w-0 grid-cols-2 gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 lg:grid-cols-4 lg:gap-4 lg:p-5"
        >
          <h3 className="font-semibold text-zinc-100 col-span-2 lg:col-span-4">
            {record ? "Edit schedule" : "New schedule"}
          </h3>
          <label className="min-w-0 space-y-1 text-sm col-span-2">
            Description
            <input
              autoFocus
              className={field}
              name="description"
              required
              minLength={2}
              maxLength={200}
              defaultValue={record?.description}
            />
          </label>
          <label className="min-w-0 space-y-1 text-sm max-sm:col-span-2">
            Merchant
            <input
              className={field}
              name="merchant"
              maxLength={100}
              placeholder="Optional — e.g. Amazon"
              defaultValue={record?.merchant ?? ""}
            />
          </label>
          <label className="min-w-0 space-y-1 text-sm">
            Amount
            <input
              className={field}
              name="amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              required
              defaultValue={record?.amount}
            />
          </label>
          <label className="min-w-0 space-y-1 text-sm">
            Currency
            <select
              className={field}
              name="currency"
              defaultValue={record?.currency ?? settings.defaultCurrency}
            >
              {[
                ...new Set([
                  ...CURRENCIES,
                  record?.currency ?? settings.defaultCurrency,
                ]),
              ].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="min-w-0 space-y-1 text-sm">
            Category
            <select
              className={field}
              name="category"
              defaultValue={record?.category}
              value={formCategory ? formCategory : undefined}
              onChange={(e) => setFormCategory(e.target.value)}
            >
              {[...categories].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="min-w-0 space-y-1 text-sm">
            Subcategory
            <select
              className={field}
              name="subcategory"
              defaultValue={record?.subcategory ?? ""}
              key={categoryValue}
            >
              <option value="">None</option>
              {subcategoryOptions.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="min-w-0 space-y-1 text-sm">
            Account
            <select
              className={field}
              name="account"
              defaultValue={record?.account ?? settings.defaultAccount}
            >
              {ACCOUNTS.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="min-w-0 space-y-1 text-sm">
            Frequency
            <select
              className={`${field} capitalize`}
              name="billing_cycle"
              defaultValue={record?.billing_cycle ?? "monthly"}
            >
              {cycles.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0 space-y-1 text-sm max-sm:col-span-2">
            {record ? "Next date" : "First date"}
            <input
              className={field}
              name="next_date"
              type="date"
              required
              defaultValue={
                record?.next_date ?? new Date().toISOString().slice(0, 10)
              }
            />
          </label>
          <div className="col-span-2 flex flex-wrap items-center justify-end gap-2 max-lg:border-t max-lg:border-zinc-800 max-lg:pt-3 max-sm:[&>button]:px-2 lg:col-span-4 lg:gap-3">
            <label className="mr-auto flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="active"
                defaultChecked={record?.active ?? true}
              />{" "}
              Active
            </label>
            <button
              className={button}
              type="button"
              disabled={busy}
              onClick={() => openEditor(null)}
            >
              Cancel
            </button>
            <button
              className={`${button} border-accent/40 text-accent`}
              disabled={busy}
            >
              {busy ? "Saving…" : "Save schedule"}
            </button>
          </div>
        </form>
      )}
      {loading ? (
        <ContentListSkeleton />
      ) : schedules.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-700 p-8 text-center text-sm text-zinc-400">
          <CalendarClock
            className="mx-auto mb-3 text-accent"
            aria-hidden="true"
          />
          {error ? (
            <button className={button} onClick={() => void refresh()}>
              Retry loading schedules
            </button>
          ) : (
            "No scheduled expenses yet."
          )}
        </div>
      ) : (
        <ul className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900/40">
          {schedules.map((schedule) => (
            <li
              key={schedule.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <CategoryMark name={schedule.category} />
                <div className="min-w-0">
                  <h3 className="break-words font-medium text-zinc-100">
                    {schedule.description}
                  </h3>
                  <p className="text-sm text-zinc-400">
                    {schedule.posting_pending
                      ? "Posting pending"
                      : schedule.active
                        ? "Active"
                        : "Paused"}{" "}
                    · {schedule.billing_cycle} · {schedule.next_date} ·{" "}
                    {schedule.category}
                    {schedule.subcategory ? ` · ${schedule.subcategory}` : ""}
                    {schedule.merchant ? ` · ${schedule.merchant}` : ""} ·{" "}
                    {schedule.account}
                  </p>
                </div>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2 lg:gap-3">
                <span className="tabular-nums text-zinc-50 font-semibold">
                  {new Intl.NumberFormat(undefined, {
                    style: "currency",
                    currency: schedule.currency,
                  }).format(schedule.amount)}
                </span>
                <button
                  className={button}
                  disabled={busy || !!editing || schedule.posting_pending}
                  onClick={() => openEditor(schedule)}
                >
                  Edit<span className="sr-only"> {schedule.description}</span>
                </button>
                <button
                  className={`${button} border-danger/40 text-danger hover:bg-danger/10`}
                  disabled={busy || !!editing}
                  onClick={() => setDeleteTarget(schedule)}
                  aria-label={`Delete schedule ${schedule.description}`}
                >
                  <Trash2 size={16} aria-hidden="true" />
                  <span className="sr-only">Delete {schedule.description}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete schedule"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.description}"? Already posted entries stay in the ledger.`
            : ""
        }
        confirmLabel="Delete"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
