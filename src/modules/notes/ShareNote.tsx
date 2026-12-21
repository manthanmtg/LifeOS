"use client";
import { useEffect, useState } from "react";
import { Check, Copy, Link2, Link2Off, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { button, field, primary, request } from "./client";
import type { NoteRecord } from "./model";
import { cn } from "@/lib/utils";

type LinkInfo = { path: string; expiresAt: string; revision: string };
function tomorrow() {
  const date = new Date(Date.now() + 86400000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export default function ShareNote({
  record,
  close,
  changed,
}: {
  record: NoteRecord;
  close: () => void;
  changed: (expiresAt?: string) => void;
}) {
  const [share, setShare] = useState<LinkInfo | null>();
  const [expiry, setExpiry] = useState(tomorrow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const endpoint = "/api/notes/shares?id=" + record.id;
  useEffect(() => {
    const controller = new AbortController();
    request<LinkInfo | null>(endpoint, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(setShare)
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load sharing settings. Close and try again.");
      });
    return () => controller.abort();
  }, [endpoint]);

  useEffect(() => {
    if (!share) return;
    const expires = Date.parse(share.expiresAt);
    let timer: number;
    function schedule() {
      const remaining = expires - Date.now();
      // Timer delays must fit in a signed 32-bit integer.
      timer = window.setTimeout(
        () => {
          if (Date.now() < expires) return schedule();
          setShare(null);
          setExpiry(tomorrow());
          setCopied(false);
          setError("");
        },
        Math.min(remaining, 2147483647),
      );
    }
    schedule();
    return () => window.clearTimeout(timer);
  }, [share]);

  async function update() {
    const date = new Date(expiry);
    if (!share && !(date.getTime() > Date.now())) {
      setError("Choose a future expiration.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = await request<LinkInfo | null>(endpoint, {
        method: share ? "DELETE" : "POST",
        headers: {
          "Content-Type": "application/json",
          "If-Match": record.version,
        },
        body: JSON.stringify(
          share
            ? { revision: share.revision }
            : { expiresAt: date.toISOString() },
        ),
      });
      setShare(next);
      changed(next?.expiresAt);
      setCopied(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const url = share ? window.location.origin + share.path : "";
  return (
    <Dialog
      isOpen
      aria-label="Share note"
      onClose={() => {
        if (!busy) close();
      }}
      className="max-h-[90dvh] overflow-y-auto p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Share note</h2>
        <button
          className={button}
          aria-label="Close sharing"
          disabled={busy}
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      <p className="mt-1 truncate font-medium text-accent">
        {record.payload.name}
      </p>
      <p className="my-4 text-sm leading-6 text-zinc-400">
        Anyone with the link can read the title and text, including future
        edits. Attachments, tags and history stay private.
      </p>
      {share === undefined ? (
        !error && (
          <div className="space-y-3 motion-safe:animate-pulse">
            <SkeletonBlock className="h-11 w-full" />
            <SkeletonBlock className="ml-auto h-10 w-32" />
          </div>
        )
      ) : share ? (
        <div className="space-y-4">
          <label className="block text-sm">
            Read-only link
            <input
              className={cn(field, "mt-2 text-base sm:text-sm")}
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <p className="text-sm text-zinc-400">
            Expires {new Date(share.expiresAt).toLocaleString()}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              className={cn(button, "min-h-11 text-danger hover:text-danger")}
              disabled={busy}
              onClick={update}
            >
              <Link2Off size={16} />
              Revoke link
            </button>
            <button
              className={cn(primary, "min-h-11")}
              disabled={busy}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setCopied(true);
                  setError("");
                } catch {
                  setError("Select the link above and copy it manually.");
                }
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void update();
          }}
        >
          <label className="block text-sm">
            Expires on
            <input
              required
              type="datetime-local"
              className={cn(field, "mt-2 min-h-11 min-w-0 text-base")}
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
            />
          </label>
          <div className="flex justify-end">
            <button disabled={busy} className={cn(primary, "min-h-11")}>
              <Link2 size={16} />
              Create link
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </Dialog>
  );
}
