"use client";

import { useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  ChartColumn,
  Check,
  ChevronRight,
  Copy,
  Download,
  ListFilter,
  MapPin,
  Search,
  Sprout,
  Table2,
  X,
  type LucideIcon,
} from "lucide-react";
import { CropIcon } from "./components/CropArtwork";
import { HarvestExample } from "./components/HarvestExample";

type Destination = "settings" | "spreadsheet" | "analytics";
type Topic = {
  title: string;
  intro: string;
  icon: LucideIcon;
  items: { title: string; text: string; to?: Destination; formula?: string }[];
};

const examples: Topic = {
  title: "Worked examples",
  intro:
    "Try Coffee, Areca or Pepper. Change the weights and price to see each formula update.",
  icon: ListFilter,
  items: [],
};

const guide: Topic[] = [
  {
    title: "Getting started",
    intro: "Follow a harvest from the first plot to the season report.",
    icon: Sprout,
    items: [
      {
        title: "Add your growing areas",
        text: "Open Settings and add each plot once. Coffee, Areca and your other crops share the same areas.",
        to: "settings",
      },
      {
        title: "Set up a crop",
        text: "Choose Add crop. Set a schedule, add the fields you measure and decide which totals to calculate.",
        to: "settings",
      },
      {
        title: "Record your first harvest",
        text: "In Spreadsheet, select a crop and add a period. Enter each area’s yield, the price and any notes, then save.",
        to: "spreadsheet",
      },
      {
        title: "Compare seasons",
        text: "Open Analytics to compare yield and income over time or see how much each area contributed.",
        to: "analytics",
      },
    ],
  },
  {
    title: "Fields & areas",
    intro: "Choose where each value belongs before you enter data.",
    icon: MapPin,
    items: [
      {
        title: "Growing areas",
        text: "An area is a plot or location. Each has a unique ID that links it to harvest records. Removing an area hides it from new entries and keeps its historical data.",
      },
      {
        title: "Per-area fields",
        text: "Use these for measurements that vary by plot, like undried weight (kg) or outturn (%). Choose Sum or Average for the totals row. Units are labels and do not convert values.",
      },
      {
        title: "Period fields",
        text: "Enter a value once for the whole season. For example, use Average Price (avg_price) when every area receives the same rate.",
      },
      {
        title: "Constants",
        text: "In Settings, select Edit fields and add a fixed value under Constants. Use uppercase names with underscores. For example, set BAG_SIZE to 120 to convert kilograms into bags.",
      },
      {
        title: "Calculated fields",
        text: "Select Add field to create a formula. Define bags before income if income uses the bag count. Tap the format badge to switch between Number, Percentage and Currency. Percentage displays 25 as 25%.",
      },
      {
        title: "Editing fields",
        text: "Use the pencil to change a field or constant. Renaming keeps its original ID, so existing records and formulas stay linked. Select Save field or Save constant, then Save Crop Type to apply your changes.",
      },
    ],
  },
  {
    title: "Spreadsheet",
    intro: "Review past periods and keep new entries consistent.",
    icon: Table2,
    items: [
      {
        title: "Season summary",
        text: "Pick a season above the totals to update the summary. All saved periods stay in the records below, so you can open a different one without changing the comparison.",
      },
      {
        title: "Choose columns",
        text: "Use the filter beside Harvest records to show or hide fields. LifeOS saves your selection per crop. Hidden values still count in formulas and downloads.",
      },
      {
        title: "Edit and save",
        text: "Open a period to edit its values or add notes about rain, delays or prices. Save your changes before switching views. On desktop, the matrix lets you edit multiple periods and use Save All.",
      },
      {
        title: "Missing data",
        text: "Leave values blank when you have no measurement. Enter zero only for a measured zero. Incomplete harvests can change the meaning of a comparison.",
      },
    ],
  },
  {
    title: "Formula reference",
    intro: "Copy a formula and replace the sample field IDs with your own.",
    icon: Calculator,
    items: [
      {
        title: "Sum",
        formula: "SUM(undried)",
        text: "Add undried weight across all plots. The variable total_undried gives the same total.",
      },
      {
        title: "Average",
        formula: "AVG(ot)",
        text: "Average outturn across areas, giving each plot equal weight.",
      },
      {
        title: "Weighted average",
        formula: "WEIGHTED_AVG(ot, undried)",
        text: "Weight the outturn percentage by harvest weight. A plot with twice the harvest has twice the influence.",
      },
      {
        title: "Minimum",
        formula: "MIN(weight)",
        text: "Find the lowest weight among the areas.",
      },
      {
        title: "Maximum",
        formula: "MAX(weight)",
        text: "Find the highest weight among the areas.",
      },
      {
        title: "Count",
        formula: "COUNT()",
        text: "Count the areas in the calculation.",
      },
      {
        title: "Round",
        formula: "ROUND(SUM(undried) / BAG_SIZE, 1)",
        text: "Divide by the bag size and round to one decimal place.",
      },
      {
        title: "Variables and operators",
        formula: "approx_bags * avg_price",
        text: "Use earlier calculated field IDs, period field IDs and constant names directly. Use +, -, *, / and parentheses for arithmetic.",
      },
    ],
  },
  examples,
  {
    title: "Analytics",
    intro: "Read yield, income and area comparisons together.",
    icon: ChartColumn,
    items: [
      {
        title: "Choose your metrics",
        text: "In Settings, open Edit fields and choose a per-area field for primary yield and a calculated field for income under Analytics.",
      },
      {
        title: "Read the trend",
        text: "Switch between yield and income. Tap a point to see its value. Compare completed periods for a more reliable growth figure.",
      },
      {
        title: "Partial harvests",
        text: "A dashed line marks incomplete data. A missing growth figure can mean one season is incomplete or the baseline is zero.",
      },
      {
        title: "Compare areas",
        text: "Select an area to see how it performed. Shares are useful for additive values like weight. Use a weighted average for percentages instead of adding them.",
      },
    ],
  },
  {
    title: "Downloads",
    intro: "Prepare a report for one crop from the Spreadsheet tab.",
    icon: Download,
    items: [
      {
        title: "Choose periods",
        text: "Save your edits, then open Download. Include all saved periods or select a subset in the current order. Include notes if you want to share harvest observations.",
      },
      {
        title: "Excel workbook",
        text: "Choose Excel to continue working with the data or to keep a spreadsheet copy.",
      },
      {
        title: "Printable PDF",
        text: "Choose PDF for a fixed layout. If the font cannot display your script, use Excel or HTML.",
      },
      {
        title: "Standalone HTML",
        text: "Save a report you can open in a browser without signing into LifeOS. Review the contents before sharing it.",
      },
    ],
  },
];

