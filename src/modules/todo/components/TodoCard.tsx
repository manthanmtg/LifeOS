"use client";
import { memo } from "react";
import { Check, Pencil, Trash2, CalendarDays, Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import { taskDay, dateLabel, priorities, todayKey } from "../tasks";
import type { TodoDocument } from "../types";
interface Props {
  todo: TodoDocument;
  onToggle: (t: TodoDocument) => void;
  onEdit: (t: TodoDocument) => void;
  onDelete: (id: string) => void;
  viewMode?: "grid" | "list";
  today?: string;
  busy?: boolean;
}
const action =
  "grid min-h-11 min-w-11 place-items-center rounded-xl text-zinc-400 opacity-100 hover:bg-zinc-800/60 hover:text-zinc-50 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 [@media(hover:none)]:opacity-100";
function TodoCard({
  todo,
  onToggle,
  onEdit,
  onDelete,
  viewMode = "list",
  today = todayKey(),
  busy,
}: Props) {
  const p = todo.payload;
  const grid = viewMode === "grid";
  const due = taskDay(p.due_date);
  const level = p.priority ?? "medium";
  const done = p.completed;
  const completed =
    done && p.completed_at
      ? new Date(p.completed_at).toLocaleDateString("sv-SE")
      : undefined;
  return (
    <article
      className={cn(
        "group grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-y-1 bg-(--surface) px-2 py-2.5 transition-colors hover:bg-zinc-800/15 sm:px-3",
        grid
          ? "grid-rows-[1fr_auto] rounded-2xl border border-zinc-800 p-3 shadow-sm"
          : "@3xl:grid-cols-[auto_minmax(0,1fr)_auto_auto] @3xl:items-center",
      )}
    >
      <button
        aria-label={
          done ? "Reopen " + p.title : "Mark " + p.title + " as complete"
        }
        aria-pressed={done}
        title={done ? "Reopen task" : "Mark as complete"}
        className="grid size-11 place-items-center rounded-xl"
        disabled={busy}
        onClick={() => onToggle(todo)}
      >
        <span
          className={cn(
            "grid size-5 place-items-center rounded-full border-2",
            done
              ? "border-success bg-success/15"
              : "border-zinc-500 hover:border-accent",
          )}
        >
          {done && <Check strokeWidth={3} className="size-3.5" />}
        </span>
      </button>
      <button
        onClick={() => onEdit(todo)}
        className={cn(
          "min-h-11 min-w-0 rounded-lg py-1 pr-2 text-left",
          grid && "col-span-2",
        )}
        disabled={busy}
      >
        <span
          className={cn(
            "block text-sm font-semibold [overflow-wrap:anywhere]",
            done ? "text-zinc-400 line-through" : "text-zinc-50",
          )}
        >
          {p.title}
        </span>
        {p.notes && (
          <span
            className={cn(
              "mt-1 text-sm text-zinc-400 [overflow-wrap:anywhere]",
              grid ? "line-clamp-4" : "line-clamp-2",
            )}
          >
            {p.notes}
          </span>
        )}
      </button>
      <div
        className={cn(
          "col-span-2 col-start-2 row-start-2 flex flex-wrap items-center gap-2 text-xs font-medium",
          grid && "col-start-1 row-start-2 ml-1 self-center",
          !grid &&
            "@3xl:col-span-1 @3xl:col-start-3 @3xl:row-start-1 @3xl:mr-2 @3xl:flex-nowrap @3xl:gap-5",
        )}
      >
        {done ? (
          <span className="text-zinc-400">
            {completed ? "Done · " + dateLabel(completed, today) : "Done"}
          </span>
        ) : (
          <>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5",
                due && due < today
                  ? "bg-danger/10"
                  : due === today
                    ? "bg-accent/10"
                    : "text-zinc-400",
              )}
            >
              <CalendarDays
                className={cn(
                  "size-3.5",
                  due && due < today
                    ? "text-danger"
                    : due === today && "text-accent",
                )}
              />
              {due && due < today && "Overdue · "}
              {due ? dateLabel(due, today) : "No date"}
            </span>
            <span className="inline-flex min-w-20 items-center gap-1.5 text-zinc-300">
              <Flag
                className={cn(
                  "size-3.5",
                  level === "high"
                    ? "fill-danger/20 text-danger"
                    : level === "medium"
                      ? "text-warning"
                      : "text-zinc-400",
                )}
              />
              {priorities[level]}
            </span>
          </>
        )}
      </div>
      <div
        className={cn(
          "col-start-[-2] flex",
          grid ? "row-start-2 self-center" : "row-start-1",
        )}
      >
        <button
          onClick={() => onEdit(todo)}
          disabled={busy}
          aria-label={"Edit " + p.title}
          title="Edit task"
          className={action}
        >
          <Pencil className="size-4" />
        </button>
        <button
          onClick={() => onDelete(todo._id)}
          disabled={busy}
          aria-label={"Delete " + p.title}
          title="Delete task"
          className={cn(action, "hover:bg-danger/10 hover:text-danger")}
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </article>
  );
}
export default memo(TodoCard);
