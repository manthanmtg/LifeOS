"use client";
import { ModuleChannels } from "@/components/notifications/ModuleChannels";
import Link from "@/components/shell/AdminNavigation";
import { useState } from "react";
import { BellPlus, BellRing, X } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import { withDeliveryTime } from "@/lib/notifications/time";
import { DEFAULT_NOTIFICATION_SETTINGS } from "@/lib/notifications/contracts";
import {
  addDaysToCalendarDate,
  getCalendarDateInTimezone,
} from "@/lib/notifications/time";
import type { WishlistItem } from "../types";

interface Props {
  items: WishlistItem[];
  selected?: WishlistItem;
  onSelect: (item: WishlistItem) => void;
  onSave: (item: WishlistItem, date?: string) => Promise<void>;
  busy: boolean;
  onClose: () => void;
}

export default function WishlistReminders({
  items,
  selected,
  onSelect,
  onSave,
  busy,
  onClose,
}: Props) {
  const {
    settings: globalSettings,
    loaded,
    error,
  } = useModuleSettings("notificationSettings", DEFAULT_NOTIFICATION_SETTINGS);
  const settings = withDeliveryTime(
    globalSettings,
    globalSettings.routes?.wishlist_item?.deliveryTime,
  );
  const [date, setDate] = useState(selected?.payload.reminder_date ?? "");
  const today =
    loaded && !error
      ? getCalendarDateInTimezone(new Date(), settings.timezone)
      : "";
  const wanted = items
    .filter((i) => i.payload.status === "wanted")
    .sort((a, b) =>
      (a.payload.reminder_date ?? "z").localeCompare(
        b.payload.reminder_date ?? "z",
      ),
    );
  return (
    <Dialog
      isOpen
      onClose={onClose}
      aria-label="Wishlist notifications"
      className="max-w-md max-h-[88dvh] overflow-y-auto p-5 space-y-4 [overflow-wrap:anywhere]"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">
          {selected ? "Reminder" : "Notifications"}
        </h2>
        <button
          onClick={onClose}
          aria-label="Close reminders"
          className="grid size-11 place-items-center"
        >
          <X className="size-5" />
        </button>
      </div>
      {error ? (
        <p role="alert">
          Couldn’t load notification settings. Close and retry.
        </p>
      ) : !loaded ? (
        <SkeletonBlock className="h-32 w-full" />
      ) : (
        <>
          <p className="text-sm text-zinc-400">
            Reminders use your Life OS channels at{" "}
            {String(settings.deliveryHour).padStart(2, "0")}:
            {String(settings.deliveryMinute ?? 0).padStart(2, "0")} (
            {settings.timezone}).
          </p>
          {!settings.enabled && (
            <p className="rounded-xl bg-warning/10 p-3 text-sm text-zinc-200">
              Delivery is off. Enable{" "}
              <Link
                href="/admin/settings?tab=notifications"
                className="underline font-semibold"
              >
                Notifications in Settings
              </Link>{" "}
              and connect a channel to receive reminders.
            </p>
          )}
          {selected ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void onSave(selected, date);
              }}
            >
              <h3 className="font-semibold">{selected.payload.title}</h3>
              <ModuleChannels source="wishlist_item" />
              <label className="block text-sm">
                Reminder date
                <input
                  type="date"
                  required
                  min={today}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-2 block min-h-11 w-full min-w-0 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-base"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {[1, 3, 7].map((days) => (
                  <button
                    type="button"
                    className="min-h-11 rounded-xl bg-zinc-900 px-3 text-sm hover:bg-zinc-800"
                    key={days}
                    onClick={() => setDate(addDaysToCalendarDate(today, days))}
                  >
                    {days === 1 ? "Tomorrow" : "In " + days + " days"}
                  </button>
                ))}
              </div>
              <button
                disabled={busy || !date || date < today}
                className="min-h-11 w-full rounded-xl bg-accent text-sm font-semibold text-zinc-950 disabled:opacity-50"
              >
                {busy ? "Saving…" : "Save reminder"}
              </button>
              {selected.payload.reminder_date && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onSave(selected)}
                  className="min-h-11 w-full text-sm text-danger"
                >
                  Remove reminder
                </button>
              )}
            </form>
          ) : (
            <div className="divide-y divide-zinc-800">
              {!wanted.length && (
                <p className="text-sm">Add a wish to set a reminder.</p>
              )}
              {wanted.map((item) => (
                <button
                  key={item._id}
                  onClick={() => onSelect(item)}
                  className="flex w-full items-center gap-3 rounded-xl p-3 text-left text-sm hover:bg-zinc-900"
                >
                  {item.payload.reminder_date ? (
                    <BellRing className="size-5 shrink-0 text-accent" />
                  ) : (
                    <BellPlus className="size-5 shrink-0" />
                  )}
                  <span>
                    {item.payload.title}
                    <span className="block text-xs text-zinc-400">
                      {item.payload.reminder_date ?? "Set a reminder"}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
