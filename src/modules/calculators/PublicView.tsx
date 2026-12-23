"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  LayoutGrid,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CALCULATOR_CATEGORIES, CALCULATOR_DEFINITIONS } from "./catalog";
import { categoryIcons, ToolIcon } from "./icons";
import CatalogArt from "./CatalogArt";
import CalculatorCard from "./CalculatorCard";
import type { CalculatorDefinition } from "./types";

interface Props {
  items?: Record<string, unknown>[];
  calculatorIds?: string[];
  onManage?: () => void;
}

export function matchesTool(tool: CalculatorDefinition, query: string) {
  return `${tool.name} ${tool.shortName} ${tool.description}`
    .toLowerCase()
    .includes(query.trim().toLowerCase());
}

export default function CalculatorsPublicView({
  calculatorIds,
  onManage,
}: Props) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [active, setActive] = useState<CalculatorDefinition | null>(null);
  const tools = CALCULATOR_DEFINITIONS.filter(
    (tool) => !calculatorIds || calculatorIds.includes(tool.id),
  );
  const groups = CALCULATOR_CATEGORIES.map((meta) => ({
    ...meta,
    tools: tools.filter((tool) => tool.categoryId === meta.id),
  })).filter((group) => group.tools.length);
  const selected = groups.some((group) => group.id === category)
    ? category
    : "all";
  const filtered = !!search.trim() || selected !== "all";
  const matches = groups
    .filter((group) => selected === "all" || group.id === selected)
    .map((group) => ({
      ...group,
      tools: group.tools.filter((tool) => matchesTool(tool, search)),
    }))
    .filter((group) => group.tools.length);
  const count = matches.reduce((sum, group) => sum + group.tools.length, 0);
  const categories = [
    {
      id: "all",
      name: "All calculators",
      Icon: LayoutGrid,
      count: tools.length,
    },
    ...groups.map((group) => ({
      id: group.id,
      name: group.name,
      Icon: categoryIcons[group.id],
      count: group.tools.length,
    })),
  ];
  function clear() {
    setSearch("");
    setCategory("all");
  }
  return (
    <section
      aria-label="Calculator catalog"
      className="@container min-w-0 text-zinc-50"
    >
      <header className="relative isolate overflow-hidden rounded-[22px] bg-[var(--ink-panel)] bg-[radial-gradient(ellipse_at_88%_0%,color-mix(in_srgb,var(--series-primary)_58%,transparent),transparent_64%)] px-5 py-6 text-[var(--ink-text)] @[43rem]:px-8 @[43rem]:py-7">
        <CatalogArt />
        <div className="relative">
          <h1 className="text-[1.7rem] font-bold leading-tight tracking-tight @[43rem]:text-4xl">
            Calculators
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 pr-20 text-xs font-medium text-[var(--ink-text)]/85 @[26rem]:text-sm">
            <span>
              {onManage
                ? `${tools.length} of ${CALCULATOR_DEFINITIONS.length} visible`
                : `${tools.length} calculator${tools.length === 1 ? "" : "s"}`}
            </span>
            <span
              aria-hidden="true"
              className="hidden size-1 rounded-full bg-[var(--ink-chart)] @[20rem]:inline-block"
            />
            <span className="w-full @[20rem]:w-auto">
              {groups.length} {groups.length === 1 ? "category" : "categories"}
            </span>
          </p>
          <div className="mt-6 flex max-w-[36rem] gap-2.5 @[43rem]:w-[62%]">
            <div className="relative min-w-0 flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-[var(--ink-panel)]/60"
              />
              <input
                aria-label="Search calculators"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-12 w-full rounded-xl bg-[var(--ink-text)] pl-11 pr-3 text-base [&:not(:placeholder-shown)]:pr-11 text-[var(--ink-panel)] placeholder:text-sm placeholder:text-[var(--ink-panel)]/65 focus-visible:outline-[var(--ink-chart)] @[30rem]:text-sm"
                placeholder="Search calculators"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute right-0 top-0 grid size-12 place-items-center rounded-xl text-[var(--ink-panel)]"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            {onManage && (
              <button
                type="button"
                onClick={onManage}
                aria-haspopup="dialog"
                aria-label="Manage visibility"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[var(--ink-chart)] px-3.5 text-sm font-semibold text-[var(--ink-panel)] transition-colors hover:bg-[var(--ink-text)] focus-visible:outline-[var(--ink-text)]"
              >
                <SlidersHorizontal aria-hidden="true" className="size-[18px]" />
                <span className="hidden @[24rem]:inline">Visibility</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mt-5 grid items-start gap-5 @[49rem]:mt-7 @[49rem]:grid-cols-[14rem_minmax(0,1fr)] @[49rem]:gap-7">
        <nav
          aria-label="Calculator categories"
          className="@[49rem]:sticky @[49rem]:top-16"
        >
          <select
            aria-label="Calculator category"
            value={selected}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-zinc-800 bg-[var(--surface)] px-3 text-base font-medium @[49rem]:hidden"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>
          <div className="hidden @[49rem]:block">
            <h2 className="mb-3 flex h-7 items-center pl-3 text-xs font-semibold uppercase tracking-[.13em] text-zinc-400">
              Categories
            </h2>
            <div className="space-y-1">
              {categories.map(({ id, name, Icon, count }) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={selected === id}
                  onClick={() => setCategory(id)}
                  className={cn(
                    "flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm transition-colors",
                    selected === id
                      ? "bg-[var(--series-primary)]/12 font-semibold text-[color-mix(in_srgb,var(--series-primary)_65%,var(--zinc-50))]"
                      : "font-medium text-zinc-300 hover:bg-zinc-800/45",
                  )}
                >
                  <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                  {name}
                  <span className="ml-auto text-xs tabular-nums">{count}</span>
                </button>
              ))}
            </div>
          </div>
        </nav>
        <div className="@container/results min-w-0 space-y-7">
          <div role="status" className="sr-only">
            {count} calculators found
          </div>
          {matches.map((group, i) => (
            <section key={group.id} aria-labelledby={`category-${group.id}`}>
              <div className="mb-3 flex min-h-7 items-center gap-3">
                <h2
                  id={`category-${group.id}`}
                  className="text-xl font-bold tracking-tight"
                >
                  {group.name}
                </h2>
                <span className="h-px flex-1 bg-[var(--hairline)]" />
                {i === 0 && filtered && (
                  <button
                    type="button"
                    onClick={clear}
                    className="-my-2 min-h-11 text-sm font-semibold text-zinc-300 underline-offset-4 hover:underline"
                  >
                    Reset filters
                  </button>
                )}
              </div>
              <div className="grid gap-3.5 @[30rem]/results:grid-cols-2 @[46rem]/results:grid-cols-3">
                {group.tools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    aria-label={`Open ${tool.name}`}
                    aria-haspopup="dialog"
                    onClick={() => setActive(tool)}
                    className="surface group relative flex min-w-0 items-start gap-3.5 p-4 text-left transition-[border-color,box-shadow,translate] hover:border-accent/60 hover:shadow-md motion-safe:hover:-translate-y-0.5 @[30rem]/results:flex-col @[30rem]/results:p-[18px]"
                  >
                    <ToolIcon tool={tool} />
                    <span className="min-w-0 pr-5 @[30rem]/results:pr-0">
                      <span className="block text-base font-semibold leading-snug tracking-tight">
                        {tool.name}
                      </span>
                      <span className="mt-1 block text-[13px] leading-5 text-zinc-400">
                        {tool.description}
                      </span>
                    </span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="absolute right-4 top-5 size-[18px] text-zinc-400 transition-colors group-hover:text-accent"
                    />
                  </button>
                ))}
              </div>
            </section>
          ))}
          {!matches.length && (
            <div className="surface flex flex-col items-center gap-3 px-5 py-12 text-center">
              <SearchX aria-hidden="true" className="size-8 text-zinc-400" />
              <h2 className="text-lg font-semibold">
                {tools.length
                  ? "No calculators match your current filters."
                  : "No calculators available right now."}
              </h2>
              {tools.length ? (
                <button
                  type="button"
                  onClick={clear}
                  className="min-h-11 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950"
                >
                  Clear filters
                </button>
              ) : (
                onManage && (
                  <p className="text-sm text-zinc-400">
                    Open Visibility to show a category and its calculators.
                  </p>
                )
              )}
            </div>
          )}
        </div>
      </div>
      {active && (
        <CalculatorCard
          definition={active}
          categoryLabel={
            CALCULATOR_CATEGORIES.find((c) => c.id === active.categoryId)!.name
          }
          onClose={() => setActive(null)}
          startExpanded
        />
      )}
    </section>
  );
}
