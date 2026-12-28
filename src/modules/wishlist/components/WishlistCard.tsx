"use client";

import {
  Archive,
  Bell,
  Check,
  CircleCheck,
  Ellipsis,
  ExternalLink,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { formatWishlistMoney } from "../helpers";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  type WishlistItem,
  type WishlistSettings,
  type WishlistStatus,
} from "../types";
import { WishImage } from "./WishlistFolder";

interface CardProps {
  item: WishlistItem;
  settings: WishlistSettings;
  listTitle?: string;
  rows: boolean;
  showStatus: boolean;
  onOpen: (actions: boolean) => void;
}

function Price({
  item,
  settings,
}: {
  item: WishlistItem;
  settings: WishlistSettings;
}) {
  const p = item.payload;
  const amount =
    p.status === "purchased" ? (p.purchased_price ?? p.price) : p.price;
  if (amount === undefined) return null;
  return (
    <span className="font-bold text-zinc-50 sm:text-lg">
      {formatWishlistMoney(amount, p.currency, settings.numberFormat)}
    </span>
  );
}

export default function WishlistCard({
  item,
  settings,
  listTitle,
  rows,
  showStatus,
  onOpen,
}: CardProps) {
  const p = item.payload;
  const deal =
    p.status === "wanted" &&
    p.price !== undefined &&
    p.target_price !== undefined &&
    p.price <= p.target_price;
  const subtitle = [
    listTitle,
    p.store,
    showStatus ? STATUS_LABELS[p.status] : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <article
      data-testid={"wishlist-card-" + item._id}
      className="relative min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900 shadow-sm transition-shadow hover:shadow-md"
    >
      <button
        onClick={() => onOpen(false)}
        className={cn(
          "w-full rounded-2xl p-1.5 text-left",
          rows && "flex items-center gap-2 pr-12",
        )}
      >
        <span
          className={cn(
            "grid place-items-center overflow-hidden rounded-xl bg-zinc-800/50",
            rows
              ? "size-20 shrink-0 sm:size-24"
              : "aspect-[4/3] w-full max-h-56",
          )}
        >
          <WishImage item={item} />
        </span>
        <span
          className={cn(
            "block min-w-0 space-y-1 [overflow-wrap:anywhere]",
            rows ? "py-2" : "p-2 sm:p-3",
          )}
        >
          {subtitle && (
            <span className="block text-xs text-zinc-400">{subtitle}</span>
          )}
          <span className="line-clamp-3 text-sm font-semibold leading-snug text-zinc-50 sm:text-base">
            {p.title}
          </span>
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <Price item={item} settings={settings} />
            {p.reminder_date && p.status === "wanted" && (
              <Bell aria-label="Reminder" className="size-4 text-accent" />
            )}
            {deal && (
              <span className="inline-flex items-center gap-1 rounded-md bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
                <Check className="size-3 shrink-0" aria-hidden="true" />
                Target met
              </span>
            )}
            {(p.priority === "must_have" || p.priority === "high") && (
              <span className="text-xs font-semibold text-warning">
                {PRIORITY_LABELS[p.priority]}
              </span>
            )}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={() => onOpen(true)}
        aria-label={"Actions for " + p.title}
        className={cn(
          "absolute right-1 grid size-11 place-items-center rounded-full text-zinc-200 hover:bg-zinc-950",
          rows ? "top-1/2 -translate-y-1/2" : "top-1 bg-zinc-950/85",
        )}
      >
        <Ellipsis className="size-5" />
      </button>
    </article>
  );
}

interface DetailProps {
  item: WishlistItem;
  actions: boolean;
  settings: WishlistSettings;
  listTitle: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRemind: () => void;
  onStatusChange: (status: WishlistStatus) => void;
  busy: boolean;
}

export function WishDetail({
  item,
  actions,
  settings,
  listTitle,
  onClose,
  onEdit,
  onDelete,
  onRemind,
  onStatusChange,
  busy,
}: DetailProps) {
  const p = item.payload;
  const wanted = p.status === "wanted";
  const row =
    "flex w-full items-center gap-3 rounded-xl px-3 min-h-11 text-sm font-medium hover:bg-zinc-800 disabled:opacity-50";
  return (
    <Dialog
      isOpen
      onClose={onClose}
      aria-label="Wish details"
      containerClassName={cn(
        "max-sm:items-end max-sm:p-0",
        !actions && "lg:justify-end lg:p-0",
      )}
      className={cn(
        "max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 [overflow-wrap:anywhere]",
        actions
          ? "max-sm:rounded-b-none"
          : "max-sm:max-h-dvh max-sm:h-dvh max-sm:rounded-none lg:max-h-dvh lg:h-dvh lg:max-w-md lg:rounded-r-none",
      )}
    >
      <div className="flex items-center justify-between gap-3 text-sm text-zinc-400">
        {listTitle}
        <button
          className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-zinc-800"
          aria-label="Close wish"
          onClick={onClose}
        >
          <X className="size-5" />
        </button>
      </div>
      {!actions && (
        <div className="grid h-48 place-items-center overflow-hidden rounded-2xl bg-zinc-900 sm:h-56">
          <WishImage item={item} />
        </div>
      )}
      <h2 className="text-xl font-bold tracking-tight">{p.title}</h2>
      {!actions && (
        <div className="space-y-2 text-sm text-zinc-400">
          <p>
            {[
              p.store,
              p.category,
              PRIORITY_LABELS[p.priority] + " priority",
              STATUS_LABELS[p.status],
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p>
            <Price item={item} settings={settings} />{" "}
            {p.target_price !== undefined && (
              <span>
                Target{" "}
                {formatWishlistMoney(
                  p.target_price,
                  p.currency,
                  settings.numberFormat,
                )}
              </span>
            )}
          </p>
          {p.target_date && <p>Target date · {p.target_date}</p>}
          {p.recipient && <p>For {p.recipient}</p>}
          {p.status === "purchased" && p.purchased_at && (
            <p>Purchased · {p.purchased_at.slice(0, 10)}</p>
          )}
          {p.notes && (
            <p className="whitespace-pre-wrap text-zinc-200">{p.notes}</p>
          )}
          {p.tags?.length > 0 && (
            <p>{p.tags.map((tag) => "#" + tag).join(" ")}</p>
          )}
        </div>
      )}
      <div className="space-y-1 [&_svg]:size-4">
        {p.url && /^https?:\/\//i.test(p.url) && (
          <a
            href={p.url}
            rel="noopener noreferrer"
            target="_blank"
            className={cn(row, "text-accent")}
          >
            <ExternalLink />
            Visit store
          </a>
        )}
        <button
          disabled={busy}
          onClick={() => onStatusChange(wanted ? "purchased" : "wanted")}
          className={cn(
            row,
            "justify-center bg-accent text-zinc-950 hover:bg-accent-hover",
          )}
        >
          <CircleCheck />
          {wanted ? "Mark as purchased" : "Move to wanted"}
        </button>
        {wanted && (
          <button disabled={busy} className={row} onClick={onRemind}>
            <Bell />
            {p.reminder_date ? "Reminder · " + p.reminder_date : "Remind me"}
          </button>
        )}
        <button disabled={busy} className={row} onClick={onEdit}>
          <Pencil />
          Edit or move wish
        </button>
        {p.status !== "archived" && (
          <button
            disabled={busy}
            className={row}
            onClick={() => onStatusChange("archived")}
          >
            <Archive />
            Archive
          </button>
        )}
        <button
          disabled={busy}
          className={cn(row, "text-danger")}
          onClick={onDelete}
        >
          <Trash2 />
          Delete wish
        </button>
      </div>
    </Dialog>
  );
}
