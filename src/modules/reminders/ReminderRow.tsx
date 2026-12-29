"use client";

import {
  AlarmClock,
  Check,
  Circle,
  Clock,
  Ellipsis,
  Flag,
  Pencil,
  Repeat2,
  Send,
  Trash2,
  Undo2,
} from "lucide-react";
import ActionMenu from "@/components/ui/ActionMenu";
import { cn } from "@/lib/utils";
import type { Reminder } from "@/lib/schemas";
import { alertSummary } from "./alerts";
import {
  dayLabel,
  inMinutes,
  localDay,
  snoozeReminder,
  timeLabel,
  toggleComplete,
  tomorrowMorning,
  type Item,
} from "./schedule";

const action =
  "flex w-full min-h-11 items-center gap-2 px-3 text-sm hover:bg-zinc-800 rounded-lg";

export default function ReminderRow({
  item,
  now,
  edit,
  remove,
  update,
}: {
  item: Item;
  now: Date;
  edit: () => void;
  remove: () => void;
  update: (payload: Reminder, message: string) => void;
}) {
  const p = item.payload;
  const due = new Date(p.due_at);
  const done = !!p.completed_at;
  const overdue = !done && due <= now;
  function complete() {
    const next = toggleComplete(p, new Date());
    update(
      next,
      done
        ? "Reminder reopened"
        : next.completed_at
          ? "Reminder completed"
          : "Next reminder scheduled for " +
            dayLabel(localDay(new Date(next.due_at)), localDay(now)),
    );
  }
  function snooze(date: Date) {
    update(
      snoozeReminder(p, date),
      "Snoozed until " +
        dayLabel(localDay(date), localDay(now)) +
        " · " +
        timeLabel(date),
    );
  }
  return (
    <li className="flex items-center px-1 sm:px-3 hover:bg-zinc-900/60 rounded-xl">
      <button
        onClick={complete}
        aria-label={(done ? "Reopen " : "Complete ") + p.title}
        className="size-11 shrink-0 group grid place-items-center text-zinc-400 hover:text-success"
      >
        {done ? (
          <Undo2 size={19} />
        ) : (
          <>
            <Circle size={22} className="group-hover:hidden" />
            <Check size={22} className="hidden group-hover:block" />
          </>
        )}
      </button>
      <button
        onClick={edit}
        aria-label={"Edit " + p.title}
        className="min-w-0 flex-1 text-left py-4 pl-1 pr-2"
      >
        <span
          className={cn(
            "block font-medium text-[15px] wrap-anywhere",
            done && "text-zinc-400 line-through",
          )}
        >
          {p.title}
        </span>
        {p.notes && (
          <span className="block truncate mt-0.5 text-sm text-zinc-400">
            {p.notes}
          </span>
        )}
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-zinc-400">
          <span
            className={cn(
              "inline-flex items-center gap-1.5",
              overdue ? "text-danger" : "text-zinc-300",
            )}
          >
            {p.original_due_at ? (
              <>
                <AlarmClock size={14} aria-hidden="true" />
                <span className="sr-only">Snoozed, </span>
              </>
            ) : (
              <Clock size={13} aria-hidden="true" />
            )}
            {(overdue || done) &&
              dayLabel(localDay(due), localDay(now)) + " · "}
            {timeLabel(due)}
          </span>
          {p.repeat !== "none" && (
            <span className="inline-flex gap-1 items-center capitalize">
              <Repeat2 size={14} />
              {p.repeat}
            </span>
          )}
          {p.notify && !done && (
            <span className="inline-flex items-center gap-1.5">
              <Send className="shrink-0" size={13} aria-hidden="true" />
              <span className="sr-only">Alert: </span>
              {alertSummary(p)}
            </span>
          )}
        </span>
      </button>
      {!done && (
        <button
          onClick={() =>
            update(
              { ...p, flagged: !p.flagged },
              p.flagged ? "Flag removed" : "Reminder flagged",
            )
          }
          aria-label={"Flag " + p.title}
          aria-pressed={p.flagged}
          className={cn(
            "grid size-11 place-items-center rounded-xl hover:bg-zinc-800",
            p.flagged ? "text-warning" : "text-zinc-500 hover:text-zinc-200",
          )}
        >
          <Flag size={17} fill={p.flagged ? "currentColor" : "none"} />
        </button>
      )}
      <ActionMenu label={"Actions for " + p.title} icon={Ellipsis}>
        <button onClick={edit} className={action}>
          <Pencil size={16} />
          Edit reminder
        </button>
        {!done && (
          <>
            {[5, 10, 15, 60].map((minutes) => (
              <button
                key={minutes}
                onClick={() =>
                  snooze(
                    inMinutes(
                      new Date(Math.max(Date.now(), due.getTime())),
                      minutes,
                    ),
                  )
                }
                className={action}
              >
                <AlarmClock size={16} />
                Snooze {minutes === 60 ? "1 hour" : minutes + " min"}
              </button>
            ))}
            {due < tomorrowMorning(now) && (
              <button
                onClick={() => snooze(tomorrowMorning(new Date()))}
                className={action}
              >
                <AlarmClock size={16} />
                Tomorrow, 9 AM
              </button>
            )}
          </>
        )}
        <button onClick={remove} className={cn(action, "text-danger")}>
          <Trash2 size={16} />
          Delete
        </button>
      </ActionMenu>
    </li>
  );
}
