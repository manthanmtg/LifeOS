"use client";
import { memo } from "react";
import { Lightbulb, Plus, Settings2, CornerDownLeft } from "lucide-react";
import type { IdeaMetrics } from "../insights";
import { button, primary } from "../ui";
import { cn } from "@/lib/utils";

const Flight = memo(function Flight() {
  return (
    <svg
      viewBox="0 0 390 165"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute top-0 right-0 h-full text-(--ink-chart) opacity-25 @3xl:opacity-100"
    >
      <defs>
        <pattern
          id="idea-dots"
          width="15"
          height="15"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="1" fill="currentColor" opacity=".22" />
        </pattern>
      </defs>
      <rect width="390" height="165" fill="url(#idea-dots)" />
      <path
        d="M-15 138C80 98 177 172 188 102C193 61 132 65 145 97C160 135 195 108 247 70"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeDasharray="5 6"
      />
      <g transform="translate(238 26) rotate(-8 65 50)">
        <path d="M0 39L132 0L58 63Z" fill="var(--ink-text)" />
        <path d="M39 53L132 0L52 66L38 91Z" fill="currentColor" opacity=".7" />
        <path d="M38 91L52 62L73 72Z" fill="currentColor" opacity=".45" />
        <path d="M52 62L132 0L103 105Z" fill="currentColor" />
      </g>
      {[
        [215, 38],
        [352, 117],
        [113, 64],
      ].map(([x, y]) => (
        <path
          key={x}
          transform={"translate(" + x + " " + y + ")"}
          d="M0 -9Q1 -1 8 0Q1 1 0 9Q-1 1 -8 0Q-1 -1 0 -9"
          fill="var(--series-third)"
        />
      ))}
    </svg>
  );
});
interface Props {
  stats: IdeaMetrics;
  settings: () => void;
  create: () => void;
  title: string;
  setTitle: (text: string) => void;
  submit: (event: React.FormEvent) => void;
  busy: boolean;
  error: string;
  defaults: string;
}
export default function IdeaDashboardHeader({
  stats,
  settings,
  create,
  title,
  setTitle,
  submit,
  busy,
  error,
  defaults,
}: Props) {
  return (
    <>
      <header className="flex flex-wrap items-center gap-1">
        <div className="mr-auto">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Ideas
          </h1>
          <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
            {stats.total} captured · {stats.active} active
            <span className="hidden @md:inline">
              {" "}
              · {stats.promoted} marked for portfolio
            </span>
          </p>
        </div>
        <button
          aria-label="Idea settings"
          title="Idea settings"
          className={button}
          onClick={settings}
        >
          <Settings2 className="size-5" />
        </button>
        <button className={primary} onClick={create} disabled={busy}>
          <Plus className="size-4" />
          New idea
        </button>
      </header>
      <form
        onSubmit={submit}
        className="relative isolate overflow-hidden rounded-2xl bg-(--ink-panel) p-4 text-(--ink-text) @lg:p-6"
      >
        <Flight />
        <div className="relative space-y-3 @3xl:w-[70%]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label
              htmlFor="idea-quick"
              className="flex items-center gap-2 text-lg font-semibold tracking-tight"
            >
              <Lightbulb className="size-5 text-(--ink-chart)" />
              Quick capture
            </label>
            <span className="text-xs text-(--ink-text)/75">{defaults}</span>
          </div>
          <div className="flex min-w-0 items-center gap-1 rounded-xl bg-(--ink-text) p-1 text-(--ink-panel) focus-within:ring-2 focus-within:ring-(--ink-chart)">
            <input
              id="idea-quick"
              className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-(--ink-panel)/65"
              value={title}
              placeholder="What’s on your mind?"
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              readOnly={busy}
            />
            <button
              aria-label="Capture idea"
              disabled={!title.trim() || busy}
              className={cn(
                button,
                "shrink-0 rounded-lg bg-(--ink-chart) text-(--ink-panel) hover:bg-(--ink-chart)/80",
              )}
            >
              <span className="hidden @md:inline">Capture</span>
              <CornerDownLeft className="size-4" />
            </button>
          </div>
          {error && (
            <p role="alert" className="text-sm">
              {error}
            </p>
          )}
        </div>
      </form>
    </>
  );
}
