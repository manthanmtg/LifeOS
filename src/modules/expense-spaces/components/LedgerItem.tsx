import type { ReactNode } from "react";
import { NotebookPen, ExternalLink } from "lucide-react";
import { expenseDate, formatExpenseMoney } from "../format";
import type { ExpenseSpaceEntryPayload, ExpenseSpacePayload } from "../types";

type Props = {
  entry: Omit<
    ExpenseSpaceEntryPayload,
    "space_key" | "receipt" | "receipts" | "payment_method"
  > & { payment_method?: string };
  space: Pick<ExpenseSpacePayload, "categories" | "number_format">;
  actions?: ReactNode;
  attachments?: ReactNode;
};

export default function LedgerItem({
  entry,
  space,
  actions,
  attachments,
}: Props) {
  const category = space.categories.find(
    (item) => item.id === entry.category_id,
  );
  const sub = category?.subcategories.find(
    (item) => item.id === entry.subcategory_id,
  );
  const [day, month, year] = expenseDate(entry.date).split(" ");
  return (
    <article className="@container px-4 py-4 text-sm text-zinc-100 transition-colors hover:bg-zinc-800/25 sm:px-5 [overflow-wrap:anywhere]">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 @2xl:grid-cols-[4rem_minmax(0,1fr)_minmax(7rem,20%)_minmax(7rem,auto)_auto] @2xl:items-center">
        <time
          dateTime={entry.date}
          className="col-span-2 text-xs font-medium text-zinc-400 @2xl:col-span-1 @2xl:row-start-1 @2xl:border-r @2xl:border-zinc-800"
        >
          <span className="@2xl:block @2xl:text-sm @2xl:font-semibold @2xl:text-zinc-200">
            {day} {month}
          </span>{" "}
          {year}
        </time>
        <div>
          <h3 className="text-base font-semibold tracking-tight text-zinc-50">
            {entry.description}
          </h3>
          <p className="mt-0.5 text-zinc-400">
            {entry.paid_to}
            {entry.payment_method && <> · {entry.payment_method}</>}
          </p>
        </div>
        <div className="col-span-2 text-xs font-medium @2xl:col-span-1">
          <span className="inline-block max-w-full rounded-md bg-accent/10 px-2 py-1 text-accent">
            {category?.name ?? "Uncategorized"}
          </span>
          {entry.subcategory_id && (
            <span className="ml-2 text-zinc-300 @2xl:mt-1 @2xl:ml-0 @2xl:block">
              {sub?.name ?? "Unknown subcategory"}
            </span>
          )}
        </div>
        <p className="col-start-2 row-start-2 max-w-[42cqw] text-right text-base font-bold tracking-tight text-zinc-50 tabular-nums @2xl:col-auto @2xl:row-auto @2xl:max-w-[21cqw]">
          {formatExpenseMoney(
            entry.amount,
            entry.currency,
            space.number_format,
          )}
        </p>
        {actions && (
          <div className="col-span-2 flex flex-wrap justify-end gap-1 @2xl:col-auto @2xl:w-47">
            {actions}
          </div>
        )}
      </div>
      <div className="empty:hidden @2xl:ml-[4.75rem]">
        {(entry.reference || !!entry.tags?.length) && (
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400">
            {entry.reference && <span>Ref. {entry.reference}</span>}
            {entry.tags?.map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </div>
        )}
        {entry.notes?.trim() && (
          <div className="mt-3 rounded-r-lg border-l-2 border-accent/60 bg-accent/5 px-3 py-2">
            <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-accent">
              <NotebookPen size={14} aria-hidden="true" />
              Notes
            </p>
            <p className="whitespace-pre-wrap leading-relaxed text-zinc-200">
              {entry.notes}
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-x-4 text-accent empty:hidden">
          {attachments}
          {entry.receipt_url && /^https?:\/\//i.test(entry.receipt_url) && (
            <a
              href={entry.receipt_url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-11 items-center gap-2 hover:underline"
            >
              <ExternalLink size={16} />
              Receipt link
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
