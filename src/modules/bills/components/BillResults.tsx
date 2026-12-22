"use client";

import { ReceiptText, SearchX } from "lucide-react";
import { cn } from "@/lib/utils";
import { summarizeBills } from "../helpers";
import type { Bill, BillFolder } from "../types";
import BillListRow, { columns } from "./BillListRow";

interface Props {
  bills: Bill[];
  folders: Map<string, BillFolder>;
  current: string | null;
  filtered: boolean;
  grid: boolean;
  opening: string | null;
  reset: () => void;
  open: (bill: Bill) => void;
  edit: (bill: Bill) => void;
  move: (bill: Bill) => void;
}

export default function BillResults({
  bills,
  folders,
  current,
  filtered,
  grid,
  opening,
  reset,
  open,
  edit,
  move,
}: Props) {
  const { priced, totals } = summarizeBills(bills);
  if (!bills.length)
    return (
      <div className="grid justify-items-center gap-2 px-4 py-14 text-center border-t border-zinc-800">
        {filtered ? (
          <SearchX className="text-zinc-400" />
        ) : (
          <ReceiptText className="text-accent" />
        )}
        <h2 className="text-base font-semibold">
          {filtered
            ? "No matching bills"
            : current === "unfiled"
              ? "No unfiled bills"
              : current
                ? "This folder is empty"
                : "No bills yet"}
        </h2>
        {filtered ? (
          <button
            className="text-sm font-medium text-accent underline underline-offset-4"
            onClick={reset}
          >
            Clear filters
          </button>
        ) : (
          <p className="text-sm text-zinc-400">
            {current === "unfiled"
              ? "Every bill has a folder."
              : "Use Add bill to save a receipt or invoice here."}
          </p>
        )}
      </div>
    );
  return (
    <>
      {!grid && (
        <div
          aria-hidden
          className={cn(
            "hidden @xl:grid gap-3 pl-5 pr-[54px] py-2.5 text-xs font-medium text-zinc-400 bg-zinc-950/70 border-y border-zinc-800",
            columns,
          )}
        >
          <span>Bill name</span>
          <span>Folder</span>
          <span>Bill date</span>
          <span className="text-right">Amount</span>
        </div>
      )}
      <ul
        aria-label="Bills"
        className={
          grid
            ? "grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3 px-3 pb-4 @xl:px-4"
            : "divide-y divide-zinc-800 border-t @xl:border-t-0 border-zinc-800"
        }
      >
        {bills.map((bill) => (
          <BillListRow
            key={bill._id}
            bill={bill}
            grid={grid}
            loading={opening === bill._id}
            folder={folders.get(bill.payload.folder_id ?? "")}
            onClick={() => open(bill)}
            onEdit={edit}
            onMove={() => move(bill)}
          />
        ))}
      </ul>
      <div
        role="status"
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 px-4 @xl:px-5 py-4 border-t border-zinc-800 text-[13px] text-zinc-400",
          !grid && "@xl:pr-[54px]",
        )}
      >
        <span>
          {bills.length} {bills.length === 1 ? "bill" : "bills"}
          {priced < bills.length &&
            ` · ${bills.length - priced} without an amount`}
        </span>
        {priced > 0 && (
          <span className="flex items-baseline flex-wrap gap-x-3">
            Recorded total{" "}
            {totals.map((total) => (
              <strong
                key={total}
                className="text-base font-semibold text-zinc-100 tabular-nums"
              >
                {total}
              </strong>
            ))}
          </span>
        )}
      </div>
    </>
  );
}
