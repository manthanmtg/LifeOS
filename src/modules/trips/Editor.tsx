"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { Check, Images, Link2, Trash2, X } from "lucide-react";
import Image from "next/image";
import { coverImageUrl, MAX_COVER_URL_LENGTH } from "./cover-image";
import Dialog from "@/components/ui/Dialog";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import { shift } from "@/lib/dashboard/period";
import {
  bookingTypes,
  covers,
  coversKeys,
  expenseTypes,
  groups,
  starter,
  type Entry,
  type Template,
  type Trip,
} from "./model";
import { Action, Cover, IconButton, input } from "./ui";

export type EditorState =
  | { kind: "Trip"; template?: Template }
  | { kind: "Notes" }
  | { kind: "Delete"; entry?: Entry }
  | { kind: Entry["kind"]; entry?: Entry; date?: string };

function Field({
  label,
  children,
  wide,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex min-w-0 flex-col gap-1.5 text-sm font-medium text-zinc-200",
        wide && "col-span-full",
      )}
    >
      {label}
      {children}
    </label>
  );
}
function CoverPicker({ initial }: { initial: string }) {
  const [cover, setCover] = useState(
    Object.hasOwn(covers, initial) ? initial : "alpine",
  );
  const [custom, setCustom] = useState(!Object.hasOwn(covers, initial));
  const [url, setUrl] = useState(custom ? initial : "");
  const [failed, setFailed] = useState<string>();
  const [loaded, setLoaded] = useState<string>();
  const src = coverImageUrl(url);
  const invalid = !!url && !src;
  const unavailable = !!src && failed === src;
  return (
    <fieldset className="col-span-full min-w-0">
      <legend className="sr-only">Cover photo</legend>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span aria-hidden="true" className="text-sm font-medium">
          Cover photo
        </span>
        <button
          type="button"
          className="flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-medium text-accent hover:underline"
          onClick={() => setCustom(!custom)}
        >
          {custom ? (
            <>
              <Images size={16} />
              Built-in covers
            </>
          ) : (
            <>
              <Link2 size={16} />
              Image URL
            </>
          )}
        </button>
      </div>
      {custom ? (
        <div className="space-y-2">
          <input
            type="url"
            required
            autoComplete="off"
            spellCheck={false}
            maxLength={MAX_COVER_URL_LENGTH}
            className={input}
            name="cover"
            value={url}
            aria-label="Cover image URL"
            aria-describedby="cover-help"
            aria-invalid={invalid}
            placeholder="https://example.com/photo.jpg"
            autoFocus
            onFocus={(event) =>
              event.currentTarget.scrollIntoView?.({ block: "center" })
            }
            onChange={(e) => {
              const next = e.currentTarget.value;
              e.currentTarget.setCustomValidity(
                next && !coverImageUrl(next)
                  ? "Enter an HTTP or HTTPS image URL without login details."
                  : "",
              );
              setFailed(undefined);
              setLoaded(undefined);
              setUrl(next);
            }}
          />
          <p
            id="cover-help"
            role="status"
            className={cn(
              "text-xs leading-relaxed",
              invalid || unavailable ? "text-danger" : "text-zinc-400",
            )}
          >
            {invalid
              ? "Enter an HTTP or HTTPS image URL without login details."
              : unavailable
                ? "Couldn’t load this photo. Try another link or the lake cover will be used."
                : "Paste a direct image link from any site or an Unsplash photo page."}
          </p>
          {src && !unavailable && (
            <div className="relative h-32 overflow-hidden rounded-xl bg-zinc-900">
              {loaded !== src && (
                <div
                  role="status"
                  aria-label="Loading cover preview"
                  className="absolute inset-0"
                >
                  <SkeletonBlock className="h-full w-full rounded-none" />
                </div>
              )}
              <Image
                key={src}
                src={src}
                alt="Trip cover preview"
                fill
                unoptimized
                loading="eager"
                referrerPolicy="no-referrer"
                className="object-cover"
                onLoad={() => setLoaded(src)}
                onError={() => setFailed(src)}
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {coversKeys().map((key) => (
              <button
                type="button"
                aria-label={covers[key]}
                key={key}
                aria-pressed={cover === key}
                onClick={() => setCover(key)}
                className={cn(
                  "relative h-14 cursor-pointer overflow-hidden rounded-lg",
                  cover === key &&
                    "ring-2 ring-accent ring-offset-2 ring-offset-zinc-950",
                )}
              >
                <Cover small cover={key} />
                {cover === key && (
                  <Check
                    size={21}
                    className="absolute right-1 bottom-1 rounded-full bg-zinc-950 p-1"
                  />
                )}
              </button>
            ))}
          </div>
          <input type="hidden" name="cover" value={cover} />
        </>
      )}
    </fieldset>
  );
}
function TripFields({ trip, template }: { trip?: Trip; template?: Template }) {
  const [start, setStart] = useState(trip?.start ?? "");
  const [end, setEnd] = useState(trip?.end ?? "");
  return (
    <>
      {template && (
        <p className="col-span-full rounded-xl bg-accent/10 p-3 text-sm text-zinc-200">
          {template.title} includes{" "}
          {template.plans.map((p) => p.toLowerCase()).join(", ")} and a packing
          list.
        </p>
      )}
      <Field label="Destination" wide>
        <input
          className={input}
          required
          name="destination"
          maxLength={120}
          defaultValue={trip?.destination}
          placeholder="Kyoto, Japan"
        />
      </Field>
      <Field label="Trip name (optional)" wide>
        <input
          className={input}
          name="title"
          maxLength={120}
          defaultValue={trip?.title}
          placeholder="Defaults to the destination"
        />
      </Field>
      <Field label="Departure">
        <input
          className={input}
          required
          type="date"
          name="start"
          value={start}
          onChange={(e) => {
            const day = e.target.value;
            setStart(day);
            if (day && day.length === 10 && (!end || day > end))
              setEnd(template ? shift(day, template.plans.length - 1) : day);
          }}
        />
      </Field>
      <Field label="Return">
        <input
          className={input}
          type="date"
          required
          name="end"
          value={end}
          min={start}
          onChange={(e) => setEnd(e.target.value)}
        />
      </Field>
      <CoverPicker initial={trip?.cover ?? template?.cover ?? "alpine"} />
      <Field label="Budget (optional)">
        <input
          className={input}
          type="number"
          step=".01"
          min="0"
          max="999999999"
          inputMode="decimal"
          name="budget"
          defaultValue={trip?.budget || ""}
          placeholder="0"
        />
      </Field>
      <Field label="Currency">
        <input
          className={cn(input, "uppercase")}
          required
          pattern="[a-zA-Z]{3}"
          title="Three-letter currency code"
          name="currency"
          maxLength={3}
          defaultValue={trip?.currency ?? "INR"}
          readOnly={trip?.entries.some((e) => "cost" in e && e.cost > 0)}
          list="trip-currencies"
        />
        <datalist id="trip-currencies">
          {[
            "INR",
            "USD",
            "EUR",
            "GBP",
            "JPY",
            "THB",
            "AED",
            "CAD",
            "AUD",
            "SGD",
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </datalist>
      </Field>
      {trip?.entries.some((e) => "cost" in e && e.cost > 0) && (
        <p className="col-span-full text-xs text-zinc-400">
          Currency is fixed while the trip has costs.
        </p>
      )}
      <Field label="Travel companions (optional)" wide>
        <input
          className={input}
          name="companions"
          maxLength={300}
          defaultValue={trip?.companions}
          placeholder="Names of friends or family"
        />
      </Field>
    </>
  );
}

type EntryEditor = Extract<EditorState, { kind: Entry["kind"] }>;
function EntryFields({ trip, editor }: { trip: Trip; editor: EntryEditor }) {
  const { kind, entry: e } = editor;
  const booking = e?.kind === "Booking" ? e : undefined;
  const item = e?.kind === "Item" ? e : undefined;
  const scheduled =
    e && (e.kind === "Activity" || e.kind === "Booking") ? e : undefined;
  const categories =
    kind === "Item" ? groups : kind === "Expense" ? expenseTypes : bookingTypes;
  const date = e && "date" in e ? e.date : (editor.date ?? trip.start);
  return (
    <>
      <Field label={kind + " name"} wide>
        <input
          className={input}
          required
          name="title"
          defaultValue={e?.title}
          maxLength={120}
          placeholder={
            {
              Item: "Travel adapter",
              Activity: "Sunrise walk",
              Booking: "Flight to Delhi",
              Expense: "Lunch",
            }[kind]
          }
        />
      </Field>
      {kind !== "Activity" && (
        <Field label="Category">
          <select
            className={input}
            name="category"
            defaultValue={e && "category" in e ? e.category : undefined}
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      )}
      {kind === "Item" ? (
        <Field label="Quantity">
          <input
            className={input}
            type="number"
            name="quantity"
            inputMode="numeric"
            defaultValue={item?.quantity ?? 1}
            required
            min={1}
            max={999}
          />
        </Field>
      ) : (
        <>
          {kind === "Booking" && (
            <Field label="Status">
              <select
                className={input}
                name="status"
                defaultValue={booking?.status}
              >
                {["Confirmed", "Pending", "Cancelled"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Date">
            <input
              className={input}
              type="date"
              required
              name="date"
              min={trip.start}
              max={trip.end}
              defaultValue={date}
            />
          </Field>
          {kind !== "Expense" && (
            <Field label="Local time">
              <input
                className={input}
                type="time"
                name="time"
                defaultValue={scheduled?.time}
              />
            </Field>
          )}
          {kind === "Booking" && (
            <Field label="End date (optional)">
              <input
                className={input}
                type="date"
                name="end"
                min={trip.start}
                max={trip.end}
                defaultValue={booking?.end}
              />
            </Field>
          )}
          <Field label={`Cost (${trip.currency})`} wide={kind !== "Booking"}>
            <input
              className={input}
              name="cost"
              type="number"
              inputMode="decimal"
              required={kind === "Expense"}
              min={kind === "Expense" ? 0.01 : 0}
              step="0.01"
              max="999999999"
              placeholder="0"
              defaultValue={e && "cost" in e ? e.cost || "" : ""}
            />
          </Field>
          {kind === "Booking" && (
            <>
              <Field label="Confirmation reference" wide>
                <input
                  className={input}
                  name="reference"
                  maxLength={100}
                  defaultValue={booking?.reference}
                />
              </Field>
              <Field label="Booking link" wide>
                <input
                  type="url"
                  className={input}
                  name="link"
                  placeholder="https://"
                  pattern="https?://.+"
                  maxLength={2000}
                  defaultValue={booking?.link}
                />
              </Field>
            </>
          )}
          {kind !== "Expense" && (
            <>
              <Field label="Place or address" wide>
                <input
                  className={input}
                  name="place"
                  maxLength={200}
                  defaultValue={scheduled?.place}
                />
              </Field>
              <Field label="Notes" wide>
                <textarea
                  className={input}
                  name="notes"
                  rows={3}
                  maxLength={2000}
                  defaultValue={scheduled?.notes}
                />
              </Field>
            </>
          )}
        </>
      )}
    </>
  );
}
export function Editor({
  editor,
  trip,
  onChange,
  close,
  submit,
  busy,
  error,
}: {
  editor: EditorState;
  trip?: Trip;
  onChange: (e: EditorState) => void;
  close: () => void;
  submit: (value: unknown) => void;
  busy: boolean;
  error: string;
}) {
  const { kind } = editor;
  const entry = "entry" in editor ? editor.entry : undefined;
  const deleting = kind === "Delete";
  const title = deleting
    ? `Delete ${entry?.kind.toLowerCase() ?? "trip"}?`
    : kind === "Notes"
      ? "Trip notes"
      : (entry || (kind === "Trip" && trip)
          ? "Edit "
          : kind === "Trip"
            ? "New "
            : "Add ") + kind.toLowerCase();
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(
      new FormData(event.currentTarget),
    ) as Record<string, string>;
    if (deleting) {
      submit(
        entry && trip
          ? { ...trip, entries: trip.entries.filter((e) => e.id !== entry.id) }
          : null,
      );
      return;
    }
    if (editor.kind === "Trip") {
      submit({
        ...trip,
        ...data,
        title: data.title.trim() || data.destination,
        budget: Number(data.budget),
        currency: data.currency.toUpperCase(),
        notes: trip?.notes ?? "",
        entries:
          trip?.entries ??
          (editor.template
            ? starter(editor.template, data.start, data.end)
            : []),
      });
      return;
    }
    if (!trip) return;
    if (kind === "Notes") {
      submit({ ...trip, notes: data.notes });
      return;
    }
    const next = {
      ...entry,
      ...data,
      kind,
      id: entry?.id ?? crypto.randomUUID(),
      ...(kind === "Item"
        ? {
            quantity: Number(data.quantity),
            packed: entry?.kind === "Item" && entry.packed,
          }
        : { cost: Number(data.cost) }),
    };
    submit({
      ...trip,
      entries: entry
        ? trip.entries.map((e) => (e.id === entry.id ? next : e))
        : [...trip.entries, next],
    });
  }
  return (
    <Dialog
      isOpen
      onClose={close}
      aria-label={title}
      closeOnBackdrop={false}
      className="max-w-xl"
    >
      <form onSubmit={save} className="flex max-h-[88dvh] flex-col">
        <header className="flex items-center justify-between border-b border-zinc-800 py-3 pl-5 pr-3">
          <h2 className="text-xl font-semibold">{title}</h2>
          <IconButton label="Close" onClick={close} disabled={busy}>
            <X size={20} />
          </IconButton>
        </header>
        <div className="grid min-h-0 grid-cols-1 min-[430px]:grid-cols-2 gap-4 overflow-y-auto overscroll-contain p-5">
          {deleting ? (
            <p className="col-span-full text-sm leading-relaxed [overflow-wrap:anywhere]">
              This will permanently delete{" "}
              <strong>{entry?.title ?? trip?.title}</strong>
              {entry
                ? ""
                : " and all its bookings, plans, costs and packing items"}
              .
            </p>
          ) : editor.kind === "Trip" ? (
            <TripFields trip={trip} template={editor.template} />
          ) : editor.kind === "Notes" ? (
            <Field wide label="Notes and memories">
              <textarea
                className={input}
                rows={10}
                name="notes"
                maxLength={8000}
                defaultValue={trip?.notes}
                placeholder="Local tips, emergency contacts, favourite moments…"
              />
            </Field>
          ) : (
            trip && <EntryFields trip={trip} editor={editor} />
          )}
        </div>
        {error && (
          <p
            role="alert"
            className="px-5 py-2 text-sm text-danger [overflow-wrap:anywhere]"
          >
            {error}
          </p>
        )}
        <footer className="flex items-center justify-end gap-2 border-t border-zinc-800 p-4">
          {!deleting && !!trip && (entry || kind === "Trip") && (
            <IconButton
              className="mr-auto text-danger"
              label={"Delete " + kind.toLowerCase()}
              onClick={() => onChange({ kind: "Delete", entry })}
              disabled={busy}
            >
              <Trash2 size={18} />
            </IconButton>
          )}
          <Action secondary onClick={close} disabled={busy}>
            Cancel
          </Action>
          <Action
            type="submit"
            className={deleting ? "bg-danger hover:bg-danger/80" : ""}
            disabled={busy}
          >
            {busy
              ? "Saving…"
              : deleting
                ? "Delete"
                : kind === "Trip" && !trip
                  ? "Create trip"
                  : "Save"}
          </Action>
        </footer>
      </form>
    </Dialog>
  );
}
