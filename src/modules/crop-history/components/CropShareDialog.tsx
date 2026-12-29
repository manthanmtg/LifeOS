"use client";
import { confirmDiscard, useUnsavedChanges } from "@/hooks/useUnsavedChanges";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/shell/AdminNavigation";
import { createPortal } from "react-dom";
import { BookOpen, Copy, ExternalLink, Share2, Table2, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import Toast from "@/components/ui/Toast";
import { yieldField } from "../lib/shared-view";
import type { CropConfig } from "../AdminView";
import type { manage } from "@/lib/crop-history-sharing/state";

type Share = Awaited<ReturnType<typeof manage>>;
type Props = {
  crops: CropConfig[];
  blocked: boolean;
  hasRecords: boolean;
};
const button = "min-h-11 h-auto normal-case tracking-normal text-sm gap-2";
const endpoint = "/api/crop-history/shares";
export function CropShareButton(props: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={ref}
        variant="outline"
        aria-label="Share read-only links"
        title="Share read-only links"
        className={button + " rounded-xl bg-zinc-900 max-sm:w-11 max-sm:px-0"}
        aria-haspopup="dialog"
        onClick={() => {
          ref.current?.focus();
          setOpen(true);
        }}
      >
        <Share2 size={16} />
        <span className="hidden sm:inline">Share</span>
      </Button>
      {open &&
        createPortal(
          <CropShareDialog {...props} close={() => setOpen(false)} />,
          document.body,
        )}
    </>
  );
}
function CropShareDialog({
  crops,
  blocked,
  hasRecords,
  close,
}: Props & { close: () => void }) {
  const [share, setShare] = useState<Share>();
  const [notes, setNotes] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [fallback, setFallback] = useState("");
  const [confirm, setConfirm] = useState<"notes" | "remove" | null>(null);
  const changed = notes !== (share?.includeNotes ?? false);
  useUnsavedChanges(changed);
  const closeDialog = () => {
    if (!changed || confirmDiscard()) close();
  };
  const request = useRef<AbortController | null>(null);
  const load = useCallback(async function send(
    method = "GET",
    changes: Record<string, unknown> = {},
  ) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setBusy(true);
    setError("");
    setFallback("");
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method,
        signal,
        cache: "no-store",
        ...(method === "GET"
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(changes),
            }),
      });
      const result = await response.json();
      if (signal.aborted) return;
      if (response.status === 409 && method !== "GET") {
        await send();
        return;
      }
      if (!response.ok || result.data?.share === undefined) {
        setError(result.error || "Could not load sharing settings.");
        return;
      }
      const latest: Share = result.data.share;
      setShare(latest);
      setNotes(latest?.includeNotes ?? false);
      if (method !== "GET")
        setMessage(
          method === "DELETE"
            ? "Both links removed."
            : method === "POST"
              ? "Links created."
              : "Sharing settings saved.",
        );
    } catch {
      if (!signal.aborted) setError("Could not reach sharing settings.");
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load();
    return () => request.current?.abort();
  }, [load]);
  async function copy(path: string, label: string) {
    const url = window.location.origin + path;
    const signal = request.current?.signal;
    setFallback("");
    setMessage("");
    try {
      await navigator.clipboard.writeText(url);
      if (!signal?.aborted) setMessage(label + " link copied.");
    } catch {
      if (!signal?.aborted) setFallback(url);
    }
  }

  const paused = share?.status === "paused";
  const save = () =>
    void load(share ? "PATCH" : "POST", {
      revision: share?.revision,
      includeNotes: notes,
    });
  const title = "Share all crop history";
  return (
    <>
      <Dialog
        isOpen
        onClose={closeDialog}
        aria-label={title}
        className="max-h-[90dvh] overflow-y-auto max-w-xl p-4 sm:p-6 space-y-4 text-sm text-zinc-200 [overflow-wrap:anywhere]"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-semibold text-zinc-50">{title}</h2>
          <button
            aria-label="Close sharing"
            className="grid size-11 shrink-0 place-items-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onClick={closeDialog}
          >
            <X size={20} />
          </button>
        </div>
        <p>
          Anyone with either link can view and forward the saved history of{" "}
          <strong>all current and future crops</strong>, including area names,
          prices and income. Only saved changes are visible.
        </p>
        {crops.length > 0 && (
          <details className="rounded-xl bg-zinc-900 p-3">
            <summary className="cursor-pointer font-semibold">
              Included crops ({crops.length})
            </summary>
            <ul className="divide-y divide-zinc-800">
              {crops.map((crop) => (
                <li
                  key={crop.id}
                  className="flex flex-wrap justify-between gap-2 py-2"
                >
                  <strong>{crop.name}</strong>
                  <span>
                    {yieldField(crop)?.name ?? "No yield field selected"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
        <p>
          Choose the yield field for each crop in{" "}
          <Link
            onClick={(e) => {
              if (
                e.currentTarget.pathname === location.pathname &&
                e.currentTarget.search === location.search &&
                changed &&
                !confirmDiscard()
              ) {
                e.preventDefault();
                return;
              }
              close();
            }}
            href="/admin/crop-history?tab=settings"
            className="underline"
          >
            Crop History Settings
          </Link>
        </p>
        {busy && share === undefined && (
          <div
            role="status"
            aria-busy="true"
            aria-label="Loading sharing settings"
            className="motion-safe:animate-pulse space-y-2"
          >
            <SkeletonBlock className="h-24 rounded-xl" />
            <SkeletonBlock className="h-12 rounded-xl" />
          </div>
        )}
        {error && (
          <div role="alert" className="text-danger">
            {error}{" "}
            <button className="underline min-h-11" onClick={() => void load()}>
              Retry
            </button>
          </div>
        )}
        {share !== undefined && (
          <>
            {share ? (
              <>
                <p className="font-semibold">
                  Both links · {paused ? "Paused" : "Active"}
                </p>
                {!paused && !share.easyReadPath && (
                  <p className="text-warning">
                    The signing key changed. Remove these links and create new
                    ones.
                  </p>
                )}
                {(
                  [
                    [
                      "Easy Read",
                      "Switch crops, compare seasons and see yield by area.",
                      share.easyReadPath,
                      BookOpen,
                    ],
                    [
                      "Spreadsheet",
                      "Choose any crop and compare up to four periods.",
                      share.spreadsheetPath,
                      Table2,
                    ],
                  ] as const
                ).map(([label, description, path, Icon]) => (
                  <section
                    key={label}
                    className="rounded-xl border border-zinc-800 p-3 space-y-2"
                  >
                    <h3 className="flex items-center gap-2 font-semibold text-base">
                      <Icon size={18} />
                      {label}
                    </h3>
                    <p>{description}</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <Button
                        variant="secondary"
                        className={button}
                        disabled={busy || !path}
                        onClick={() => path && void copy(path, label)}
                      >
                        <Copy size={15} />
                        Copy {label} link
                      </Button>
                      {path && !busy ? (
                        <a
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline min-h-11"
                          href={path}
                        >
                          Open preview <ExternalLink size={14} />
                        </a>
                      ) : (
                        <span aria-disabled="true" className="text-zinc-400">
                          Open preview
                        </span>
                      )}
                    </div>
                    {path && fallback.endsWith(path) && (
                      <label className="block">
                        Select and copy this link
                        <input
                          className="w-full rounded-md p-2 bg-zinc-800"
                          readOnly
                          value={fallback}
                          onFocus={(e) => e.target.select()}
                        />
                      </label>
                    )}
                  </section>
                ))}
              </>
            ) : (
              <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <h3 className="font-semibold">
                  Easy Read preview · Example figures
                </h3>
                <p className="mt-2">Coffee · Yield for 2026–27</p>
                <p className="text-3xl font-semibold tabular-nums">1,240 kg</p>
                <div className="mt-2 flex flex-wrap justify-between gap-x-3">
                  <span>2025–26 · 1,100 kg</span>
                  <strong className="text-success">140 kg more</strong>
                </div>
                <p className="mt-3 border-t border-zinc-700 pt-2">
                  Spreadsheet shows fields by area and up to four periods
                  together.
                </p>
              </section>
            )}
            <label className="flex items-center min-h-11 gap-3 font-semibold">
              <input
                type="checkbox"
                className="size-5"
                disabled={busy}
                checked={notes}
                onChange={(e) => setNotes(e.target.checked)}
              />
              Include notes
            </label>
            {blocked && (
              <p>
                Wait for crop settings to be saved and verified before sharing.
              </p>
            )}
            {!share && !hasRecords && (
              <p>Save at least one season before creating links.</p>
            )}
            <Button
              className={button}
              disabled={busy || blocked || (share ? !changed : !hasRecords)}
              onClick={() => (notes ? setConfirm("notes") : save())}
            >
              {share ? "Save sharing settings" : "Create links"}
            </Button>
            {share && (
              <div className="flex flex-wrap justify-between gap-2 border-t border-zinc-800 pt-3">
                <Button
                  className={button}
                  variant="outline"
                  disabled={busy || changed}
                  onClick={() =>
                    void load("PATCH", {
                      revision: share.revision,
                      paused: !paused,
                    })
                  }
                >
                  {paused ? "Resume" : "Pause"} both links
                </Button>
                <Button
                  className={button + " text-danger"}
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setConfirm("remove")}
                >
                  Remove both links
                </Button>
              </div>
            )}
          </>
        )}
      </Dialog>
      <ConfirmDialog
        isOpen={!!confirm}
        title={confirm === "remove" ? "Remove both links?" : "Include notes?"}
        variant={confirm === "remove" ? "danger" : "warning"}
        description={
          confirm === "remove"
            ? "Previously sent links will stop working. Creating links again will give you new URLs."
            : "Current and future notes for every crop will become visible to anyone with either link."
        }
        confirmLabel={confirm === "remove" ? "Remove links" : "Share notes"}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          if (confirm === "remove")
            void load("DELETE", { revision: share?.revision });
          else save();
        }}
      />
      <Toast
        message={message}
        type="success"
        isVisible={!!message}
        onClose={() => setMessage("")}
      />
    </>
  );
}
