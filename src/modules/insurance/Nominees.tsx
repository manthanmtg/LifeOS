"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronRight, UsersRound } from "lucide-react";
import type { Item } from "@/lib/insurance/model";
import { field, primary, secondary } from "./shared";

export type RenameNominee = (
  item: Item,
  index: number,
  name: string,
) => Promise<void>;

const cleanName = (name: string) => name.trim().replace(/\s+/gu, " ");
const nameKey = (name: string) => cleanName(name).normalize().toLowerCase();

export function Nominees({
  items,
  details,
  rename,
}: {
  items: Item[];
  details: (item: Item) => void;
  rename?: RenameNominee;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [matching, setMatching] = useState(false);
  useEffect(() => {
    if (matching) dialog.current?.showModal();
  }, [matching]);
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const entries = items.flatMap((item) =>
    item.payload.nominees.map((n, index) => ({
      ...n,
      item,
      index,
      key: item._id + "-" + index,
    })),
  );
  const groups = new Map<string, typeof entries>();
  for (const entry of entries) {
    const key = nameKey(entry.name);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  if (!entries.length)
    return (
      <p className="text-zinc-300">
        Open a policy and choose Edit to add nominees and their shares.
      </p>
    );

  const picked = entries.filter((e) => selected.includes(e.key));
  const target = cleanName(name);
  const changes = picked.filter((e) => e.name !== target);
  const duplicate = picked.some(({ item, index }) =>
    item.payload.nominees.some(
      (n, i) => i !== index && nameKey(n.name) === nameKey(target),
    ),
  );
  const canSave =
    !!target && picked.length > 1 && changes.length > 0 && !duplicate && !busy;
  async function match(event: FormEvent) {
    event.preventDefault();
    if (!canSave || !rename) return;
    setBusy(true);
    setError("");
    let saved = 0;
    try {
      for (const entry of changes) {
        await rename(entry.item, entry.index, target);
        saved++;
      }
      setNotice(`${target} · ${picked.length} policies matched`);
      dialog.current?.close();
    } catch (cause) {
      setError(
        (saved ? `${saved} of ${changes.length} changes saved. ` : "") +
          (cause instanceof Error
            ? cause.message
            : "Could not save the name. Reload to check the policies."),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {rename && new Set(entries.map((e) => e.item._id)).size > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-zinc-300">
            {notice || "Same person listed under different names?"}
          </p>
          <button
            className={secondary}
            onClick={() => {
              setName("");
              setSelected([]);
              setError("");
              setNotice("");
              setMatching(true);
            }}
          >
            <UsersRound size={16} />
            Match names
          </button>
        </div>
      )}
      <div className="grid items-start gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3 @7xl:grid-cols-4">
        {Array.from(groups, ([key, rows]) => {
          const label = cleanName(rows[0].name);
          const count = new Set(rows.map((r) => r.item._id)).size;
          return (
            <article
              key={key}
              aria-label={label}
              className="surface min-w-0 overflow-hidden divide-y divide-zinc-800"
            >
              {rows.length > 1 && (
                <header className="flex items-center justify-between gap-3 px-5 py-4">
                  <h3 className="font-semibold">{label}</h3>
                  <span className="shrink-0 rounded-full bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent">
                    {count} {count === 1 ? "policy" : "policies"}
                  </span>
                </header>
              )}
              {rows.map(({ key, item, relation, share }) => (
                <button
                  key={key}
                  className="flex w-full items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-zinc-800/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                  onClick={() => details(item)}
                >
                  <span className="min-w-0 flex-1">
                    {rows.length === 1 && (
                      <span className="mb-1 block font-semibold">{label}</span>
                    )}
                    <span className="block text-zinc-200">
                      {item.payload.name}
                    </span>
                    {relation && (
                      <span className="mt-1 block text-xs text-zinc-400">
                        {relation}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 font-semibold text-accent">
                    {share}%
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-zinc-400" />
                </button>
              ))}
            </article>
          );
        })}
      </div>
      {matching && (
        <dialog
          onClose={() => setMatching(false)}
          ref={dialog}
          aria-labelledby="match-names-title"
          onCancel={(e) => {
            if (busy) e.preventDefault();
          }}
          className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto overscroll-contain rounded-3xl border border-zinc-800 bg-(--surface) text-zinc-50 shadow-2xl backdrop:bg-(--glass-bg) backdrop:backdrop-blur-sm"
        >
          <form onSubmit={match} className="space-y-4 p-5 sm:p-6">
            <div>
              <h2 id="match-names-title" className="text-xl font-semibold">
                Match nominee names
              </h2>
              <p className="mt-2 text-sm text-zinc-300">
                Select the same person on two or more policies. Only the name
                changes in LifeOS. Each policy keeps its relationship and share.
              </p>
            </div>
            <fieldset
              disabled={busy}
              className="max-h-[35dvh] min-w-0 divide-y divide-zinc-800 overflow-y-auto rounded-xl border border-zinc-800"
            >
              <legend className="sr-only">Nominees by policy</legend>
              {entries.map((entry) => {
                const checked = selected.includes(entry.key);
                const disabled =
                  !checked && picked.some((e) => e.item._id === entry.item._id);
                return (
                  <label
                    key={entry.key}
                    className="flex cursor-pointer items-center gap-3 px-3 py-3 has-checked:bg-accent/10 has-disabled:opacity-60"
                  >
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-accent"
                      disabled={disabled}
                      checked={checked}
                      onChange={() => {
                        setSelected(
                          checked
                            ? selected.filter((k) => k !== entry.key)
                            : [...selected, entry.key],
                        );
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{entry.name}</span>
                      <span className="mt-1 block text-xs text-zinc-400">
                        {entry.relation && entry.relation + " · "}
                        {entry.item.payload.name}
                      </span>
                    </span>
                    <span className="text-accent">{entry.share}%</span>
                  </label>
                );
              })}
            </fieldset>
            <label className="block space-y-1.5 font-medium">
              <span>Name on selected policies</span>
              <input
                className={field}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={busy}
                required
                maxLength={150}
                placeholder="Full name"
              />
            </label>
            {(duplicate || error) && (
              <p role="alert" className="text-danger">
                {duplicate
                  ? "This name already belongs to another nominee on a selected policy."
                  : error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={secondary}
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                Cancel
              </button>
              <button className={primary} disabled={!canSave}>
                {busy ? "Saving…" : `Match names (${picked.length})`}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
