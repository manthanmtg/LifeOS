"use client";
import { useState } from "react";
import { ChevronDown, Radio } from "lucide-react";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import {
  sourceCatalog,
  providers,
  type SourceId,
} from "@/lib/notifications/catalog";
import type { ModuleDestinations } from "@/lib/notifications/contracts";
import { cn } from "@/lib/utils";

type Props = { source: SourceId; event?: string } & (
  | { ids: string[]; onChange: (ids: string[]) => void }
  | { ids?: never; onChange?: never }
);
export function ModuleChannels({ source, event, ids = [], onChange }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [data, setData] = useState<ModuleDestinations>();
  const [failed, setFailed] = useState(false);
  async function load() {
    setExpanded(true);
    setFailed(false);
    setData(undefined);
    try {
      const response = await fetch(
        "/api/notifications/channels?source=" +
          source +
          (event ? "&event=" + event : ""),
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error();
      setData((await response.json()).data);
    } catch {
      setFailed(true);
    }
  }
  const selected = data?.channels.filter(
    (c) => c.enabled && (!ids.length || ids.includes(c.id)),
  );
  const status = !data?.module_enabled
    ? `${sourceCatalog[source].label} delivery is paused.`
    : !data.global_enabled
      ? "Global delivery is unavailable or paused."
      : !selected?.length && !data.inbox
        ? "No active destination matches."
        : `Will send to ${[...(data.inbox ? ["Inbox"] : []), ...(selected ?? []).map((c) => c.name)].join(", ")}.`;
  return (
    <div className="col-span-full text-sm text-zinc-300">
      <button
        type="button"
        className="flex min-h-11 items-center gap-2 font-medium hover:text-accent"
        aria-expanded={expanded}
        onClick={() => (expanded ? setExpanded(false) : load())}
      >
        <Radio size={15} />
        Delivery channels{ids.length > 0 && ` · ${ids.length} selected`}
        <ChevronDown size={14} className={cn(expanded && "rotate-180")} />
      </button>
      {expanded && (
        <div className="rounded-xl border border-zinc-800 p-3">
          {failed ? (
            <button
              type="button"
              className="min-h-11 text-danger"
              onClick={load}
            >
              Could not load channels. Retry
            </button>
          ) : !data ? (
            <div className="animate-pulse space-y-2">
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
                  <p className="mt-2 text-xs text-zinc-400">
                    Select channels to limit this reminder. Module restrictions
                    always apply.
                  </p>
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