function Formula({ value }: { value: string }) {
  const [status, setStatus] = useState("");
  return (
    <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 pl-3">
      <code className="select-all text-xs leading-5 text-zinc-100 sm:text-sm">
        {value}
      </code>
      <button
        className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-xl px-2 text-xs text-zinc-300 hover:bg-zinc-800"
        aria-label={"Copy " + value}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setStatus("Copied");
          } catch {
            setStatus("Select to copy");
          }
        }}
        onBlur={() => setStatus("")}
      >
        {status === "Copied" ? (
          <Check className="size-4 text-success" />
        ) : (
          <Copy className="size-4" />
        )}
        <span role="status">{status}</span>
      </button>
    </div>
  );
}

export function DocsTab({
  onNavigate,
}: {
  onNavigate: (tab: Destination) => void;
}) {
  const article = useRef<HTMLElement>(null);
  const [selected, select] = useState(guide[0]);
  const [query, search] = useState("");
  const term = query.trim().toLowerCase();
  const matches = guide.filter((t) =>
    [t.title, t.intro, ...t.items.flatMap((i) => [i.title, i.text, i.formula])]
      .join(" ")
      .toLowerCase()
      .includes(term),
  );
  const topic = matches.includes(selected) ? selected : matches[0];
  const start = topic === guide[0];
  return (
    <div className="@container [overflow-wrap:anywhere]">
      <div className="grid items-start gap-3 @3xl:grid-cols-[14rem_minmax(0,1fr)] @5xl:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900 p-3 shadow-sm @3xl:p-4">
          <h2 className="mb-4 hidden items-center gap-2 text-lg font-semibold tracking-tight text-zinc-50 @3xl:flex">
            <BookOpen className="size-5 text-success" />
            Field guide
          </h2>
          <div className="flex min-h-11 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 focus-within:border-success">
            <Search className="size-4 shrink-0 text-zinc-400" />
            <input
              aria-label="Search the field guide"
              placeholder="Search the guide"
              value={query}
              onChange={(e) => search(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-base text-zinc-100 placeholder:text-zinc-400 focus:outline-none lg:text-sm"
            />
            {query && (
              <button
                aria-label="Clear search"
                className="grid size-11 shrink-0 place-items-center"
                onClick={() => search("")}
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          {topic && (
            <>
              <nav
                aria-label="Guide topics"
                className="mt-4 hidden space-y-1 @3xl:block"
              >
                {matches.map((t) => (
                  <button
                    key={t.title}
                    aria-current={t === topic ? "page" : undefined}
                    onClick={() => select(t)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium text-zinc-300 hover:bg-zinc-800 aria-[current=page]:bg-success/12 aria-[current=page]:font-semibold aria-[current=page]:text-zinc-50"
                  >
                    <t.icon className="size-4 shrink-0" />
                    {t.title}
                    {t === topic && <ChevronRight className="ml-auto size-4" />}
                  </button>
                ))}
              </nav>
              <select
                className="mt-2 min-h-11 w-full rounded-xl bg-success/10 px-3 text-base font-medium text-zinc-100 @3xl:hidden"
                aria-label="Guide topic"
                value={topic.title}
                onChange={(e) =>
                  select(
                    guide.find((t) => t.title === e.target.value) ?? guide[0],
                  )
                }
              >
                {matches.map((t) => (
                  <option className="bg-zinc-900" key={t.title}>
                    {t.title}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
        {!topic ? (
          <div
            role="status"
            className="rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-sm text-zinc-300"
          >
            No topics found. Try “yield”, “price” or “SUM”.
          </div>
        ) : (
          <article
            ref={article}
            className="min-w-0 scroll-mt-16 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 border-b border-zinc-800 bg-linear-to-r from-success/10 to-success/5 p-4 sm:p-6">
              <div>
                <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-300">
                  <topic.icon className="size-4 text-success" />
                  Crop History guide
                </p>
                <h2 className="text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
                  {topic.title}
                </h2>
                <p className="mt-2 max-w-prose text-sm leading-6 text-zinc-300">
                  {topic.intro}
                </p>
              </div>
              <div
                aria-hidden="true"
                className="shrink-0 [&>*]:w-14! @xl:[&>*]:w-24!"
              >
                <CropIcon name={start ? "Coffee" : "Areca"} />
              </div>
            </div>
            {topic === examples ? (
              <div className="p-4 sm:p-6">
                <HarvestExample />
              </div>
            ) : (
              <ol className="divide-y divide-zinc-800 px-4 sm:px-6">
                {topic.items.map((item, index) => {
                  const destination = item.to;
                  return (
                    <li key={item.title} className="py-4 sm:py-5">
                      {destination ? (
                        <button
                          onClick={() => onNavigate(destination)}
                          className="group flex w-full items-start gap-3 rounded-xl text-left sm:gap-4"
                        >
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-success/12 text-sm font-semibold text-zinc-100 group-hover:bg-success/25">
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-base font-semibold text-zinc-100 group-hover:underline">
                              {item.title}
                            </span>
                            <span className="mt-1 block max-w-prose text-sm leading-6 text-zinc-300">
                              {item.text}
                            </span>
                          </span>
                          <ArrowRight className="mt-1 size-4 shrink-0 text-zinc-400 group-hover:text-success" />
                        </button>
                      ) : (
                        <div>
                          <h3 className="text-base font-semibold text-zinc-100">
                            {item.title}
                          </h3>
                          <p className="mt-1 max-w-prose text-sm leading-6 text-zinc-300">
                            {item.text}
                          </p>
                          {item.formula && <Formula value={item.formula} />}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            {start && (
              <button
                className="flex min-h-14 w-full items-center gap-2 border-t border-zinc-800 bg-zinc-950/60 px-4 text-left text-sm font-semibold text-zinc-200 hover:bg-success/10 sm:px-6"
                onClick={() => {
                  search("");
                  select(examples);
                  article.current?.scrollIntoView?.({ block: "start" });
                }}
              >
                <Calculator className="size-5 text-success" />
                Try a harvest calculation
                <ChevronRight className="ml-auto size-4" />
              </button>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
