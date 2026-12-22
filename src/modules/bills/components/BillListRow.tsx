"use client";

import {
  FileText,
  ImageIcon,
  Receipt,
  Folder,
  Paperclip,
  Edit3,
  FolderInput,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatAmount, formatDate } from "../helpers";
import type { Bill, BillFolder } from "../types";
import ContextMenu from "./ContextMenu";

interface BillListRowProps {
  bill: Bill;
  folder?: BillFolder;
  onClick: () => void;
  onEdit: (bill: Bill) => void;
  onMove: () => void;
  grid?: boolean;
  loading?: boolean;
}

export const columns =
  "grid-cols-[minmax(0,1fr)_minmax(5rem,19%)_7rem_minmax(5rem,16%)]";

export default function BillListRow({
  bill,
  folder,
  onClick,
  onEdit,
  onMove,
  grid,
  loading,
}: BillListRowProps) {
  const {
    name,
    attachments = [],
    amount,
    currency,
    bill_date,
    tags,
  } = bill.payload;
  const file = attachments[0];
  const pdf = file?.content_type === "application/pdf";
  const Icon = !file ? Receipt : pdf ? FileText : ImageIcon;
  const date = formatDate(bill_date);
  const price = amount != null ? formatAmount(amount, currency) : "—";
  const metadata = (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-zinc-400">
      {file && (
        <span
          className="flex shrink-0 items-center gap-1"
          aria-label={`${attachments.length} attachment${attachments.length === 1 ? "" : "s"}`}
        >
          <Paperclip size={12} />
          {attachments.length}
          <span aria-hidden className="ml-0.5 h-3 border-l border-zinc-700" />
        </span>
      )}
      <span className="truncate">
        {!grid && folder && (
          <span className="@xl:hidden">{folder.payload.name} · </span>
        )}
        {tags?.length
          ? tags.map((t) => "#" + t).join("  ")
          : (file?.filename ?? "No files")}
      </span>
    </span>
  );
  return (
    <li
      className={cn(
        "flex items-center gap-1 transition-colors hover:bg-accent/5",
        grid
          ? "relative rounded-xl border border-zinc-800 hover:border-accent/50"
          : "px-3 @xl:pl-5 @xl:pr-2.5",
      )}
    >
      <button
        type="button"
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("billId", bill._id);
          e.dataTransfer.effectAllowed = "move";
        }}
        aria-label={`View details for ${name}`}
        aria-describedby={`bill-summary-${bill._id}`}
        aria-busy={loading}
        data-bill-trigger-id={bill._id}
        onClick={onClick}
        className={cn(
          "min-w-0 flex-1 rounded-lg text-left",
          grid
            ? "self-stretch grid grid-rows-[1fr_auto_auto] gap-3 p-4"
            : `flex items-center justify-between gap-2 py-3 @xl:grid @xl:gap-3 ${columns}`,
        )}
      >
        <span
          className={cn(
            "flex items-center gap-3 min-w-0",
            grid && "pr-7 self-start",
          )}
        >
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-xl",
              pdf
                ? "bg-danger/10 text-danger"
                : file
                  ? "bg-accent/10 text-accent"
                  : "bg-zinc-800 text-zinc-400",
              loading && "animate-pulse",
            )}
          >
            <Icon size={20} strokeWidth={1.7} />
          </span>
          <span className="min-w-0 space-y-1">
            <span
              title={name}
              className="line-clamp-2 wrap-anywhere text-sm font-semibold text-zinc-100"
            >
              {name}
            </span>
            {loading ? (
              <span
                role="status"
                className="block h-4 w-20 animate-pulse rounded bg-zinc-800"
              >
                <span className="sr-only">Opening bill</span>
              </span>
            ) : (
              metadata
            )}
          </span>
        </span>
        <span
          className={cn(
            "items-center gap-1.5 text-[13px] text-zinc-400",
            grid ? "flex" : "hidden @xl:flex",
          )}
        >
          <Folder size={14} className="shrink-0" />
          <span className="truncate">{folder?.payload.name ?? "Unfiled"}</span>
        </span>
        {!grid && (
          <span className="hidden @xl:block text-[13px] text-zinc-300">
            {date}
          </span>
        )}
        <span
          className={cn(
            "flex text-right items-end gap-1",
            grid
              ? "items-center justify-between border-t border-zinc-800 pt-3"
              : "flex-col-reverse max-w-[42%] @xl:max-w-none",
          )}
        >
          <span
            className={cn(
              "text-xs text-zinc-400 whitespace-nowrap",
              !grid && "@xl:hidden",
            )}
          >
            {date}
          </span>
          <span
            className={cn(
              "font-semibold tabular-nums text-sm wrap-anywhere",
              amount == null ? "text-zinc-500" : "text-zinc-100",
              grid && "text-base",
            )}
          >
            {price}
          </span>
        </span>
        <span className="sr-only" id={`bill-summary-${bill._id}`}>
          {date}, {folder?.payload.name ?? "Unfiled"},{" "}
          {amount == null ? "no amount" : price}, {attachments.length}{" "}
          {attachments.length === 1 ? "file" : "files"}
        </span>
      </button>
      <div className={grid ? "absolute top-2 right-1" : undefined}>
        <ContextMenu
          name={name}
          items={[
            {
              label: "Edit",
              icon: <Edit3 size={16} />,
              onClick: () => onEdit(bill),
            },
            {
              label: "Move to…",
              icon: <FolderInput size={16} />,
              onClick: onMove,
            },
          ]}
        />
      </div>
    </li>
  );
}
