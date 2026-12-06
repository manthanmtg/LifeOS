"use client";

import {
  Archive,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FolderInput,
  Pencil,
  PiggyBank,
  Store,
  Tag,
  Trash2,
  UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatWishlistMoney } from "../helpers";
import {
  PRIORITY_LABELS,
  PRIORITY_STYLES,
  STATUS_LABELS,
  STATUS_STYLES,
  type WishlistItem,
  type WishlistList,
  type WishlistSettings,
} from "../types";

interface WishlistCardProps {
  item: WishlistItem;
  lists: WishlistList[];
  listTitle?: string;
  showListBadge: boolean;
  settings: WishlistSettings;
  isBusy: boolean;
  onEdit: (item: WishlistItem) => void;
  onDelete: (id: string) => void;
  onStatusChange: (
    item: WishlistItem,
    nextStatus: WishlistItem["payload"]["status"],
  ) => void;
  onMoveToList: (item: WishlistItem, nextListId: string | undefined) => void;
}

export default function WishlistCard({
  item,
  lists,
  listTitle,
  showListBadge,
  settings,
  isBusy,
  onEdit,
  onDelete,
  onStatusChange,
  onMoveToList,
}: WishlistCardProps) {
  const p = item.payload;
  const currency = p.currency || settings.defaultCurrency;
  const isAtTarget =
    typeof p.price === "number" &&
    typeof p.target_price === "number" &&
    p.price <= p.target_price;

  return (
    <article
      data-testid={`wishlist-card-${item._id}`}
      className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-col justify-between gap-4 hover:border-zinc-700 transition-colors"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border",
                  PRIORITY_STYLES[p.priority],
                )}
              >
                {PRIORITY_LABELS[p.priority]}
              </span>
              <span
                className={cn(
                  "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border",
                  STATUS_STYLES[p.status],
                )}
              >
                {STATUS_LABELS[p.status]}
              </span>
              {showListBadge && listTitle && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border border-zinc-700/70 bg-zinc-800/70 text-zinc-300">
                  {listTitle}
                </span>
              )}
            </div>

            <h3 className="text-base font-semibold text-zinc-50 leading-snug break-words">
              {p.title}
            </h3>
          </div>

          {typeof p.price === "number" && (
            <div className="text-right shrink-0">
              <p className="text-base font-bold text-zinc-50">
                {formatWishlistMoney(p.price, currency, settings.numberFormat)}
              </p>
              {typeof p.target_price === "number" && (
                <p
                  className={cn(
                    "text-xs font-medium",
                    isAtTarget ? "text-success" : "text-zinc-400",
                  )}
                >
                  Target{" "}
                  {formatWishlistMoney(
                    p.target_price,
                    currency,
                    settings.numberFormat,
                  )}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Tag className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
            {p.category}
          </span>
          {p.store && (
            <span className="inline-flex items-center gap-1">
              <Store className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
              {p.store}
            </span>
          )}
          {p.recipient && (
            <span className="inline-flex items-center gap-1">
              <UserRound
                className="w-3.5 h-3.5 text-zinc-500"
                aria-hidden="true"
              />
              For {p.recipient}
            </span>
          )}
          {p.target_date && (
            <span className="inline-flex items-center gap-1">
              <Calendar
                className="w-3.5 h-3.5 text-zinc-500"
                aria-hidden="true"
              />
              {p.target_date}
            </span>
          )}
        </div>

        {p.notes && (
          <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
            {p.notes}
          </p>
        )}

        {p.tags && p.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {p.tags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-md bg-zinc-800/80 text-xs text-zinc-400"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {p.status !== "purchased" ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onStatusChange(item, "purchased")}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-success/10 text-success border border-success/25 hover:bg-success/20 transition-colors disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Purchased
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onStatusChange(item, "wanted")}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-accent/10 text-accent border border-accent/25 hover:bg-accent/20 transition-colors disabled:opacity-50"
            >
              Restore
            </button>
          )}

          {p.status === "wanted" && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onStatusChange(item, "saved")}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-800/70 text-zinc-300 border border-zinc-700/70 hover:bg-zinc-800 transition-colors disabled:opacity-50"
            >
              <PiggyBank className="w-3.5 h-3.5" aria-hidden="true" />
              Saving
            </button>
          )}

          {p.status !== "archived" && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onStatusChange(item, "archived")}
              aria-label={`Archive ${p.title}`}
              className="inline-flex items-center gap-1 p-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors disabled:opacity-50"
            >
              <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          {lists.length > 0 && (
            <label className="inline-flex items-center gap-1 text-xs text-zinc-400">
              <FolderInput
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              />
              <select
                value={p.list_id ?? ""}
                disabled={isBusy}
                onChange={(e) =>
                  onMoveToList(item, e.target.value || undefined)
                }
                aria-label={`Move ${p.title} to list`}
                className="max-w-[120px] rounded-md border border-zinc-800 bg-zinc-950/70 px-1.5 py-1 text-xs text-zinc-300 focus:outline-none focus:border-accent"
              >
                <option value="">Unassigned</option>
                {lists.map((list) => (
                  <option key={list._id} value={list._id}>
                    {list.payload.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="flex items-center gap-1">
          {p.url && (
            <a
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open link for ${p.title}`}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-accent hover:bg-zinc-800 transition-colors"
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onEdit(item)}
            aria-label={`Edit ${p.title}`}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors disabled:opacity-50"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onDelete(item._id)}
            aria-label={`Delete ${p.title}`}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-danger hover:bg-danger/10 transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
