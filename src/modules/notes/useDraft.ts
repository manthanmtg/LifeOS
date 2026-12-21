"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { sendNote } from "./client";
import type { NoteRecord } from "./model";

function draftOf({ payload }: NoteRecord) {
  return {
    name: payload.name,
    body: payload.body,
    tags: payload.tags.join(", "),
    pinned: payload.pinned,
    dashboard: payload.dashboard,
  };
}
type Draft = ReturnType<typeof draftOf>;

// Mounted once per note. Only one request may consume a version at a time.
// Edits made while it is in flight are saved against the returned version.
export function useDraft(
  initial: NoteRecord,
  onSaved: (record: NoteRecord) => void,
) {
  const current = useRef(initial);
  const [draft, setDraft] = useState(() => draftOf(initial));
  const pending = useRef<Draft | null>(null);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const [status, setStatus] = useState("Saved");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(
    function save(): Promise<boolean> {
      clearTimeout(timer.current);
      if (inFlight.current)
        return inFlight.current.then((ok) => (ok ? save() : false));
      if (!pending.current) return Promise.resolve(true);
      const snapshot = pending.current;
      const input = {
        ...snapshot,
        tags: [
          ...new Set(
            snapshot.tags
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
          ),
        ],
      };
      setStatus("Saving…");
      setError("");
      const promise = sendNote({ action: "update", input }, current.current)
        .then((record) => {
          current.current = record;
          onSaved(record);
          if (pending.current === snapshot) {
            pending.current = null;
            setStatus("Saved");
          }
          return true;
        })
        .catch((err) => {
          setError(err.message);
          setStatus("Unsaved");
          return false;
        })
        .finally(() => {
          inFlight.current = null;
        });
      inFlight.current = promise;
      return promise.then((ok) => (ok && pending.current ? save() : ok));
    },
    [onSaved],
  );

  function edit(changes: Partial<Draft>) {
    const next = { ...(pending.current ?? draft), ...changes };
    pending.current = next;
    setDraft(next);
    setStatus("Editing…");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 600);
  }

  // Keep the draft and its If-Match version together, including while saving.
  const reconcile = useCallback((rows: NoteRecord[]) => {
    const local = current.current;
    const incoming = rows.find((row) => row.id === local.id);
    if (pending.current || inFlight.current) {
      return incoming
        ? rows.map((row) => (row.id === local.id ? local : row))
        : [local, ...rows];
    }
    if (incoming && incoming.version !== local.version) {
      current.current = incoming;
      setDraft(draftOf(incoming));
      setRevision((v) => v + 1);
      setError("");
    }
    return rows;
  }, []);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (pending.current) event.preventDefault();
    }
    function capture(event: Event) {
      reconcile([(event as CustomEvent<NoteRecord>).detail]);
    }
    window.addEventListener("beforeunload", warn);
    window.addEventListener("note-appended", capture);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("note-appended", capture);
      void flush();
    };
  }, [flush, reconcile]);

  async function apply(body: unknown) {
    if (!(await flush())) return false;
    const request = sendNote(body, current.current)
      .then((saved) => {
        current.current = saved;
        onSaved(saved);
        setError("");
        return true;
      })
      .catch((err) => {
        setError(err.message);
        return false;
      })
      .finally(() => {
        inFlight.current = null;
      });
    inFlight.current = request;
    return request;
  }

  return {
    draft,
    edit,
    flush,
    status,
    error,
    apply,
    reconcile,
    revision,
    refresh: () => setRevision((v) => v + 1),
  };
}
