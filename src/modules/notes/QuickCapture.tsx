"use client";
import { useEffect, useState } from "react";
import Link from "@/components/shell/AdminNavigation";
import Dialog from "@/components/ui/Dialog";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { button, field, primary, request, sendNote } from "./client";

export default function QuickCapture({ close }: { close: () => void }) {
  const [choices, setChoices] = useState<{ id: string; name: string }[]>();
  const [id, setId] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    request<{ id: string; name: string }[]>("/api/notes", {
      signal: controller.signal,
    })
      .then((rows) => {
        setChoices(rows);
        setId(rows[0]?.id ?? "");
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Could not load notes.");
      });
    return () => controller.abort();
  }, []);
  return (
    <Dialog
      isOpen
      onClose={() => {
        if (!busy) close();
      }}
      aria-label="Quick capture"
      className="p-6"
    >
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const { version } = await request<{ version: string }>(
              "/api/content/" + id,
            );
            const saved = await sendNote(
              { action: "append", input: { text } },
              { id, version },
            );
            window.dispatchEvent(
              new CustomEvent("note-appended", { detail: saved }),
            );
            close();
          } catch (err) {
            setError((err as Error).message);
            setBusy(false);
          }
        }}
      >
        <h2 className="text-lg font-semibold">Quick capture</h2>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        {!choices ? (
          !error && (
            <>
              <SkeletonBlock className="h-10" />
              <SkeletonBlock className="h-28" />
            </>
          )
        ) : choices.length ? (
          <>
            <select
              aria-label="Append to note"
              className={field}
              value={id}
              onChange={(e) => setId(e.target.value)}
            >
              {choices.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
            <textarea
              aria-label="Text to append"
              className={field}
              rows={5}
              placeholder="Add a paragraph or paste Markdown…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </>
        ) : (
          <Link
            onClick={close}
            href="/admin/notes"
            className="block text-accent"
          >
            Create your first note
          </Link>
        )}
        <div className="flex justify-end gap-2">
          <button
            className={button}
            type="button"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button className={primary} disabled={!id || !text.trim() || busy}>
            {busy ? "Saving…" : "Append"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
