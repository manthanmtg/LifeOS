"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { ArrowDownLeft, ArrowUpRight, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { saveLending } from "./client";
import {
  formatAmount,
  outstanding,
  parseAmount,
  type Borrower,
  type LendingRecord,
} from "./model";

const fieldClass =
  "min-h-11 min-w-0 w-full rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-base font-normal text-zinc-100 placeholder:text-zinc-500 focus-visible:outline-accent sm:text-sm";

function newOperationId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export default function LoanDialog({
  loan,
  borrowerName,
  borrowers,
  onClose,
  onSave,
}: {
  loan?: LendingRecord;
  borrowerName?: string;
  borrowers: Borrower[];
  onClose: () => void;
  onSave: (saved: LendingRecord) => void;
}) {
  const titleId = useId();
  const amountId = useId();
  const amountInput = useRef<HTMLInputElement>(null);
  const personInput = useRef<HTMLSelectElement>(null);
  const [personId, setPersonId] = useState("");
  const [entered, setEntered] = useState("");
  const balance = loan ? outstanding(loan.payload) : 0;
  const amount = parseAmount(entered);
  const Direction = loan ? ArrowDownLeft : ArrowUpRight;
  const operationId = useRef<string | null>(null);
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [today] = useState(() => new Date().toLocaleDateString("sv-SE"));
  const minimumDate = loan?.payload.lent_on;
  const title = loan ? "Record repayment" : "Record loan";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    if (amount === null) {
      setError(
        "Enter a positive amount in rupees, with up to two decimal places.",
      );
      return;
    }
    if (loan && amount > balance) {
      setError("Repayment exceeds the outstanding balance.");
      return;
    }

    const date = String(data.get("date"));
    const dueDate = data.get("due");
    if (typeof dueDate === "string" && dueDate && dueDate < date) {
      setError("Due date must be on or after the loan date.");
      return;
    }
    const note = String(data.get("note") ?? "").trim() || undefined;
    submitting.current = true;
    setSaving(true);
    setError("");

    try {
      operationId.current ??= newOperationId();
      const body = loan
        ? { id: operationId.current, amount, paid_on: date, note }
        : {
            id: operationId.current.replaceAll("-", "").slice(0, 24),
            borrower_id: data.get("person"),
            principal: amount,
            lent_on: date,
            due_on: dueDate || undefined,
            note,
          };
      onSave(await saveLending(body, loan?._id));
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to save. Please try again.",
      );
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog
      isOpen
      onClose={() => {
        if (!submitting.current) onClose();
      }}
      initialFocusRef={loan ? amountInput : personInput}
      aria-labelledby={titleId}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border-[var(--hairline)] bg-[var(--surface)]"
    >
      <form
        className="space-y-5 p-5 tabular-nums sm:p-6"
        onSubmit={submit}
        onChange={() => setError("")}
      >
        <header className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--ink-panel)] text-[var(--ink-chart)]">
            <Direction aria-hidden="true" className="size-6" />
          </span>
          <h2
            id={titleId}
            className="text-xl font-bold tracking-tight text-zinc-50"
          >
            {title}
          </h2>
          <button
            aria-label="Close"
            type="button"
            disabled={saving}
            onClick={onClose}
            className="ml-auto grid size-11 shrink-0 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-800/50"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        {loan && (
          <div className="rounded-xl bg-[var(--ink-panel)] px-4 py-4 text-[var(--ink-text)]">
            <p className="text-sm font-medium [overflow-wrap:anywhere]">
              {borrowerName ?? loan.payload.borrower_name}
            </p>
            <p className="mt-1 text-xl font-bold tracking-tight">
              {formatAmount(balance)}{" "}
              <span className="text-sm font-normal tracking-normal opacity-80">
                outstanding
              </span>
            </p>
          </div>
        )}
        <fieldset disabled={saving} className="min-w-0 space-y-4">
          {!loan && (
            <label className="grid gap-1.5 text-sm font-medium text-zinc-200">
              Borrower
              <select
                className={fieldClass}
                ref={personInput}
                name="person"
                required
                value={personId}
                onChange={(event) => setPersonId(event.target.value)}
              >
                <option value="" disabled>
                  Choose a People contact
                </option>
                {borrowers.map((person) => (
                  <option key={person._id} value={person._id}>
                    {person.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm font-medium text-zinc-200">
              <label htmlFor={amountId}>Amount (₹)</label>
              {loan && (
                <button
                  type="button"
                  onClick={() => {
                    setEntered((balance / 100).toFixed(2));
                    setError("");
                  }}
                  className="-my-1.5 min-h-11 rounded-lg text-[13px] font-semibold text-[color-mix(in_srgb,var(--series-secondary)_48%,var(--zinc-50))] underline-offset-4 hover:underline"
                >
                  Use full balance
                </button>
              )}
            </div>
            <input
              ref={amountInput}
              id={amountId}
              className={fieldClass}
              name="amount"
              type="text"
              inputMode="decimal"
              required
              value={entered}
              onChange={(event) => setEntered(event.target.value)}
              placeholder="0.00"
            />
            {loan && amount !== null && amount <= balance && (
              <p aria-live="polite" className="text-[13px] text-zinc-400">
                Remaining after payment{" "}
                <strong className="text-zinc-200">
                  {formatAmount(balance - amount)}
                </strong>
              </p>
            )}
          </div>
          <div className={loan ? "grid" : "grid gap-4 sm:grid-cols-2"}>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium text-zinc-200">
              {loan ? "Repayment date" : "Loan date"}
              <input
                className={fieldClass}
                name="date"
                type="date"
                min={minimumDate}
                defaultValue={
                  minimumDate && minimumDate > today ? minimumDate : today
                }
                required
              />
            </label>
            {!loan && (
              <label className="grid min-w-0 gap-1.5 text-sm font-medium text-zinc-200">
                <span>
                  Due date{" "}
                  <span className="font-normal text-zinc-400">(optional)</span>
                </span>
                <input className={fieldClass} name="due" type="date" />
              </label>
            )}
          </div>
          <label className="grid gap-1.5 text-sm font-medium text-zinc-200">
            <span>
              Note <span className="font-normal text-zinc-400">(optional)</span>
            </span>
            <textarea
              className={fieldClass}
              name="note"
              rows={2}
              maxLength={500}
            />
          </label>
        </fieldset>
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-[color-mix(in_srgb,var(--danger)_55%,var(--zinc-50))]"
          >
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--hairline)] pt-4">
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl px-3 text-sm font-semibold normal-case tracking-normal"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="h-11 rounded-xl px-3 text-sm font-semibold normal-case tracking-normal shadow-sm"
          >
            {saving ? "Saving…" : title}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
