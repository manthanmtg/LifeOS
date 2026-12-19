"use client";

import { useRef } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Circle,
  CircleCheck,
  Copy,
  Ellipsis,
  FileText,
  GraduationCap,
  Headphones,
  NotebookPen,
  RefreshCw,
  Shuffle,
  Trash2,
  Video,
  Clock3,
  StickyNote,
} from "lucide-react";
import ActionMenu from "@/components/ui/ActionMenu";
import { cn } from "@/lib/utils";
import type { ReadingItem } from "../types";
import { extractDomain, formatDate, parseIsoDate, webLink } from "../utils";

interface ReadingItemCardProps {
  item: ReadingItem;
  onToggleRead: (item: ReadingItem) => void;
  onEdit: (item: ReadingItem) => void;
  onDelete: (id: string) => void;
  isToggling: boolean;
  isDeleting: boolean;
  locked?: boolean;
  next?: boolean;
  compact?: boolean;
  selected?: boolean;
  snoozed?: boolean;
  onSuggest?: () => void;
  onSnooze?: () => void;
  onNotify: (text: string, error?: boolean) => void;
}

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});
export const menuItem =
  "flex w-full min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-zinc-800 disabled:opacity-50 [&_svg]:size-4";

export function ReadingItemCard({
  item,
  onToggleRead,
  onEdit,
  onDelete,
  isToggling,
  isDeleting,
  locked,
  next,
  compact,
  selected,
  snoozed,
  onSuggest,
  onSnooze,
  onNotify,
}: ReadingItemCardProps) {
  const p = item.payload;
  const Icon =
    p.type === "video"
      ? Video
      : p.type === "podcast"
        ? Headphones
        : p.type === "course"
          ? GraduationCap
          : p.type === "paper"
            ? BookOpen
            : FileText;
  const link = webLink(p.url);
  const date = p.is_read && p.read_at ? p.read_at : item.created_at;
  const stamp = parseIsoDate(date);
  const tags = p.tags ?? [];
  const start = useRef<{ x: number; y: number } | null>(null);
  const pending = isToggling || isDeleting;
  const busy = locked || pending;
  async function copy() {
    try {
      await navigator.clipboard.writeText(p.url);
      onNotify("Link copied");
    } catch {
      onNotify("Couldn’t copy the link. Open details to copy the URL.", true);
    }
  }

  return (
    <article
      onTouchStart={(event) => {
        const touch = event.touches[0];
        start.current =
          event.touches.length === 1 &&
          !(event.target as Element).closest("button")
            ? { x: touch.clientX, y: touch.clientY }
            : null;
      }}
      onTouchCancel={() => {
        start.current = null;
      }}
      onTouchEnd={(event) => {
        const origin = start.current;
        start.current = null;
        if (!origin || busy || event.touches.length) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - origin.x;
        if (Math.abs(dx) < 80 || Math.abs(touch.clientY - origin.y) > 32)
          return;
        if (dx > 0) onToggleRead(item);
        else onEdit(item);
      }}
      className={cn(
        "flex items-start gap-x-1 rounded-xl px-0 transition-colors @min-[36rem]:items-center @min-[36rem]:gap-x-3 @min-[36rem]:px-2",
        compact ? "py-1" : "py-3",
        selected ? "bg-accent/10" : "hover:bg-zinc-800/35",
        next &&
          "border border-accent/25 bg-accent/[0.085] py-4 hover:bg-accent/10",
      )}
    >
      <button
        type="button"
        data-read-toggle
        disabled={busy}
        aria-label={p.is_read ? "Mark as unread" : "Mark as read"}
        onClick={() => onToggleRead(item)}
        className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full text-zinc-500 hover:bg-accent/10 hover:text-accent disabled:opacity-50"
      >
        {pending ? (
          <RefreshCw className="size-4 animate-spin" />
        ) : p.is_read ? (
          <CircleCheck className="size-5 text-success" />
        ) : (
          <Circle className="size-5 stroke-[1.6]" />
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2 @min-[36rem]:flex-row @min-[36rem]:items-center @min-[36rem]:gap-5">
        <a
          data-reading-link
          href={link?.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={"Open " + p.title}
          className="group flex min-h-11 min-w-11 max-w-full flex-1 scroll-mt-44 flex-col justify-center rounded-md [overflow-wrap:anywhere] @min-[36rem]:min-w-0"
        >
          {next && (
            <span className="mb-1.5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-[color-mix(in_srgb,var(--accent)_68%,var(--zinc-50))]">
              <BookOpen className="size-4" />
              Up next {p.priority === "high" && " · High priority"}
            </span>
          )}
          <span
            className={cn(
              "text-pretty font-semibold leading-snug tracking-[-0.015em] group-hover:underline group-hover:decoration-accent group-hover:underline-offset-4",
              p.is_read ? "text-zinc-300" : "text-zinc-50",
              next
                ? "text-lg @min-[36rem]:text-xl"
                : compact
                  ? "text-sm"
                  : "text-[15px] @min-[36rem]:text-base",
            )}
          >
            {p.title}
            {!next && link && (
              <span aria-hidden="true" className="whitespace-nowrap">
                {"\u2060"}
                <ArrowUpRight className="ml-1 inline size-3.5 text-zinc-500 group-hover:text-accent" />
              </span>
            )}
          </span>
          <span className="mt-1 flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-5 text-zinc-400 @min-[36rem]:text-[13px]">
            <Icon className="size-3.5 shrink-0" />
            <span className="max-w-[calc(100%-1.5rem)] truncate">
              {p.source_domain || extractDomain(p.url)}
            </span>
            <span aria-hidden>·</span>
            <span className="capitalize">{p.type.replace(/[-_]/g, " ")}</span>
            {!next && p.priority === "high" && !p.is_read && (
              <span className="font-medium text-zinc-200">· High priority</span>
            )}
            {snoozed && (
              <Clock3
                aria-label="Snoozed until tomorrow"
                className="size-3.5"
              />
            )}
            {tags.length > 0 && (
              <>
                <span aria-hidden className="max-[360px]:hidden">
                  ·
                </span>
                <span className="max-w-32 truncate font-medium text-[color-mix(in_srgb,var(--accent)_68%,var(--zinc-50))]">
                  {tags[0]}
                </span>
                {tags.length > 1 && (
                  <span title={tags.slice(1).join(", ")}>
                    +{tags.length - 1}
                  </span>
                )}
              </>
            )}
            {p.notes && (
              <StickyNote className="size-3.5" aria-label="Has notes" />
            )}
          </span>
          {p.notes && !compact && (
            <span className="mt-1 line-clamp-1 text-sm text-zinc-400">
              {p.notes}
            </span>
          )}
        </a>
        {next && link ? (
          <a
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-accent/30 bg-[var(--surface)] px-4 text-sm font-semibold text-zinc-100 transition-colors hover:border-accent"
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            Read next <ArrowUpRight className="size-4 text-accent" />
          </a>
        ) : (
          stamp !== null && (
            <time
              dateTime={date}
              title={
                (p.read_at && p.is_read ? "Read " : "Saved ") + formatDate(date)
              }
              className="hidden shrink-0 text-[13px] tabular-nums text-zinc-400 @min-[36rem]:block"
            >
              {shortDate.format(stamp)}
            </time>
          )
        )}
      </div>
      <ActionMenu icon={Ellipsis} label={"Actions for " + p.title}>
        <button
          onClick={() => onEdit(item)}
          disabled={busy}
          className={menuItem}
        >
          <NotebookPen />
          Details & edit
        </button>
        <button onClick={copy} className={menuItem}>
          <Copy />
          Copy link
        </button>
        {onSuggest && (
          <button onClick={onSuggest} className={menuItem}>
            <Shuffle />
            Suggest another
          </button>
        )}
        {onSnooze && (
          <button onClick={onSnooze} className={menuItem}>
            <Clock3 />
            {snoozed ? "Resume suggestions" : "Snooze for today"}
          </button>
        )}
        <button
          onClick={() => onDelete(item._id)}
          disabled={busy}
          className={cn(menuItem, "text-danger")}
        >
          <Trash2 />
          Delete
        </button>
      </ActionMenu>
    </article>
  );
}
