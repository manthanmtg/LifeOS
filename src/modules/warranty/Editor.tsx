"use client";
import { ModuleChannels } from "@/components/notifications/ModuleChannels";

import { useRef, useState, type ComponentProps, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, ShieldCheck, Wrench, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import {
  button,
  primary,
  categories,
  serviceTypes,
  editable,
  type Draft,
  type Item,
  type Service,
  type Payload,
} from "./inventory";

export type EditorState =
  | { kind: "item"; item?: Item }
  | { kind: "service"; item: Item; entry?: Service };
const grid = "grid min-w-0 grid-cols-1 gap-3 min-[375px]:grid-cols-2 sm:gap-4";
const label = "min-w-0 text-sm font-medium text-zinc-200";
const input =
  "mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-zinc-700 bg-(--surface) px-3 text-base font-normal text-zinc-50 placeholder:text-zinc-400 focus:border-accent sm:text-sm [html:not(.light)_&]:scheme-dark";

function Field({
  title,
  wide,
  options,
  ...props
}: ComponentProps<"input"> & {
  title: string;
  wide?: boolean;
  options?: Record<string, string>;
}) {
  return (
    <label className={cn(label, wide && "col-span-full")}>
      {title}
      {options ? (
        <select
          className={input}
          name={props.name}
          defaultValue={props.defaultValue}
        >
          {Object.entries(options).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      ) : (
        <input
          className={input}
          maxLength={200}
          pattern={!props.type && props.required ? ".*\\S.*" : undefined}
          max={props.type === "date" ? "9999-12-31" : undefined}
          {...props}
        />
      )}
    </label>
  );
}

function ItemFields({
  p,
  initial,
}: {
  p?: Payload;
  initial: React.RefObject<HTMLInputElement | null>;
}) {
  const [periods, setPeriods] = useState(() => {
    const existing =
      p?.coverages.filter((c) => !c.archived).map((c) => c.id) ?? [];
    return existing.length || p?.coverages.length === 30
      ? existing
      : [crypto.randomUUID()];
  });
  return (
    <>
      <div className={grid}>
        <Field
          title="Item name"
          name="name"
          wide
          ref={initial}
          required
          defaultValue={p?.name}
          placeholder="e.g. Washing machine"
        />
        <Field
          title="Category"
          name="category"
          options={categories}
          defaultValue={p?.category ?? "other"}
        />
        <Field
          title="Purchase date"
          name="purchase_date"
          type="date"
          defaultValue={p?.purchase_date}
        />
        <Field title="Brand" name="brand" defaultValue={p?.brand} />
        <Field title="Model" name="model" defaultValue={p?.model} />
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-1 border-t border-zinc-800 pt-2">
        <h3 className="font-semibold">Coverage</h3>
        <button
          type="button"
          className={button}
          disabled={
            periods.length +
              (p?.coverages.filter((c) => c.archived).length ?? 0) >=
            30
          }
          onClick={() => setPeriods([...periods, crypto.randomUUID()])}
        >
          <Plus className="size-4" />
          Add coverage
        </button>
      </div>
      <div className="space-y-3">
        {periods.map((id, index) => {
          const c = p?.coverages.find((entry) => entry.id === id);
          const title = "Coverage " + (index + 1);
          return (
            <fieldset
              key={id}
              className={cn(
                grid,
                "rounded-xl border border-zinc-800 bg-zinc-950/60 p-3",
              )}
            >
              <legend className="sr-only">{title}</legend>
              <input type="hidden" name="coverage" value={id} />
              <Field
                aria-label={title + " label"}
                title="Coverage label"
                name={id + "label"}
                defaultValue={c?.label}
                maxLength={120}
                required={!!c}
                placeholder="Manufacturer warranty"
              />
              <Field
                title="Provider"
                name={id + "provider"}
                defaultValue={c?.provider}
              />
              <Field
                aria-label={title + " start"}
                title="Start date"
                name={id + "start"}
                type="date"
                defaultValue={c?.start_date}
              />
              <Field
                aria-label={title + " end"}
                title="End date"
                name={id + "end"}
                type="date"
                defaultValue={c?.end_date}
              />
              <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
                <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    name={id + "notify"}
                    defaultChecked={c?.reminder_enabled !== false}
                    className="size-4 accent-accent"
                  />
                  Expiry reminders
                </label>
                {!c && (
                  <button
                    type="button"
                    className={button}
                    onClick={() => setPeriods(periods.filter((v) => v !== id))}
                  >
                    Remove
                  </button>
                )}
              </div>
            </fieldset>
          );
        })}
        <ModuleChannels source="warranty_item" />
      </div>
      {periods.length > 0 && (
        <p className="mt-2 text-xs leading-5 text-zinc-400">
          Reminders need both dates and an owned item. Leave coverage blank to
          add it later.
        </p>
      )}
      <details className="mt-4 border-t border-zinc-800 pt-2">
        <summary className="cursor-pointer py-3 text-sm font-semibold">
          Purchase details & ownership
        </summary>
        <div className={grid}>
          <Field
            title="Serial number"
            name="serial_number"
            defaultValue={p?.serial_number}
          />
          <Field
            title="Location"
            name="location"
            defaultValue={p?.location}
            maxLength={120}
          />
          <Field title="Seller" name="seller" defaultValue={p?.seller} />
          <Field
            title="Order number"
            name="order_number"
            defaultValue={p?.order_number}
          />
          <Field
            title="Purchase price"
            type="number"
            min={0}
            step="any"
            name="purchase_price"
            defaultValue={p?.purchase_price}
          />
          <Field
            title="Currency"
            required
            name="currency"
            pattern="[a-zA-Z]{3}"
            maxLength={3}
            defaultValue={p?.currency ?? "INR"}
          />
          <Field
            title="Ownership"
            name="ownership_status"
            options={{ owned: "Owned", sold: "Sold", retired: "Retired" }}
            defaultValue={p?.ownership_status ?? "owned"}
          />
          <label className={cn(label, "col-span-full")}>
            Notes
            <textarea
              className={cn(input, "py-2")}
              rows={2}
              name="notes"
              maxLength={5000}
              defaultValue={p?.notes}
            />
          </label>
        </div>
      </details>
    </>
  );
}

function draft(state: EditorState, data: FormData): Draft {
  const str = (key: string) => String(data.get(key) ?? "").trim();
  const optional = (key: string) => str(key) || undefined;
  const number = (key: string) => (str(key) ? Number(str(key)) : undefined);
  const currency = str("currency").toUpperCase();
  if (state.kind === "service") {
    const { item, entry } = state;
    const record = {
      ...entry,
      id: entry?.id ?? crypto.randomUUID(),
      date: str("date"),
      description: str("description"),
      provider: optional("provider"),
      cost: number("cost"),
      currency,
      covered_by_warranty: data.has("covered"),
      type: str("type") as Service["type"],
    };
    return {
      ...editable(item.payload),
      service_history: entry
        ? item.payload.service_history.map((s) =>
            s.id === entry.id ? record : s,
          )
        : [...item.payload.service_history, record],
    };
  }
  const p = state.item?.payload;
  const coverages: NonNullable<Draft["coverages"]> =
    p?.coverages.filter((c) => c.archived) ?? [];
  for (const id of data.getAll("coverage").map(String)) {
    const c = p?.coverages.find((v) => v.id === id);
    const label = optional(id + "label"),
      start_date = optional(id + "start"),
      end_date = optional(id + "end"),
      provider = optional(id + "provider");
    if (!label && !start_date && !end_date && !provider && !c) continue;
    if (start_date && end_date && start_date > end_date)
      throw new Error("The end date must be on or after the start date.");
    coverages.push({
      ...c,
      id,
      label: label || "Manufacturer warranty",
      start_date,
      end_date,
      provider,
      reminder_enabled: data.has(id + "notify"),
    });
  }
  return {
    ...(p ? editable(p) : {}),
    name: str("name"),
    category: str("category") as Payload["category"],
    brand: optional("brand"),
    model: optional("model"),
    purchase_date: optional("purchase_date"),
    location: optional("location"),
    serial_number: optional("serial_number"),
    order_number: optional("order_number"),
    seller: optional("seller"),
    purchase_price: number("purchase_price"),
    ownership_status: str("ownership_status") as Payload["ownership_status"],
    currency,
    notes: optional("notes"),
    coverages,
  };
}

export default function Editor({
  state,
  close,
  saved,
  today,
}: {
  state: EditorState;
  close: () => void;
  saved: (item: Item) => void;
  today: string;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const initial = useRef<HTMLInputElement>(null);
  const item = state.item;
  const service = state.kind === "service";
  const entry = service ? state.entry : undefined;
  const Icon = service ? Wrench : ShieldCheck;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    try {
      const payload = draft(state, new FormData(e.currentTarget));
      setSaving(true);
      setError("");
      const response = await fetch(
        item ? "/api/warranty/" + item._id : "/api/warranty",
        {
          method: item ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ revision: item?.payload.revision, payload }),
        },
      );
      const body = await response.json();
      if (!response.ok || !body.data)
        throw new Error(body.error || "Couldn’t save changes. Try again.");
      saved(body.data);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Couldn’t save changes. Try again.",
      );
      setSaving(false);
    }
  }
  return createPortal(
    <Dialog
      isOpen
      aria-labelledby="warranty-editor-title"
      initialFocusRef={initial}
      onClose={() => {
        if (!saving) close();
      }}
      closeOnBackdrop={false}
      className="max-w-xl rounded-2xl bg-(--surface) text-zinc-50"
      backdropClassName="bg-(--ink-panel)/50"
    >
      <form
        onSubmit={submit}
        className="flex max-h-[calc(100dvh-3rem)] flex-col"
      >
        <header className="flex shrink-0 items-center gap-3 bg-(--ink-panel) px-4 py-3 text-(--ink-text) sm:px-6">
          <Icon className="size-6 shrink-0 text-(--ink-chart)" />
          <h2
            id="warranty-editor-title"
            className="flex-1 text-lg font-semibold"
          >
            {service
              ? entry
                ? "Edit service"
                : "Add service"
              : item
                ? "Edit warranty item"
                : "Add warranty item"}
          </h2>
          <button
            type="button"
            disabled={saving}
            aria-label="Close editor"
            onClick={close}
            className="grid size-11 place-items-center rounded-xl hover:bg-(--ink-text)/10"
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4 [scrollbar-width:thin] sm:p-6">
          <fieldset className="min-w-0" disabled={saving}>
            {service ? (
              <div className={grid}>
                <Field
                  title="Service description"
                  ref={initial}
                  wide
                  name="description"
                  maxLength={1000}
                  required
                  defaultValue={entry?.description}
                />
                <Field
                  title="Service date"
                  name="date"
                  type="date"
                  required
                  defaultValue={entry?.date ?? today}
                />
                <Field
                  title="Type"
                  name="type"
                  options={serviceTypes}
                  defaultValue={entry?.type ?? "repair"}
                />
                <Field
                  title="Provider"
                  name="provider"
                  wide
                  defaultValue={entry?.provider}
                />
                <Field
                  title="Cost"
                  name="cost"
                  type="number"
                  step="any"
                  min={0}
                  defaultValue={entry?.cost}
                />
                <Field
                  title="Currency"
                  name="currency"
                  required
                  pattern="[a-zA-Z]{3}"
                  maxLength={3}
                  defaultValue={
                    entry?.currency ?? item?.payload.currency ?? "INR"
                  }
                />
                <label className="col-span-full flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="covered"
                    defaultChecked={entry?.covered_by_warranty}
                    className="size-4 accent-accent"
                  />
                  Covered by warranty
                </label>
              </div>
            ) : (
              <ItemFields p={item?.payload} initial={initial} />
            )}
          </fieldset>
        </div>
        <footer className="shrink-0 border-t border-zinc-800 p-3 sm:px-6">
          {error && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              className={button}
              type="button"
              disabled={saving}
              onClick={close}
            >
              Cancel
            </button>
            <button className={primary} disabled={saving}>
              <Check className="size-4" />
              {saving
                ? "Saving…"
                : service && !entry
                  ? "Save service"
                  : item
                    ? "Save changes"
                    : "Save item"}
            </button>
          </div>
        </footer>
      </form>
    </Dialog>,
    document.body,
  );
}
