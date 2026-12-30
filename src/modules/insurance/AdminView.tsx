"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { PolicySchema, type Item, type Policy } from "@/lib/insurance/model";
import { Documents } from "./Documents";
import { Details } from "./Details";
import { Editor } from "./Editor";
import { Portfolio } from "./Portfolio";
import { button, secondary, type Panel } from "./shared";

class PolicySaveError extends Error {}
function saveMessage(error: unknown) {
  return error instanceof PolicySaveError
    ? error.message
    : "Could not confirm the change. Reload to check before retrying.";
}
async function persistPolicy(item: Item | undefined, payload: Policy | null) {
  const deleting = payload === null;
  const response = await fetch(
    item ? "/api/content/" + item._id : "/api/content",
    {
      method: deleting ? "DELETE" : item ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
        "X-LifeOS-Timezone":
          Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        ...(item && { "If-Match": item.version }),
      },
      body: deleting
        ? undefined
        : JSON.stringify({
            module_type: "insurance_policy",
            payload,
            is_public: false,
          }),
    },
  );
  if (!response.ok) {
    const reason =
      response.status === 400
        ? (await response.json().catch(() => null))?.error
        : undefined;
    throw new PolicySaveError(
      response.status === 409
        ? "This policy changed elsewhere. Reload the page before making further changes."
        : response.status === 401
          ? "Session expired. Sign in again."
          : typeof reason === "string"
            ? reason
            : "Could not save. Check your entries and try again.",
    );
  }
  const { data } = await response.json();
  return data;
}

