"use client";

import { useCallback, useEffect, useState } from "react";
import Dialog from "@/components/ui/Dialog";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import {
  Copy,
  Link2,
  Pause,
  Play,
  Trash2,
  ExternalLink,
  X,
  Share2,
} from "lucide-react";
import type { ExpenseSpaceSummary } from "../types";

type Share = {
  spaceId: string;
  name: string;
  paused: boolean;
  token: string | null;
};
type Props = { spaces: ExpenseSpaceSummary[]; spaceId?: string };

export function ShareDialog({
  onClose,
  ...props
}: Props & { onClose: () => void }) {
  return (
    <Dialog
      isOpen
      onClose={onClose}
      aria-label="Public shares"
      className="max-h-[90dvh] max-w-2xl overflow-y-auto"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close public shares"
        className="absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-800"
      >
        <X size={20} />
      </button>
      <ExpenseSpaceShareManager {...props} />
    </Dialog>
  );
}

export default function ExpenseSpaceShareManager({ spaces, spaceId }: Props) {
  const [shares, setShares] = useState<Share[]>([]);
  const [selection, setSelection] = useState(spaceId ?? "");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [message, setMessage] = useState("");
  const reload = useCallback(async () => {
    const response = await fetch("/api/expense-spaces/shares", {
      cache: "no-store",
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Unable to load shares");
    if (
      !Array.isArray(body.data) ||
      !body.data.every(
        (item: Share) =>
          typeof item.spaceId === "string" &&
          typeof item.name === "string" &&
          typeof item.paused === "boolean" &&
          (typeof item.token === "string" || item.token === null),
      )
    )
      throw new Error("Invalid share response");
    setShares(body.data);
    setLoadFailed(false);
  }, []);
  useEffect(() => {
    let active = true;
    reload()
      .catch(() => {
        if (active) {
          setLoadFailed(true);
          setMessage("Unable to load public shares.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);
  async function action(
    method: "POST" | "PATCH" | "DELETE",
    id: string,
    paused?: boolean,
  ) {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/expense-spaces/shares", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spaceId: id,
          ...(paused === undefined ? {} : { paused }),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to update share");
      await reload();
      setMessage(
        method === "POST"
          ? "Link created. Anyone with it can view this space."
          : method === "DELETE"
            ? "Link deleted permanently."
            : paused
              ? "Link paused."
              : "Link resumed.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to update share",
      );
    } finally {
      setPending(false);
    }
  }
  const visible = spaceId
    ? shares.filter((share) => share.spaceId === spaceId)
    : shares;
  const available = spaces.filter(
    (space) => !shares.some((share) => share.spaceId === space._id),
  );
  const canCreate = spaceId
    ? !shares.some((share) => share.spaceId === spaceId)
    : available.length > 0;
  return (
    <section
      aria-label="Public shares"
      className="rounded-3xl border border-zinc-800 bg-zinc-900/55 p-5 sm:p-7"
    >
      <div className="flex items-start gap-3 pr-9">
        <Link2
          className="mt-1 h-5 w-5 shrink-0 text-accent"
          aria-hidden="true"
        />
        <div>
          <h2 className="text-xl font-bold text-zinc-50">Public shares</h2>
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-zinc-300">
        Anyone with an active link can read all expenses, notes, receipts,
        budgets and documents, including future changes.
      </p>
      <p className="mt-2 text-xs leading-5 text-warning">
        Short links can be guessed. Share only what you’re comfortable making
        public.
      </p>
      {loading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading public shares"
          className="mt-4 motion-safe:animate-pulse"
        >
          <SkeletonBlock className="h-12 w-full rounded-xl" />
        </div>
      ) : loadFailed ? (
        <button
          type="button"
          className="mt-4 min-h-11 rounded-lg px-2 py-2 text-sm"
          onClick={() => {
            setLoading(true);
            reload()
              .then(() => setMessage(""))
              .catch(() => setMessage("Unable to load public shares."))
              .finally(() => setLoading(false));
          }}
        >
          Retry loading shares
        </button>
      ) : (
        <div className="mt-5 space-y-3">
          {visible.length === 0 && (
            <p className="text-sm text-zinc-400">
              No public links {spaceId ? "for this space" : "yet"}.
            </p>
          )}
          {visible.map((share) => (
            <div
              key={share.spaceId}
              className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3 sm:p-4 [overflow-wrap:anywhere]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-zinc-100">{share.name}</p>
                <span
                  className={
                    share.paused
                      ? "rounded-full bg-warning/10 px-2 py-1 text-xs text-warning"
                      : "rounded-full bg-success/10 px-2 py-1 text-xs text-success"
                  }
                >
                  {share.paused ? "Paused" : "Active"}
                </span>
              </div>
              {!share.token ? (
                <p className="text-sm text-warning">
                  Server key changed. Delete and create a new link to copy it.
                </p>
              ) : share.paused ? (
                <p className="text-sm text-zinc-400">
                  Visitors cannot access this link until you resume sharing.
                </p>
              ) : (
                <>
                  <input
                    readOnly
                    aria-label={`Link for ${share.name}`}
                    value={`${window.location.origin}/shared/expense-space/${share.token}`}
                    onFocus={(event) => event.currentTarget.select()}
                    className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-200"
                  />
                  <div className="flex flex-wrap gap-2 text-sm font-semibold">
                    <button
                      type="button"
                      disabled={pending}
                      className="flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-3 text-zinc-950 hover:bg-accent-hover"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            `${window.location.origin}/shared/expense-space/${share.token}`,
                          );
                          setMessage("Link copied.");
                        } catch {
                          setMessage(
                            "Could not copy. Select the link above to copy it manually.",
                          );
                        }
                      }}
                    >
                      <Copy size={16} />
                      Copy
                    </button>
                    <a
                      href={`/shared/expense-space/${share.token}`}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-700 px-3 text-zinc-100 hover:bg-zinc-800"
                    >
                      <ExternalLink size={16} />
                      Open link
                    </a>
                    {typeof navigator.share === "function" && (
                      <button
                        className="flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-700 px-3 text-zinc-100 hover:bg-zinc-800"
                        onClick={async () => {
                          try {
                            await navigator.share({
                              title: share.name,
                              url: `${window.location.origin}/shared/expense-space/${share.token}`,
                            });
                          } catch (error) {
                            if (
                              !(
                                error instanceof Error &&
                                error.name === "AbortError"
                              )
                            )
                              setMessage(
                                "Could not share. Copy the link instead.",
                              );
                          }
                        }}
                      >
                        <Share2 size={16} />
                        Share
                      </button>
                    )}
                  </div>
                </>
              )}
              <div className="flex flex-wrap justify-between gap-2 border-t border-zinc-800 pt-2">
                <button
                  type="button"
                  disabled={pending}
                  className="min-h-11 rounded-lg px-2 py-2 text-sm text-zinc-100 hover:bg-zinc-800 disabled:opacity-50"
                  onClick={() =>
                    void action("PATCH", share.spaceId, !share.paused)
                  }
                >
                  {share.paused ? (
                    <Play className="mr-1 inline h-4 w-4" />
                  ) : (
                    <Pause className="mr-1 inline h-4 w-4" />
                  )}
                  {share.paused ? "Resume" : "Pause"}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  className="min-h-11 rounded-lg px-2 py-2 text-sm text-danger hover:bg-danger-muted/20 disabled:opacity-50"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete the public link for ${share.name}? The link will stop working permanently.`,
                      )
                    )
                      void action("DELETE", share.spaceId);
                  }}
                >
                  <Trash2 className="mr-1 inline h-4 w-4" />
                  Delete
                </button>
              </div>
            </div>
          ))}
          {canCreate && (
            <div className="flex flex-wrap items-end gap-3 pt-2">
              {!spaceId && (
                <label className="min-w-0 flex-auto text-sm text-zinc-300">
                  Expense space
                  <select
                    value={selection}
                    onChange={(event) => setSelection(event.target.value)}
                    className="mt-1 block h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
                  >
                    <option value="">Choose a space</option>
                    {available.map((space) => (
                      <option key={space._id} value={space._id}>
                        {space.payload.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                disabled={
                  pending ||
                  !(
                    spaceId ||
                    available.some((space) => space._id === selection)
                  )
                }
                onClick={() => void action("POST", spaceId || selection)}
                className="min-h-11 flex-auto rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-accent-hover disabled:opacity-50"
              >
                Generate link
              </button>
            </div>
          )}
        </div>
      )}
      {message && (
        <p
          role="status"
          className="sticky bottom-0 mt-4 rounded-xl bg-zinc-800 p-3 text-sm text-zinc-100"
        >
          {message}
        </p>
      )}
    </section>
  );
}
