"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { CURRENCIES } from "@/modules/expenses/lib/format";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import type { Borrower } from "@/modules/lending/model";
import { shift } from "@/lib/dashboard/period";
import { cn } from "@/lib/utils";
import { control } from "./Editor";

export const kinds: Record<string, string> = {
  todo: "Task",
  ideas: "Idea",
  expenses: "Expense",
  lending: "Loan",
};
const field = cn(control, "w-full mt-1 mb-3 min-w-0");
export function parseCapture(input: string, today: string, currency: string) {
  const money = input.match(
    /^(spent|lent)\s*(₹|\$|€|£|INR|USD)?\s*([\d,]+(?:\.\d{1,2})?)\s+(?:on |to )?(.+)$/i,
  );
  if (money)
    return {
      kind: money[1].toLowerCase() === "spent" ? "expenses" : "lending",
      title: money[4],
      amount: money[3].replaceAll(",", ""),
      code:
        (
          { "₹": "INR", $: "USD", "€": "EUR", "£": "GBP" } as Record<
            string,
            string
          >
        )[money[2]] ||
        money[2]?.toUpperCase() ||
        currency,
    };
  const idea = input.match(/^idea:\s*(.+)/i);
  if (idea) return { kind: "ideas", title: idea[1] };
  const due = input.match(
    / (today|tomorrow|next (sunday|monday|tuesday|wednesday|thursday|friday|saturday))$/i,
  );
  const weekday = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ].indexOf(due?.[2]?.toLowerCase() || "");
  const offset =
    weekday >= 0
      ? (weekday - new Date(today).getUTCDay() + 7) % 7 || 7
      : Number(due?.[1].toLowerCase() === "tomorrow");
  return {
    kind: "todo",
    title: input
      .replace(/^remind me to |^task:\s*/i, "")
      .slice(0, due ? -due[0].length : undefined),
    due: due ? shift(today, offset) : "",
  };
}
export default function Capture({
  modules,
  currency,
  today,
  onClose,
  saved,
}: {
  modules: string[];
  currency: string;
  today: string;
  onClose: () => void;
  saved: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const choices = Object.keys(kinds).filter(
    (k) =>
      modules.includes(k) && (k !== "lending" || modules.includes("people")),
  );
  const [kind, select] = useState(choices[0]),
    [title, setTitle] = useState(""),
    [due, setDue] = useState("");
  const [amount, setAmount] = useState(""),
    [code, change] = useState(currency),
    [category, setCategory] = useState("Other");
  const [borrowers, load] = useState<Borrower[]>(),
    [person, choose] = useState("");
  const [error, fail] = useState(""),
    [busy, save] = useState(false);
  const [id] = useState(() =>
    crypto.randomUUID().replaceAll("-", "").slice(0, 24),
  );
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (kind !== "lending" || borrowers) return;
    const ac = new AbortController();
    fetch("/api/lending?borrowersOnly=1", { signal: ac.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        load((await r.json()).data.borrowers);
      })
      .catch(() => {
        if (!ac.signal.aborted) {
          fail("Could not load People.");
          load([]);
        }
      });
    return () => ac.abort();
  }, [kind, borrowers]);
  function parse() {
    const parsed = parseCapture(title.trim(), today, currency);
    if (parsed.kind === "lending" && parsed.code !== "INR") {
      fail("Loans are recorded in INR. Check the currency before saving.");
      return;
    }
    if (!choices.includes(parsed.kind)) {
      fail("That module is unavailable.");
      return;
    }
    fail("");
    select(parsed.kind);
    choose("");
    setTitle(parsed.title);
    setAmount(parsed.amount || "");
    change(parsed.code || currency);
    setDue(parsed.due || "");
  }
  async function submit() {
    if (busy) return;
    save(true);
    fail("");
    const expense = kind === "expenses",
      loan = kind === "lending";
    const payload = expense
      ? {
          description: title.trim(),
          amount: Number(amount),
          currency: code,
          category: category.trim(),
          date: new Date().toISOString(),
        }
      : {
          title: title.trim(),
          due_date:
            kind === "todo" && due
              ? new Date(due + "T12:00:00").toISOString()
              : undefined,
        };
    const body = loan
      ? {
          id,
          borrower_id: person,
          principal: Math.round(Number(amount) * 100),
          lent_on: today,
          due_on: due || undefined,
        }
      : {
          module_type: expense ? "expense" : kind === "ideas" ? "idea" : "todo",
          payload,
          is_public: false,
        };
    try {
      const result = await fetch(loan ? "/api/lending" : "/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!result.ok) {
        fail((await result.json()).error || "Check your entry and retry.");
        return;
      }
      saved(kinds[kind] + " added");
    } catch {
      fail("Could not confirm this entry. Check the module before retrying.");
    } finally {
      save(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      aria-labelledby="add-title"
      className="m-auto w-[min(92vw,460px)] rounded-2xl bg-[var(--surface)] text-zinc-100 p-6 backdrop:bg-zinc-950/70 border border-zinc-800"
    >
      <form
        className="text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={busy}>
          <div className="flex justify-between items-center mb-4">
            <h2 id="add-title" className="font-semibold text-xl">
              Quick add
            </h2>
            <button
              type="button"
              aria-label="Close"
              className="rounded-md p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              onClick={onClose}
            >
              <X size={18} />
            </button>
          </div>
          <label>
            Save as
            <select
              className={field}
              value={kind}
              onChange={(e) => {
                select(e.target.value);
                fail("");
              }}
            >
              {choices.map((k) => (
                <option key={k} value={k}>
                  {kinds[k]}
                </option>
              ))}
            </select>
          </label>
          {kind !== "lending" && (
            <>
              <label>
                {kind === "expenses" ? "Description" : "Title"}
                <input
                  autoFocus
                  required
                  minLength={kind === "expenses" ? 2 : 1}
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="What’s on your mind?"
                  className={field}
                />
              </label>
              <p className="text-xs text-zinc-400 mb-4">
                <button
                  type="button"
                  className="text-accent mr-2 py-1"
                  onClick={parse}
                >
                  Interpret text
                </button>
                Try “Spent ₹450 on lunch” or “Idea: a new post”.
              </p>
            </>
          )}
          {kind === "lending" &&
            (!borrowers ? (
              <div role="status">
                <span className="sr-only">Loading borrowers</span>
                <SkeletonBlock className="h-12 my-3" />
              </div>
            ) : (
              <label>
                Borrower {title && "· " + title}
                <select
                  className={field}
                  value={person}
                  required
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">
                    {borrowers.length
                      ? "Choose from People"
                      : "Add a contact in People first"}
                  </option>
                  {borrowers.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          {(kind === "expenses" || kind === "lending") && (
            <label>
              Amount {kind === "lending" && "(INR)"}
              <input
                required
                className={field}
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          )}
          {kind === "expenses" && (
            <>
              <label>
                Currency
                <select
                  className={field}
                  value={code}
                  onChange={(e) => change(e.target.value)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Category
                <input
                  className={field}
                  required
                  maxLength={80}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </label>
            </>
          )}
          {(kind === "todo" || kind === "lending") && (
            <label>
              Due date (optional)
              <input
                type="date"
                className={field}
                value={due}
                min={kind === "lending" ? today : undefined}
                onChange={(e) => setDue(e.target.value)}
              />
            </label>
          )}
          {error && (
            <p className="text-danger mb-2" role="alert">
              {error}
            </p>
          )}
          <button
            className={cn(control, "w-full bg-zinc-50 text-zinc-950")}
            disabled={kind === "lending" && !person}
          >
            {busy ? "Saving…" : "Save " + kinds[kind].toLowerCase()}
          </button>
        </fieldset>
      </form>
    </dialog>
  );
}
