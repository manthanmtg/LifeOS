"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { Editor, type EditorState } from "./Editor";
import { Library } from "./Library";
import { Planner } from "./Planner";
import { TripSchema, todayKey, type RecordTrip } from "./model";
import { Action } from "./ui";

export default function AdminView() {
  const params = useSearchParams();
  const id = params.get("trip");
  const [records, setRecords] = useState<RecordTrip[]>([]);
  const current = records.find((r) => r._id === id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [today, setToday] = useState(() => todayKey());
  const [editor, setEditor] = useState<EditorState>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setToday(todayKey()), 60000);
    const controller = new AbortController();
    fetch("/api/content?module_type=trip", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const { data } = await r.json();
        if (!controller.signal.aborted) setRecords(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "Could not load trips. Check your connection and try again.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    const onBack = () => {
      setEditor(undefined);
      setError("");
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  function navigate(next?: string, replace = false) {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("trip", next);
    else url.searchParams.delete("trip");
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    document.querySelector("main")?.scrollTo({ top: 0 });
    setError("");
  }
  function edit(next?: EditorState) {
    if (!busy) {
      setError("");
      setEditor(next);
    }
  }
  async function save(value: unknown) {
    if (busy) return;
    const parsed = value === null ? null : TripSchema.safeParse(value);
    if (parsed && !parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    if (!parsed && !current) return;
    // Checklist taps give immediate feedback and roll back if the write fails.
    const optimistic = !editor && current && parsed;
    if (optimistic)
      setRecords((list) =>
        list.map((r) =>
          r._id === current._id ? { ...current, payload: parsed.data } : r,
        ),
      );
    let saved = false;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        "/api/content" + (current ? "/" + current._id : ""),
        {
          method: !parsed ? "DELETE" : current ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(current ? { "If-Match": current.version } : {}),
          },
          body: parsed
            ? JSON.stringify({
                module_type: "trip",
                payload: parsed.data,
                is_public: false,
              })
            : undefined,
        },
      );
      const body = await response.json();
      if (!response.ok) {
        setError(body.error || "Unable to save changes.");
        return;
      }
      saved = true;
      if (!parsed) {
        setRecords((list) => list.filter((r) => r._id !== current?._id));
        navigate(undefined, true);
      } else if (current) {
        setRecords((list) =>
          list.map((r) =>
            r._id === current._id
              ? { ...r, version: body.data.version, payload: parsed.data }
              : r,
          ),
        );
      } else {
        setRecords((list) => [body.data, ...list]);
        navigate(body.data._id);
      }
      setEditor(undefined);
    } catch {
      setError("Could not save changes. Check your connection and try again.");
    } finally {
      if (optimistic && !saved)
        setRecords((list) =>
          list.map((r) => (r._id === current._id ? current : r)),
        );
      setBusy(false);
    }
  }
  if (loading) return <AdminModuleSkeleton />;
  return (
    <div className="@container pb-10 [overflow-wrap:anywhere]">
      {error && !editor && (
        <div
          role="alert"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/40 p-3 text-sm text-danger"
        >
          {error}
          <Action secondary onClick={() => window.location.reload()}>
            Reload
          </Action>
        </div>
      )}
      {current ? (
        <Planner
          key={current._id}
          trip={current.payload}
          today={today}
          back={() => navigate(undefined, true)}
          edit={edit}
          save={save}
          busy={busy}
        />
      ) : id ? (
        <div className="space-y-3">
          <h1>Trip unavailable</h1>
          <Action onClick={() => navigate(undefined, true)}>All trips</Action>
        </div>
      ) : (
        !error && (
          <Library
            records={records}
            open={navigate}
            create={(template) => edit({ kind: "Trip", template })}
            today={today}
          />
        )
      )}
      {editor && (
        <Editor
          key={editor.kind}
          trip={current?.payload}
          editor={editor}
          onChange={edit}
          error={error}
          busy={busy}
          close={() => edit()}
          submit={save}
        />
      )}
    </div>
  );
}
