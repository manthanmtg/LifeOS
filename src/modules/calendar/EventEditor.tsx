"use client";

import { useRef, useState } from "react";
import { CalendarPlus, Trash2, X } from "lucide-react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Dialog from "@/components/ui/Dialog";
import { Switch } from "@/components/ui/Switch";
import type { CalendarEvent } from "@/lib/schemas";
import type { EventRecord } from "./schedule";

export const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 disabled:opacity-50";
const field =
  "mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-zinc-700/70 bg-zinc-900/60 px-3 py-2 text-base font-normal text-zinc-50 sm:text-sm";

type Props = {
  day: string;
  record?: EventRecord;
  close: () => void;
  onChange: (id: string, payload?: CalendarEvent) => void;
};

export default function EventEditor({ day, record, close, onChange }: Props) {
  const initial = record?.payload;
  const titleRef = useRef<HTMLInputElement>(null);
  const [date, setDate] = useState(initial?.date ?? day);
  const [last, setLast] = useState(initial?.end_date ?? day);
  const [allDay, setAllDay] = useState(initial?.start === null);
  const [start, setStart] = useState(initial?.start ?? "09:00");
  const [end, setEnd] = useState(initial?.end ?? "10:00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  async function submit(payload?: CalendarEvent) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        record ? "/api/content/" + record._id : "/api/content",
        {
          method: !payload ? "DELETE" : record ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: payload
            ? JSON.stringify({
                module_type: "calendar_event",
                is_public: false,
                payload,
              })
            : undefined,
        },
      );
      if (!response.ok) throw Error();
      const id = record?._id ?? (await response.json()).data._id;
      onChange(id, payload);
    } catch {
      setError(
        payload
          ? "Couldn’t save this event. Try again."
          : "Couldn’t delete this event. Try again.",
      );
      setBusy(false);
    }
  }

  return (
    <>
      <Dialog
        isOpen
        aria-labelledby="calendar-editor"
        initialFocusRef={titleRef}
        onClose={() => {
          if (!busy) close();
        }}
        closeOnBackdrop={false}
      >
        <form
          className="max-h-[88dvh] overflow-y-auto p-5 sm:p-7"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const value = (key: string) => String(data.get(key) ?? "").trim();
            if (!value("title")) {
              titleRef.current?.focus();
              setError("Enter an event title.");
              return;
            }
            if (!allDay && date === last && start >= end) {
              setError(
                "Choose an end time after the start or move the end date forward.",
              );
              return;
            }
            void submit({
              title: value("title"),
              location: value("location"),
              notes: value("notes"),
              date,
              end_date: last,
              start: allDay ? null : start,
              end: allDay ? null : end,
            });
          }}
        >
          <div className="mb-5 flex items-center gap-3">
            <CalendarPlus size={21} className="text-accent" />
            <h2
              className="flex-1 text-xl font-semibold tracking-tight"
              id="calendar-editor"
            >
              {record ? "Edit event" : "New event"}
            </h2>
            <button
              type="button"
              aria-label="Close"
              disabled={busy}
              onClick={close}
              className="grid size-11 place-items-center rounded-xl hover:bg-zinc-900"
            >
              <X size={18} />
            </button>
          </div>
          <fieldset
            disabled={busy}
            className="min-w-0 space-y-4 text-sm font-medium text-zinc-300"
          >
            <label className="block">
              Title
              <input
                className={field}
                name="title"
                ref={titleRef}
                defaultValue={initial?.title}
                placeholder="Event title"
                required
                maxLength={180}
              />
            </label>
            <div className="flex items-center justify-between">
              <span>All day</span>
              <Switch
                aria-label="All day"
                checked={allDay}
                onCheckedChange={setAllDay}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="min-w-0">
                Start date
                <input
                  className={field}
                  type="date"
                  required
                  value={date}
                  min="0001-01-01"
                  max="9999-12-31"
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next && (date === last || last < next)) setLast(next);
                    setDate(next);
                  }}
                />
              </label>
              <label className="min-w-0">
                End date
                <input
                  className={field}
                  type="date"
                  min={date}
                  max="9999-12-31"
                  required
                  value={last}
                  onChange={(e) => setLast(e.target.value)}
                />
              </label>
              {!allDay && (
                <>
                  <label className="min-w-0">
                    Start time
                    <input
                      type="time"
                      className={field}
                      required
                      value={start}
                      onChange={(e) => setStart(e.target.value)}
                    />
                  </label>
                  <label className="min-w-0">
                    End time
                    <input
                      type="time"
                      className={field}
                      required
                      value={end}
                      onChange={(e) => setEnd(e.target.value)}
                    />
                  </label>
                </>
              )}
            </div>
            <label className="block">
              Location
              <input
                className={field}
                name="location"
                placeholder="Add a place or meeting link"
                maxLength={250}
                defaultValue={initial?.location}
              />
            </label>
            <label className="block">
              Notes
              <textarea
                className={field}
                name="notes"
                rows={3}
                maxLength={2000}
                defaultValue={initial?.notes}
              />
            </label>
            {error && (
              <p role="alert" className="text-danger">
                {error}
              </p>
            )}
            <div className="flex items-center gap-2 pt-1">
              {record && (
                <button
                  type="button"
                  aria-label="Delete event"
                  onClick={() => setConfirm(true)}
                  className="grid size-11 place-items-center rounded-xl text-danger hover:bg-danger/10"
                >
                  <Trash2 size={18} />
                </button>
              )}
              <button
                type="button"
                className="ml-auto min-h-11 px-3 hover:text-zinc-50"
                onClick={close}
              >
                Cancel
              </button>
              <button className={primary}>
                {busy ? "Working…" : record ? "Save changes" : "Create event"}
              </button>
            </div>
          </fieldset>
        </form>
      </Dialog>
      <ConfirmDialog
        isOpen={confirm}
        title="Delete event?"
        description={
          "“" + initial?.title + "” will be removed from your calendar."
        }
        confirmLabel="Delete"
        onConfirm={() => void submit()}
        onClose={() => setConfirm(false)}
      />
    </>
  );
}
