"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, CircleAlert, Radio } from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import {
  sourceCatalog,
  providers,
  type SourceId,
} from "@/lib/notifications/catalog";
import type { ModuleDestinations } from "@/lib/notifications/contracts";
import { cn } from "@/lib/utils";

type Props = { source: SourceId; event?: string; showSummary?: boolean } & (
  | { ids: string[]; onChange: (ids: string[]) => void }
  | { ids?: never; onChange?: never }
);
export function ModuleChannels({
  source,
  event,
  ids = [],
  onChange,
  showSummary = false,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [data, setData] = useState<ModuleDestinations>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const visible = expanded || showSummary;
  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    async function load() {
      setFailed(false);
      setData(undefined);
      try {
        const response = await fetch(
          "/api/notifications/channels?source=" +
            source +
            (event ? "&event=" + event : ""),
          { cache: "no-store", signal: controller.signal },
        );
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setData(result.data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [visible, source, event, attempt]);
  useEffect(() => {
    if (showSummary && expanded) {
      panel.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [expanded, showSummary, data, failed]);
  const destinations = [
    ...(data?.inbox ? ["Inbox"] : []),
    ...(data?.channels ?? [])
      .filter((c) => c.enabled && (!ids.length || ids.includes(c.id)))
      .map((c) => c.name),
  ];
  const issue = !data?.module_enabled
    ? `${sourceCatalog[source].label} delivery is paused.`
    : !data.global_enabled
      ? "Global delivery is unavailable or paused."
      : !destinations.length
        ? "No active destination matches."
        : null;
  const status = issue ?? `Will send to ${destinations.join(", ")}.`;
  return (
    <div ref={panel} className="col-span-full text-sm text-zinc-300">
      <button
        type="button"
        className={cn(
          "flex min-h-11 items-center gap-2 font-medium hover:text-accent",
          showSummary && "w-full text-left",
        )}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {showSummary && (failed || (data && issue)) ? (
          <CircleAlert
            size={17}
            aria-hidden
            className="shrink-0 text-warning"
          />
        ) : (
          <Radio size={16} aria-hidden className="shrink-0" />
        )}
        <span className="min-w-0">
          Delivery channels{ids.length > 0 && ` · ${ids.length} selected`}
          {showSummary &&
            !expanded &&
            (data || failed ? (
              <span className="mt-0.5 block text-xs font-normal leading-5 text-zinc-400 [overflow-wrap:anywhere]">
                {failed
                  ? "Could not load channels. Open to retry."
                  : !issue && destinations.length > 2
                    ? `Will send to ${destinations.length} destinations.`
                    : status}
              </span>
            ) : (
              <span
                aria-label="Loading channels"
                className="relative mt-1 block h-3 w-32 overflow-hidden rounded bg-zinc-800/50 motion-safe:animate-pulse"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-zinc-700/10 to-transparent motion-safe:animate-[shimmer_1.5s_infinite]"
                />
              </span>
            ))}
        </span>
        <ChevronDown
          size={16}
          aria-hidden
          className={cn(
            "shrink-0",
            showSummary && "ml-auto",
            expanded && "rotate-180",
          )}
        />
      </button>
      {expanded && (
        <div className="rounded-xl border border-zinc-800 p-3">
          {failed ? (
            <button
              type="button"
              className="min-h-11 text-danger"
              onClick={() => retry((v) => v + 1)}
            >
              Could not load channels. Retry
            </button>
          ) : !data ? (
            <div
              aria-label="Loading channels"
              className="space-y-2 motion-safe:animate-pulse"
            >
              <SkeletonBlock className="h-4 w-2/3" />
              <SkeletonBlock className="h-10 w-full" />
            </div>
          ) : (
            <>
              <p
                className="text-xs leading-relaxed [overflow-wrap:anywhere]"
                role="status"
              >
                {status}
              </p>
              {onChange && (
                <>
                  {data.channels.length > 0 && (
                    <p className="mt-2 text-xs text-zinc-400">
                      Select channels to limit this reminder. Module
                      restrictions always apply.
                    </p>
                  )}
                  {data.channels.map((c) => (
                    <label
                      key={c.id}
                      className="flex min-h-11 items-center gap-2 [overflow-wrap:anywhere]"
                    >
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-accent"
                        checked={ids.includes(c.id)}
                        disabled={
                          ids.includes(c.id)
                            ? ids.length === 1
                            : ids.length >= 20
                        }
                        onChange={(e) =>
                          onChange(
                            e.target.checked
                              ? [...ids, c.id]
                              : ids.filter((id) => id !== c.id),
                          )
                        }
                      />
                      {c.name} · {providers[c.adapter_type]}
                      {!c.enabled && " (paused)"}
                    </label>
                  ))}
                  {ids.some(
                    (id) => !data.channels.some((c) => c.id === id),
                  ) && (
                    <p className="text-xs text-warning">
                      A selected destination is unavailable for this module.
                    </p>
                  )}
                  {ids.length > 0 && (
                    <button
                      type="button"
                      className="block min-h-11 text-accent"
                      onClick={() => onChange([])}
                    >
                      Use all module channels
                    </button>
                  )}
                </>
              )}
              <a
                href="/admin/settings?tab=notifications"
                className="inline-flex min-h-11 items-center underline"
                target="_blank"
                rel="noreferrer"
              >
                Manage delivery settings
              </a>
            </>
          )}
        </div>
      )}
    </div>
  );
}