export default function InsuranceAdminView() {
  const [items, setItems] = useState<Item[]>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [panel, setPanel] = useState<Panel>();
  const [busy, setBusy] = useState(false);
  const [today, setToday] = useState(() =>
    new Date().toLocaleDateString("sv-SE"),
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  useEffect(() => {
    const tick = setInterval(
      () => setToday(new Date().toLocaleDateString("sv-SE")),
      60000,
    );
    const controller = new AbortController();
    async function load() {
      const response = await fetch(
        "/api/content?module_type=insurance_policy",
        { signal: controller.signal, cache: "no-store" },
      );
      if (!response.ok) throw new Error();
      const data: Item[] = (await response.json()).data;
      if (controller.signal.aborted) return;
      const params = new URLSearchParams(location.search);
      const id = params.get("id"),
        documentId = params.get("document");
      const item = data.find((i) => i._id === id);
      setItems(data);
      if (item)
        setPanel(
          documentId
            ? { view: "documents", item, documentId }
            : { view: "details", item },
        );
    }
    load().catch(() => {
      if (!controller.signal.aborted)
        setError("Could not load insurance policies.");
    });
    return () => {
      controller.abort();
      clearInterval(tick);
    };
  }, [retry]);
  const view = panel?.view;
  useEffect(() => {
    const el = dialog.current;
    if (view && el) {
      if (!el.open) el.showModal();
      el.scrollTop = 0;
      el.querySelector<HTMLElement>("h2")?.focus();
    } else el?.close();
  }, [view]);
  function open(next?: Panel) {
    if (busy) return;
    if (dirty.current && !confirm("Discard unsaved changes?")) return;
    dirty.current = false;
    setError("");
    setPanel(next);
  }
  function cancel() {
    if (panel && panel.view !== "new" && panel.view !== "details")
      open({ view: "details", item: panel.item });
    else open();
  }
  async function save(item: Item | undefined, input: unknown) {
    if (busy) return;
    const deleting = input === null;
    const parsed = PolicySchema.safeParse(input);
    if (!deleting && !parsed.success) {
      const issue = parsed.error.issues[0];
      setError(issue.path.join(" · ") + " — " + issue.message);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data = await persistPolicy(
        item,
        parsed.success ? parsed.data : null,
      );
      dirty.current = false;
      if (deleting) {
        setItems((list) => list?.filter((i) => i._id !== item?._id));
        setPanel(undefined);
      } else if (parsed.success) {
        const saved: Item = {
          _id: item?._id ?? data._id,
          payload: parsed.data,
          version: data.version,
        };
        setItems((list) =>
          item
            ? list?.map((i) => (i._id === item._id ? saved : i))
            : [saved, ...(list ?? [])],
        );
        setPanel({ view: "details", item: saved });
      }
    } catch (error) {
      setError(saveMessage(error));
    } finally {
      setBusy(false);
    }
  }
  async function renameNominee(item: Item, index: number, name: string) {
    const nominees = item.payload.nominees.map((n, i) =>
      i === index ? { ...n, name } : n,
    );
    const payload = { ...item.payload, nominees };
    try {
      const { version } = await persistPolicy(item, payload);
      setItems((list) =>
        list?.map((row) =>
          row._id === item._id ? { ...item, payload, version } : row,
        ),
      );
    } catch (error) {
      throw new Error(saveMessage(error));
    }
  }
  if (!items)
    return error ? (
      <div role="alert">
        {error}{" "}
        <button
          className={secondary}
          onClick={() => {
            setError("");
            setRetry(retry + 1);
          }}
        >
          Retry
        </button>
      </div>
    ) : (
      <AdminModuleSkeleton />
    );
  const title =
    view === "documents"
      ? "Documents"
      : panel?.view === "details"
        ? panel.item.payload.name
        : panel?.view === "delete"
          ? "Delete policy?"
          : panel?.view === "payment"
            ? panel.index === undefined
              ? "Record payment"
              : "Edit payment"
            : panel?.view === "claim"
              ? panel.index === undefined
                ? "Add claim"
                : "Edit claim"
              : panel?.view === "new"
                ? "Add policy"
                : "Edit policy";
  return (
    <>
      <Portfolio
        items={items}
        open={open}
        today={today}
        renameNominee={renameNominee}
      />
      <dialog
        ref={dialog}
        aria-labelledby="insurance-title"
        onCancel={(e) => {
          e.preventDefault();
          cancel();
        }}
        className="fixed inset-0 m-auto max-h-dvh w-full max-w-2xl overflow-y-auto overscroll-contain scroll-pt-24 scroll-pb-24 bg-(--surface) text-zinc-50 shadow-2xl [overflow-wrap:anywhere] backdrop:bg-(--glass-bg) backdrop:backdrop-blur-sm max-sm:h-dvh max-sm:pb-[env(safe-area-inset-bottom)] sm:max-h-[90dvh] sm:rounded-3xl sm:border sm:border-zinc-800"
      >
        {panel && (
          <>
            <div
              className={cn(
                "top-0 z-10 border-b border-zinc-800 bg-(--surface) px-5 py-3",
                title.length < 50 ? "sticky" : "relative",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="insurance-title"
                  tabIndex={-1}
                  className="text-xl font-semibold outline-none"
                >
                  {title}
                </h2>
                <button
                  className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-zinc-800"
                  aria-label="Close"
                  onClick={() => open()}
                  disabled={busy}
                >
                  <X size={20} />
                </button>
              </div>
              {error && (
                <p role="alert" className="pb-2 text-sm text-danger">
                  {error}
                </p>
              )}
            </div>
            {panel.view === "documents" ? (
              <Documents
                item={panel.item}
                initialDocument={panel.documentId}
                busy={busy}
                setBusy={setBusy}
                onBack={cancel}
                dirty={dirty}
                onChange={(saved) => {
                  setItems((list) =>
                    list?.map((i) => (i._id === saved._id ? saved : i)),
                  );
                  setPanel({ view: "documents", item: saved });
                }}
              />
            ) : panel.view === "details" ? (
              <Details
                item={panel.item}
                today={today}
                save={save}
                busy={busy}
                open={open}
              />
            ) : panel.view === "delete" ? (
              <div className="space-y-5 p-6">
                <p>
                  Permanently delete {panel.item.payload.name}, including its
                  documents, nominees, payments and claims?
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    className={secondary}
                    disabled={busy}
                    onClick={cancel}
                  >
                    Cancel
                  </button>
                  <button
                    className={button + " bg-danger text-zinc-950"}
                    disabled={busy}
                    onClick={() => save(panel.item, null)}
                  >
                    Delete policy
                  </button>
                </div>
              </div>
            ) : (
              <Editor
                key={panel.view}
                panel={panel}
                items={items}
                busy={busy}
                today={today}
                save={save}
                cancel={cancel}
                dirty={() => {
                  dirty.current = true;
                }}
              />
            )}
          </>
        )}
      </dialog>
    </>
  );
}
