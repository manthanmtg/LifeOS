"use client";
import {
  CalendarDays,
  Check,
  Clock3,
  Flag,
  ListChecks,
  MessageSquare,
  Paperclip,
  ArrowRightLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { columns, panel, priorities, signals, type Status } from "./board";
import type { CompassTask } from "./types";

interface Props {
  task: CompassTask;
  today: string;
  compact: boolean;
  busy: boolean;
  dragging: boolean;
  open: () => void;
  move: (status: Status) => void;
  drag: (id: string | null) => void;
}
export default function CompassTaskCard({
  task,
  today,
  compact,
  busy,
  dragging,
  open,
  move,
  drag,
}: Props) {
  const p = task.payload;
  const { due, idle, done, overdue } = signals(task, today);
  const steps = p.checklist.length,
    checked = p.checklist.filter((step) => step.completed).length;
  const priority = priorities.find(([value]) => value === p.priority);
  const detail = due || steps || idle || p.comments.length || p.links.length;
  return (
    <article
      draggable={!busy}
      aria-busy={busy}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", task._id);
        drag(task._id);
      }}
      onDragEnd={() => drag(null)}
      className={cn(
        "group relative min-w-0 transition-colors hover:border-accent/50",
        compact
          ? "border-b border-zinc-800 last:border-0 hover:bg-zinc-800/30"
          : panel,
        (busy || dragging) && "opacity-55",
      )}
    >
      <button
        type="button"
        disabled={busy}
        onClick={open}
        aria-label={"Open " + p.title + " compass task"}
        className={cn(
          "flex w-full min-w-0 flex-col gap-3 rounded-2xl p-4 text-left focus-visible:-outline-offset-2",
          compact &&
            "gap-1 pr-12 @2xl:grid @2xl:grid-cols-[minmax(0,1fr)_25%_30%] @2xl:items-center @2xl:gap-4",
        )}
      >
        <span
          className={cn(
            "flex min-w-0 max-w-full items-center gap-2 text-xs text-zinc-400",
            compact ? "@2xl:order-2" : "pr-8",
          )}
        >
          {done ? (
            <span className="inline-flex items-center gap-1 font-medium text-success">
              <Check className="size-4" />
              Done
            </span>
          ) : (
            <span
              title={priority?.[1]}
              className={cn(
                "inline-flex items-center gap-1 font-semibold",
                p.priority === "p1"
                  ? "text-danger"
                  : p.priority === "p2"
                    ? "text-warning"
                    : "text-zinc-300",
              )}
            >
              <Flag
                className={cn(
                  "size-3.5",
                  p.priority === "p1" && "fill-current",
                )}
              />
              {p.priority.toUpperCase()}
            </span>
          )}
          {p.category_tags.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{p.category_tags[0]}</span>
              {p.category_tags.length > 1 && (
                <span>+{p.category_tags.length - 1}</span>
              )}
            </>
          )}
        </span>
        <span
          className={cn(
            "text-[15px] font-semibold leading-snug tracking-tight [overflow-wrap:anywhere]",
            done && "text-zinc-300",
            compact && "@2xl:order-1",
          )}
        >
          {p.title}
        </span>
        {!compact && p.description && (
          <span className="-mt-1 line-clamp-2 text-sm text-zinc-400 [overflow-wrap:anywhere]">
            {p.description}
          </span>
        )}
        {!!detail && (
          <span
            className={cn(
              "flex w-full flex-wrap items-center gap-x-3 gap-y-2 text-xs font-medium text-zinc-400",
              compact ? "@2xl:order-3 @2xl:justify-end" : "mt-auto",
            )}
          >
            {steps > 0 && (
              <span
                className="inline-flex items-center gap-1"
                aria-label={checked + " of " + steps + " steps complete"}
              >
                <ListChecks className="size-4" />
                {checked}/{steps}
              </span>
            )}
            {p.comments.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="size-3.5" />
                {p.comments.length}
              </span>
            )}
            {p.links.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Paperclip className="size-3.5" />
                {p.links.length}
              </span>
            )}
            {idle && (
              <span className="inline-flex items-center gap-1 text-warning">
                <Clock3 className="size-3.5" />
                Idle 7d+
              </span>
            )}
            {due && (
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  overdue
                    ? "text-danger"
                    : due === "Today"
                      ? "text-accent"
                      : "text-zinc-300",
                )}
              >
                <CalendarDays className="size-3.5" />
                {due}
              </span>
            )}
          </span>
        )}
        {!compact && steps > 0 && (
          <span className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
            <span
              style={{ width: (checked * 100) / steps + "%" }}
              className={cn(
                "block h-full rounded-full",
                checked === steps ? "bg-success" : "bg-accent",
              )}
            />
          </span>
        )}
      </button>
      <label
        className={cn(
          "absolute right-0.5 grid size-11 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-800/60 focus-within:ring-2 focus-within:ring-accent",
          compact ? "top-1/2 -translate-y-1/2" : "top-0.5",
        )}
        title="Move task"
      >
        <ArrowRightLeft className="size-4" />
        <select
          disabled={busy}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          aria-label={"Move " + p.title}
          value={p.status}
          onChange={(e) => move(e.target.value as Status)}
        >
          {columns.map((col) => (
            <option key={col.id} value={col.id}>
              {col.title}
            </option>
          ))}
        </select>
      </label>
    </article>
  );
}
