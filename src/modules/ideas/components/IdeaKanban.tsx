"use client";
import { createPortal } from "react-dom";
import { useDroppable } from "@dnd-kit/core";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Archive,
  ArrowRightLeft,
  Check,
  Compass,
  Flag,
  GripVertical,
  Lightbulb,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  IDEA_STATUS_LABELS,
  type IdeaRecord,
  type IdeaBoardStatus,
} from "../shared";
import { button, colors, panel } from "../ui";

const date = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const icons = { raw: Lightbulb, exploring: Compass, archived: Archive };
export type Actions = {
  open: (idea: IdeaRecord) => void;
  edit: (idea: IdeaRecord) => void;
  move: (idea: IdeaRecord, status: IdeaBoardStatus) => void;
  busy: boolean;
};
export function CardBody({
  idea,
  actions,
  compact = false,
  handle,
}: {
  idea: IdeaRecord;
  actions: Actions;
  compact?: boolean;
  handle?: React.ReactNode;
}) {
  const p = idea.payload;
  const archived = p.status === "archived";
  return (
    <>
      <div
        className={cn(
          "flex items-center gap-2 px-3",
          compact && "@2xl:w-44 @2xl:shrink-0",
        )}
      >
        {handle}
        <span className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-zinc-300">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ background: colors[p.status] }}
          />
          <span className="truncate">
            {p.category || IDEA_STATUS_LABELS[p.status]}
          </span>
        </span>
        {!compact && (
          <span className="shrink-0 text-xs text-zinc-400">
            {date.format(new Date(idea.created_at))}
          </span>
        )}
      </div>
      <button
        className={cn(
          "block w-full min-w-0 px-4 pb-3 pt-1 text-left focus-visible:-outline-offset-2",
          compact && "@2xl:flex-1 @2xl:py-2",
        )}
        aria-label={"Open details for " + p.title}
        onClick={() => actions.open(idea)}
      >
        <span className="block text-base font-semibold leading-snug tracking-tight [overflow-wrap:anywhere]">
          {p.title}
        </span>
        {p.description && (
          <span
            className={cn(
              "mt-1.5 block text-sm leading-relaxed text-zinc-400 [overflow-wrap:anywhere]",
              compact ? "line-clamp-1" : "line-clamp-3",
            )}
          >
            {p.description}
          </span>
        )}
        {!compact && p.tags.length > 0 && (
          <span className="mt-3 flex min-w-0 gap-2 text-xs text-zinc-400">
            {p.tags.slice(0, 2).map((t, i) => (
              <span
                className="truncate rounded-md bg-zinc-800/60 px-2 py-1"
                key={i}
              >
                #{t}
              </span>
            ))}
            {p.tags.length > 2 && (
              <span className="self-center">+{p.tags.length - 2}</span>
            )}
          </span>
        )}
      </button>
      <div
        className={cn(
          "mx-3 flex items-center gap-1 border-t border-zinc-800",
          compact && "@2xl:w-64 @2xl:shrink-0 @2xl:border-0",
        )}
      >
        <span className="mr-auto inline-flex min-w-0 items-center gap-1.5 text-xs font-medium capitalize text-zinc-300">
          {p.promoted_to_portfolio ? (
            <>
              <Check className="size-4 text-success" />
              Portfolio
            </>
          ) : (
            <>
              <Flag
                className={cn(
                  "size-3.5",
                  !archived &&
                    p.priority === "high" &&
                    "fill-current text-danger",
                  !archived && p.priority === "medium" && "text-warning",
                )}
              />
              {p.priority}
            </>
          )}
        </span>
        <label
          title="Change status"
          className={cn(
            button,
            "relative min-w-0 gap-1 px-2 text-xs focus-within:ring-2 focus-within:ring-accent",
          )}
        >
          <ArrowRightLeft className="size-3.5" />
          {IDEA_STATUS_LABELS[p.status]}
          <select
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            disabled={actions.busy}
            aria-label={"Move " + p.title}
            value={p.status}
            onChange={(e) =>
              actions.move(idea, e.target.value as IdeaBoardStatus)
            }
          >
            {Object.entries(IDEA_STATUS_LABELS).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={actions.busy}
          className={cn(button, "px-1")}
          aria-label={"Edit " + p.title}
          title="Edit idea"
          onClick={() => actions.edit(idea)}
        >
          <Pencil className="size-4 text-zinc-400" />
        </button>
      </div>
    </>
  );
}
export function SortableIdeaCard({
  idea,
  actions,
  draggable,
}: {
  idea: IdeaRecord;
  actions: Actions;
  draggable: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: idea._id, disabled: !draggable || actions.busy });
  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        panel,
        "min-w-0 overflow-hidden hover:border-accent/45",
        isDragging && "opacity-30",
        !draggable && "pt-4",
      )}
    >
      <CardBody
        idea={idea}
        actions={actions}
        handle={
          draggable && (
            <button
              {...attributes}
              {...listeners}
              ref={setActivatorNodeRef}
              aria-label={"Reorder idea " + idea.payload.title}
              className={cn(
                button,
                "-ml-3 -mr-3 touch-none cursor-grab px-1 text-zinc-400 active:cursor-grabbing",
              )}
            >
              <GripVertical className="size-4" />
            </button>
          )
        }
      />
    </article>
  );
}
export function DroppableColumn({
  id,
  count,
  children,
  add,
}: {
  id: IdeaBoardStatus;
  count: number;
  children: React.ReactNode;
  add: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const Icon = icons[id];
  return (
    <section
      ref={setNodeRef}
      aria-label={IDEA_STATUS_LABELS[id] + " ideas"}
      className={cn(
        "min-w-0 space-y-2 rounded-2xl bg-zinc-800/35 p-2",
        isOver && "ring-2 ring-accent/60",
      )}
    >
      <header className="flex items-center gap-2 pl-2">
        <Icon className="size-4" style={{ color: colors[id] }} />
        <h2 className="font-semibold tracking-tight">
          {IDEA_STATUS_LABELS[id]}
        </h2>
        <span className="text-sm text-zinc-400">{count}</span>
        <button
          aria-label={"Add to " + IDEA_STATUS_LABELS[id]}
          onClick={add}
          className={cn(button, "ml-auto px-1")}
        >
          <Plus className="size-4" />
        </button>
      </header>
      {children}
      {!count && (
        <button
          className="min-h-24 w-full rounded-xl border border-dashed border-zinc-700 text-sm text-zinc-400 hover:border-accent"
          onClick={add}
        >
          Add an idea
        </button>
      )}
    </section>
  );
}
export function DeleteZone({ isDragging }: { isDragging: boolean }) {
  const { setNodeRef, isOver } = useDroppable({
    id: "delete",
    disabled: !isDragging,
  });
  return isDragging
    ? createPortal(
        <div
          ref={setNodeRef}
          className={cn(
            panel,
            "fixed bottom-5 left-1/2 z-[1100] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap border-danger px-6 py-4 text-danger",
            isOver && "ring-2 ring-danger",
          )}
        >
          <Trash2 className="size-4" />
          Drop to delete
        </div>,
        document.body,
      )
    : null;
}
export function DragPreviewCard({ idea }: { idea: IdeaRecord }) {
  return (
    <div
      className={cn(
        panel,
        "p-4 font-semibold text-zinc-50 shadow-lg [overflow-wrap:anywhere]",
      )}
    >
      {idea.payload.title}
    </div>
  );
}
