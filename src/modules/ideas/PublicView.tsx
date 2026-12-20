"use client";
import { useMemo, useState } from "react";
import { ArrowUpRight, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { button, field, panel, colors } from "./ui";
import { IDEA_STATUS_LABELS, type IdeaRecord } from "./shared";
import {
  filterIdeas,
  getIdeaCategoryOptions,
  sortIdeasForReview,
} from "./insights";
import IdeaDetailsModal from "./IdeaDetailsModal";

export default function IdeasPublicView({
  items,
}: {
  items: Record<string, unknown>[];
}) {
  const [searchQuery, search] = useState("");
  const [categoryFilter, category] = useState("all");
  const [statusFilter, status] = useState("all");
  const [selected, open] = useState<IdeaRecord | null>(null);
  const ideas = useMemo(
    () =>
      (items as unknown as IdeaRecord[]).filter(
        (i) => i.payload.status !== "archived",
      ),
    [items],
  );
  const categories = useMemo(() => getIdeaCategoryOptions(ideas), [ideas]);
  const visible = useMemo(
    () =>
      sortIdeasForReview(
        filterIdeas(ideas, {
          searchQuery,
          categoryFilter,
          statusFilter,
          priorityFilter: "all",
        }),
      ),
    [ideas, searchQuery, categoryFilter, statusFilter],
  );
  if (!ideas.length)
    return (
      <p className="py-20 text-center text-zinc-400">No ideas shared yet.</p>
    );
  return (
    <section className="@container space-y-5 text-zinc-50">
      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-[1fr_10rem_10rem]">
        <label className="relative col-span-2 @2xl:col-span-1">
          <Search className="absolute left-3 top-3.5 size-4 text-zinc-400" />
          <input
            className={cn(field, "pl-9")}
            type="search"
            placeholder="Search ideas"
            aria-label="Search public ideas"
            value={searchQuery}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          className={field}
          aria-label="Filter public ideas by status"
          value={statusFilter}
          onChange={(e) => status(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="raw">Raw</option>
          <option value="exploring">Exploring</option>
        </select>
        <select
          className={field}
          aria-label="Filter public ideas by category"
          value={categoryFilter}
          onChange={(e) => category(e.target.value)}
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {(searchQuery || categoryFilter !== "all" || statusFilter !== "all") && (
        <button
          className={button}
          onClick={() => {
            search("");
            category("all");
            status("all");
          }}
        >
          <X className="size-4" />
          Clear filters
        </button>
      )}
      {!visible.length ? (
        <p className="py-10 text-center">No matching ideas.</p>
      ) : (
        <div className="grid gap-4 @xl:grid-cols-2 @5xl:grid-cols-3">
          {visible.map((idea) => {
            const p = idea.payload;
            return (
              <button
                key={idea._id}
                aria-label={"Open details for " + p.title}
                onClick={() => open(idea)}
                className={cn(
                  panel,
                  "flex min-w-0 flex-col gap-3 p-5 text-left hover:border-accent/60",
                )}
              >
                <span className="flex w-full items-center gap-2 text-xs text-zinc-400">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: colors[p.status] }}
                  />
                  {IDEA_STATUS_LABELS[p.status]}
                  <span className="truncate">{p.category}</span>
                  <ArrowUpRight className="ml-auto size-4 shrink-0" />
                </span>
                <span className="text-xl font-semibold leading-tight tracking-tight [overflow-wrap:anywhere]">
                  {p.title}
                </span>
                {p.description && (
                  <span className="line-clamp-3 text-sm leading-relaxed text-zinc-300 [overflow-wrap:anywhere]">
                    {p.description}
                  </span>
                )}
                <span className="mt-auto w-full truncate text-xs text-zinc-400">
                  {p.tags
                    .slice(0, 3)
                    .map((t) => "#" + t)
                    .join("  ")}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {selected && (
        <IdeaDetailsModal idea={selected} isOpen onClose={() => open(null)} />
      )}
    </section>
  );
}
