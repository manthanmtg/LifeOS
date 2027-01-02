"use client";

import { useId, useRef, useState } from "react";
import {
  Bookmark,
  CheckCheck,
  Heart,
  Navigation,
  Pencil,
  Star,
  Trash2,
  X,
} from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { cn } from "@/lib/utils";
import {
  categories,
  categoryKeys,
  mapLink,
  today,
  PlaceSchema,
  type Category,
  type Entry,
  type Place,
  type View,
} from "./model";
import {
  Cover,
  field,
  formatDay,
  iconButton,
  primary,
  secondary,
} from "./collection";

export type Panel =
  | { entry: Entry; mode: "detail" | "log" }
  | { mode: "add"; category: Category };
type Props = {
  panel: Panel;
  view: View;
  cities: string[];
  busy: boolean;
  error: string;
  close: () => void;
  save: (payload: Place | null) => void;
};

function Rating({
  value,
  change,
}: {
  value: number;
  change: (n: number) => void;
}) {
  const labelId = useId();
  return (
    <div className="flex flex-wrap items-center justify-between gap-1">
      <span id={labelId} className="text-sm font-medium">
        Rating
      </span>
      <div role="group" aria-labelledby={labelId} className="flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            type="button"
            key={n}
            aria-label={n + " star" + (n === 1 ? "" : "s")}
            aria-pressed={n === value}
            className={cn(iconButton, n <= value && "text-warning")}
            onClick={() => change(value === n ? 0 : n)}
          >
            <Star
              aria-hidden="true"
              size={23}
              fill={n <= value ? "currentColor" : "none"}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function Details({ place: p }: { place: Place }) {
  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      <Cover category={p.category} className="h-36 rounded-2xl" />
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">
          {categories[p.category]}
        </p>
        <h3 className="mt-1 text-2xl font-semibold tracking-tight">{p.name}</h3>
        {(p.city || p.address) && (
          <p className="mt-1 text-sm text-zinc-300">
            {[p.address, p.city].filter(Boolean).join(", ")}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <a
          className={secondary}
          href={mapLink(p)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Navigation size={16} />
          Open map
        </a>
        {p.rating > 0 && (
          <span className="flex items-center gap-1">
            <Star size={16} fill="currentColor" className="text-warning" />
            {p.rating}/5
          </span>
        )}
        {p.favourite && (
          <span className="flex items-center gap-1">
            <Heart className="text-danger" fill="currentColor" size={16} />
            Favourite
          </span>
        )}
        {p.priority && (
          <span className="flex items-center gap-1">
            <Bookmark className="text-accent" fill="currentColor" size={16} />
            Pinned
          </span>
        )}
      </div>
      {p.notes && (
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{p.notes}</p>
      )}
      {p.tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {p.tags.map((t) => (
            <span key={t} className="rounded-lg bg-zinc-800 px-2 py-1 text-sm">
              {t}
            </span>
          ))}
        </div>
      )}
      {p.visits.length > 0 && (
        <div>
          <h4 className="mb-2 font-semibold">Visit history</h4>
          <ol className="space-y-3 border-l border-zinc-700 pl-4">
            {[...p.visits]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((v, i) => (
                <li key={i} className="text-sm">
                  <p className="text-zinc-300">{formatDay(v.date)}</p>
                  {v.note && (
                    <p className="mt-1 whitespace-pre-wrap">{v.note}</p>
                  )}
                </li>
              ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export default function PlaceDialog({
  panel,
  view,
  cities,
  busy,
  error,
  close,
  save,
}: Props) {
  const titleId = useId();
  const mapUrlId = useId();
  const mapHintId = useId();
  const original = panel.mode === "add" ? null : panel.entry.payload;
  const [mode, setMode] = useState<Panel["mode"] | "edit">(panel.mode);
  const [draft, setDraft] = useState<Place>(() =>
    panel.mode === "add"
      ? {
          name: "",
          category: panel.category,
          city: "",
          tags: [],
          notes: "",
          rating: 0,
          priority: false,
          address: "",
          mapUrl: "",
          visits: view === "explore" ? [] : [{ date: "", note: "" }],
          favourite: view === "favourites",
        }
      : panel.entry.payload,
  );
  const [tags, setTags] = useState(draft.tags.join(", "));
  const [visit, setVisit] = useState({ date: today(), note: "" });
  const [validation, setValidation] = useState("");
  const [confirm, setConfirm] = useState<"delete" | "discard" | null>(null);
  const [dirty, setDirty] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const visited = mode === "log" || !!draft.visits.length;
  const change = (patch: Partial<Place>) => {
    setDirty(true);
    setDraft({ ...draft, ...patch });
  };
  const cancel = () => {
    if (!busy) {
      if (dirty) setConfirm("discard");
      else close();
    }
  };
  const title =
    mode === "detail"
      ? "Place details"
      : mode === "log"
        ? "Log visit"
        : mode === "edit"
          ? "Edit place"
          : "Add place";
  const submit = () => {
    const parsed = PlaceSchema.safeParse({
      ...draft,
      mapUrl: draft.mapUrl.trim(),
      tags: [
        ...new Set(
          tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        ),
      ],
      ...(mode === "log"
        ? { visits: [visit, ...draft.visits], priority: false }
        : {}),
    });
    if (!parsed.success) {
      setValidation(parsed.error.issues[0].message);
      return;
    }
    setValidation("");
    save(parsed.data);
  };
  const toggle = (
    <button
      type="button"
      onClick={() =>
        visited
          ? change({ favourite: !draft.favourite })
          : change({ priority: !draft.priority })
      }
      aria-pressed={visited ? draft.favourite : draft.priority}
      className={cn(
        secondary,
        "w-full",
        visited
          ? draft.favourite && "border-danger/50 text-danger"
          : draft.priority && "border-accent/50 text-accent",
      )}
    >
      {visited ? (
        <Heart size={17} fill={draft.favourite ? "currentColor" : "none"} />
      ) : (
        <Bookmark size={17} fill={draft.priority ? "currentColor" : "none"} />
      )}
      {visited ? "Favourite" : "Pin to top of category"}
    </button>
  );

  function visitFields(v: typeof visit, update: (next: typeof visit) => void) {
    return (
      <div className="space-y-3">
        <label className="block space-y-1">
          <span>Visit date</span>
          <input
            className={field}
            type="date"
            max={today()}
            value={v.date}
            onChange={(e) => update({ ...v, date: e.target.value })}
          />
        </label>
        <label className="block space-y-1">
          <span>Visit note</span>
          <textarea
            className={field}
            rows={2}
            maxLength={500}
            placeholder="Who came along? What stood out?"
            value={v.note}
            onChange={(e) => update({ ...v, note: e.target.value })}
          />
        </label>
      </div>
    );
  }

  return (
    <Dialog
      isOpen
      onClose={cancel}
      initialFocusRef={nameRef}
      aria-labelledby={titleId}
      className="max-w-xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (mode !== "detail" && !busy) submit();
        }}
        onChange={() => {
          setDirty(true);
          setValidation("");
        }}
        className="flex max-h-[min(90dvh,56rem)] flex-col"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-zinc-800 px-5 py-2">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button
            type="button"
            className={iconButton}
            aria-label="Close"
            onClick={cancel}
          >
            <X size={20} />
          </button>
        </header>
        <div key={mode} className="min-h-0 overflow-y-auto overscroll-contain">
          <fieldset
            disabled={busy}
            className="min-w-0 space-y-4 p-5 text-sm font-medium sm:p-6"
          >
            {mode === "detail" && <Details place={draft} />}
            {mode === "log" && (
              <>
                <h3 className="text-xl font-semibold [overflow-wrap:anywhere]">
                  {draft.name}
                </h3>
                {visitFields(visit, setVisit)}
                <Rating
                  value={draft.rating}
                  change={(rating) => change({ rating })}
                />
                {toggle}
              </>
            )}
            {(mode === "edit" || mode === "add") && (
              <>
                <label className="block space-y-1">
                  <span>Place name *</span>
                  <input
                    ref={nameRef}
                    className={field}
                    required
                    maxLength={140}
                    placeholder="e.g. The Garden Café"
                    value={draft.name}
                    onChange={(e) => change({ name: e.target.value })}
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span>Category</span>
                    <select
                      className={field}
                      value={draft.category}
                      onChange={(e) =>
                        change({ category: e.target.value as Category })
                      }
                    >
                      {categoryKeys.map((k) => (
                        <option value={k} key={k}>
                          {categories[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span>City or area</span>
                    <input
                      className={field}
                      list="places-cities"
                      maxLength={100}
                      value={draft.city}
                      placeholder="e.g. Bengaluru"
                      onChange={(e) => change({ city: e.target.value })}
                    />
                  </label>
                  <datalist id="places-cities">
                    {cities.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                {!original?.visits.length && (
                  <div
                    role="group"
                    aria-label="Place status"
                    className="grid grid-cols-2 gap-2"
                  >
                    {["To explore", "Visited"].map((label, i) => (
                      <button
                        type="button"
                        className={cn(
                          secondary,
                          visited === !!i &&
                            "border-accent bg-accent/10 text-accent",
                        )}
                        key={label}
                        aria-pressed={visited === !!i}
                        onClick={() => {
                          if (visited !== !!i)
                            change(
                              i
                                ? {
                                    visits: [{ date: "", note: "" }],
                                    priority: false,
                                  }
                                : { visits: [], rating: 0, favourite: false },
                            );
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {visited && (
                  <Rating
                    value={draft.rating}
                    change={(rating) => change({ rating })}
                  />
                )}
                {toggle}
                <label className="block space-y-1">
                  <span>Notes</span>
                  <textarea
                    className={field}
                    rows={2}
                    maxLength={3000}
                    value={draft.notes}
                    onChange={(e) => change({ notes: e.target.value })}
                    placeholder={
                      draft.category === "restaurants" ||
                      draft.category === "cafes"
                        ? "Must-order dishes, price, best time to go…"
                        : "Tips, opening hours, who recommended it…"
                    }
                  />
                </label>
                <label className="block space-y-1">
                  <span>
                    Tags{" "}
                    <span className="font-normal text-zinc-300">
                      · comma separated
                    </span>
                  </span>
                  <input
                    className={field}
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="Weekend, date night, Goa trip"
                  />
                </label>
                <label className="block space-y-1">
                  <span>Address</span>
                  <input
                    className={field}
                    maxLength={350}
                    value={draft.address}
                    onChange={(e) => change({ address: e.target.value })}
                    placeholder="Street or landmark"
                  />
                </label>
                <div className="space-y-1">
                  <label htmlFor={mapUrlId} className="block space-y-1">
                    <span>Map link</span>
                    <input
                      id={mapUrlId}
                      type="url"
                      className={field}
                      maxLength={2048}
                      aria-describedby={mapHintId}
                      value={draft.mapUrl}
                      onChange={(e) => change({ mapUrl: e.target.value })}
                      placeholder="https://maps.app.goo.gl/…"
                    />
                  </label>
                  <p
                    id={mapHintId}
                    className="text-xs font-normal text-zinc-300"
                  >
                    Leave blank to search Google Maps by name and location.
                  </p>
                </div>
                {visited && (
                  <div className="space-y-2">
                    <h3 className="font-semibold">Visits · dates optional</h3>
                    {draft.visits.map((v, i) => (
                      <details
                        key={i}
                        className="rounded-xl border border-zinc-800 px-3"
                        open={!original?.visits.length}
                      >
                        <summary className="cursor-pointer py-3">
                          {formatDay(v.date)}
                        </summary>
                        {visitFields(v, (next) =>
                          change({
                            visits: draft.visits.map((item, j) =>
                              j === i ? next : item,
                            ),
                          }),
                        )}
                        <button
                          type="button"
                          className="min-h-11 text-danger"
                          onClick={() =>
                            change(
                              draft.visits.length === 1
                                ? { visits: [], rating: 0, favourite: false }
                                : {
                                    visits: draft.visits.filter(
                                      (_, j) => j !== i,
                                    ),
                                  },
                            )
                          }
                        >
                          {draft.visits.length === 1
                            ? "Remove visit and move to To explore"
                            : "Remove visit"}
                        </button>
                      </details>
                    ))}
                  </div>
                )}
              </>
            )}
          </fieldset>
        </div>
        {(validation || error) && (
          <p className="px-5 py-2 text-sm text-danger" role="alert">
            {validation || error}
          </p>
        )}
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-zinc-800 p-3 sm:p-4">
          {mode === "detail" ? (
            <>
              <button
                type="button"
                className={cn(iconButton, "mr-auto text-danger")}
                disabled={busy}
                aria-label="Delete place"
                onClick={() => setConfirm("delete")}
              >
                <Trash2 size={18} />
              </button>
              <button
                type="button"
                disabled={busy}
                className={secondary}
                onClick={() => setMode("edit")}
              >
                <Pencil size={15} />
                Edit
              </button>
              <button
                type="button"
                disabled={busy}
                className={primary}
                onClick={() => setMode("log")}
              >
                <CheckCheck size={17} />
                Log visit
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={secondary}
                onClick={cancel}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                key="save"
                type="submit"
                className={primary}
                disabled={busy}
              >
                {busy
                  ? "Saving…"
                  : mode === "log"
                    ? "Save visit"
                    : mode === "add"
                      ? "Save place"
                      : "Save changes"}
              </button>
            </>
          )}
        </footer>
      </form>
      <ConfirmDialog
        isOpen={!!confirm}
        title={confirm === "delete" ? "Delete place?" : "Discard changes?"}
        description={
          confirm === "delete"
            ? "This removes the place and its entire visit history."
            : "Your unsaved changes will be lost."
        }
        confirmLabel={confirm === "delete" ? "Delete" : "Discard"}
        onConfirm={() => (confirm === "delete" ? save(null) : close())}
        onClose={() => setConfirm(null)}
      />
    </Dialog>
  );
}
