"use client";

import { useId, useRef, useState, type FormEvent } from "react";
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
  "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus-visible:outline-accent";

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
  borrowers,
  onClose,
  onSave,
}: {
  loan?: LendingRecord;
  borrowers: Borrower[];
  onClose: () => void;
  onSave: (saved: LendingRecord) => void;
}) {
  const titleId = useId();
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
    const amount = parseAmount(String(data.get("amount") ?? ""));
    if (amount === null) {
      setError(
        "Enter a positive amount in rupees, with up to two decimal places.",
      );
      return;
    }
    if (loan && amount > outstanding(loan.payload)) {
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
      aria-labelledby={titleId}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
    >
      <form className="space-y-5 p-5 sm:p-6" onSubmit={submit}>
        <header>
          <h2 id={titleId} className="text-xl font-semibold text-zinc-50">
            {title}
          </h2>
          {loan && (
            <p className="mt-1 text-sm text-zinc-400">
              {formatAmount(outstanding(loan.payload))} outstanding
            </p>
          )}
        </header>
        <fieldset disabled={saving} className="min-w-0 space-y-4">
          {!loan && (
            <label className="grid gap-1.5 text-sm font-medium text-zinc-200">
              Borrower
              <select
                className={fieldClass}
                name="person"
                required
                defaultValue=""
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
          <label className="grid gap-1.5 text-sm font-medium text-zinc-200">
            Amount (₹)
            <input
              className={fieldClass}
              name="amount"
              type="text"
              inputMode="decimal"
              required
              placeholder="0.00"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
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
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : title}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
