"use client";

import {
  Check,
  ExternalLink,
  Pencil,
  RefreshCw,
  Trash2,
  Copy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ReadingItem } from "../types";
import { PRIORITY_ICONS, PRIORITY_STYLES, formatDate } from "../utils";
import { motion } from "framer-motion";
import { useState } from "react";

interface ReadingItemCardProps {
  item: ReadingItem;
  onToggleRead: (item: ReadingItem) => void;
  onEdit: (item: ReadingItem) => void;
  onDelete: (id: string) => void;
  isToggling: boolean;
  isDeleting: boolean;
}

const MAX_VISIBLE_TAGS = 4;

export function ReadingItemCard({
  item,
  onToggleRead,
  onEdit,
  onDelete,
  isToggling,
  isDeleting,
}: ReadingItemCardProps) {
  const [copied, setCopied] = useState(false);
  const PriorityIcon = PRIORITY_ICONS[item.payload.priority];
  const tags = item.payload.tags ?? [];
  const visibleTags = tags.slice(0, MAX_VISIBLE_TAGS);
  const remainingTagCount = Math.max(0, tags.length - visibleTags.length);

  const handleCopyUrl = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard.writeText(item.payload.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const actionButtonClass =
    "inline-flex min-h-11 min-w-11 lg:min-h-0 lg:min-w-0 items-center justify-center p-2 lg:p-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

  return (
    <motion.article
      layout
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      whileHover={{ y: -2 }}
      className={cn(
        "bg-zinc-900/40 backdrop-blur-md border border-zinc-800/50 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 transition-all hover:border-zinc-700/50 hover:shadow-2xl hover:shadow-black/40 group relative overflow-hidden",
        item.payload.is_read && "opacity-60",
      )}
    >
      <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={() => onToggleRead(item)}
          disabled={isToggling}
          className="-m-2.5 p-2.5 lg:m-0 lg:p-0 min-h-11 min-w-11 lg:min-h-6 lg:min-w-6 flex items-center justify-center shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50"
          aria-label={item.payload.is_read ? "Mark as unread" : "Mark as read"}
        >
          <span
            className={cn(
              "w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all",
              item.payload.is_read
                ? "border-success bg-success/15 text-success"
                : "border-zinc-600 hover:border-zinc-400",
            )}
          >
            {isToggling ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              item.payload.is_read && <Check className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-start justify-between gap-2 min-w-0">
            <p
              className={cn(
                "text-sm font-medium break-words sm:truncate min-w-0",
                item.payload.is_read
                  ? "text-zinc-500 line-through"
                  : "text-zinc-50",
              )}
            >
              {item.payload.title}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-zinc-500 flex-wrap min-w-0">
            <span
              className={cn(
                "text-xs px-1.5 py-0.5 rounded border font-medium inline-flex items-center gap-1 shrink-0 capitalize",
                PRIORITY_STYLES[item.payload.priority],
              )}
            >
              <PriorityIcon className="w-3 h-3" aria-hidden="true" />
              {item.payload.priority}
            </span>
            {item.payload.source_domain && (
              <span className="font-medium text-zinc-300 truncate max-w-full sm:max-w-xs">
                {item.payload.source_domain}
              </span>
            )}
            <span className="text-xs px-1.5 py-0.5 rounded border border-zinc-700 bg-zinc-800 text-zinc-400 capitalize shrink-0">
              {item.payload.type}
            </span>
            <span className="hidden sm:inline">•</span>
            <span className="shrink-0">
              Added {formatDate(item.created_at)}
            </span>
            {item.payload.read_at && item.payload.is_read && (
              <>
                <span className="hidden sm:inline">•</span>
                <span className="shrink-0">
                  Read {formatDate(item.payload.read_at)}
                </span>
              </>
            )}
          </div>

          {visibleTags.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              {visibleTags.map((tag) => (
                <span
                  key={tag}
                  className="text-xs px-1.5 py-0.5 rounded border border-accent/20 bg-accent/5 text-accent/80 max-w-full truncate"
                >
                  {tag}
                </span>
              ))}
              {remainingTagCount > 0 && (
                <span
                  title={tags.slice(MAX_VISIBLE_TAGS).join(", ")}
                  className="text-xs px-1.5 py-0.5 rounded border border-zinc-800 bg-zinc-900 text-zinc-400 tabular-nums"
                >
                  +{remainingTagCount}
                </span>
              )}
            </div>
          )}

          {item.payload.notes && (
            <p className="text-xs text-zinc-400 line-clamp-1 italic">
              &quot;{item.payload.notes}&quot;
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-1 border-t border-zinc-800/50 pt-2 sm:border-t-0 sm:pt-0 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity shrink-0">
        <button
          type="button"
          onClick={handleCopyUrl}
          className={cn(
            actionButtonClass,
            "text-zinc-400 hover:text-accent hover:bg-zinc-800 lg:text-zinc-500",
          )}
          title={copied ? "Copied!" : "Copy URL"}
          aria-label={
            copied
              ? `Copy link for ${item.payload.title} (copied)`
              : `Copy link for ${item.payload.title}`
          }
        >
          {copied ? (
            <Check className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-success" />
          ) : (
            <Copy className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={() => onEdit(item)}
          className={cn(
            actionButtonClass,
            "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 lg:text-zinc-500",
          )}
          aria-label={`Edit ${item.payload.title}`}
        >
          <Pencil className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
        </button>
        <a
          href={item.payload.url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            actionButtonClass,
            "text-zinc-300 hover:text-accent hover:bg-zinc-800 lg:text-zinc-500",
          )}
          aria-label={`Open ${item.payload.title}`}
        >
          <ExternalLink className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
        </a>
        <button
          type="button"
          onClick={() => onDelete(item._id)}
          disabled={isDeleting}
          className={cn(
            actionButtonClass,
            "text-zinc-400 hover:text-danger hover:bg-zinc-800 disabled:opacity-50 lg:text-zinc-500",
          )}
          aria-label={`Delete ${item.payload.title}`}
        >
          {isDeleting ? (
            <RefreshCw className="w-4 h-4 lg:w-3.5 lg:h-3.5 animate-spin" />
          ) : (
            <Trash2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
          )}
        </button>
      </div>
    </motion.article>
  );
}
