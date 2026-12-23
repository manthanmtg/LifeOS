"use client";

import { resolveTimeZone } from "@/modules/expenses/lib/timezone";
import { fetchSystem, invalidateSystem } from "@/lib/fetch-system";

import {
  Fragment,
  useState,
  useEffect,
  useMemo,
  type ReactNode,
  type ComponentType,
} from "react";
import dynamic from "next/dynamic";
import {
  Plus,
  Settings2,
  Eye,
  EyeOff,
  RefreshCw,
  CalendarDays,
} from "lucide-react";
import {
  WidgetSkeleton,
  DashboardSkeleton,
  SkeletonBlock,
} from "@/components/ui/Skeletons";
import { getOrderedAdminModules } from "@/lib/admin-modules";
import type { SystemConfig } from "@/lib/types";
import { calendar, preset, distance, type Range } from "@/lib/dashboard/period";
import type { Briefing } from "@/lib/dashboard/briefing";
import type { Spending } from "@/lib/dashboard/spending";
import { cn } from "@/lib/utils";
import {
  defaults,
  label,
  ordered,
  panels,
  size,
  spans,
} from "@/components/dashboard/views";
import { Editor, control } from "@/components/dashboard/Editor";
import Sky from "@/components/dashboard/Sky";
import {
  Queue,
  useQueueVisibility,
  Recent,
  Review,
  Spend,
  Panel,
} from "@/components/dashboard/Panels";
import { useSummary } from "@/components/dashboard/useSummary";
import GlobalModuleSearch from "@/components/shell/GlobalModuleSearch";
const Capture = dynamic(() => import("@/components/dashboard/Capture"), {
  ssr: false,
  loading: () => <SkeletonBlock className="h-32" />,
});

const widgetImports: Record<string, ComponentType> = {
  binge: dynamic(() => import("@/modules/binge/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  expenses: dynamic(() => import("@/modules/expenses/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  "recurring-expenses": dynamic(
    () => import("@/modules/recurring-expenses/Widget"),
    { ssr: false, loading: () => <WidgetSkeleton /> },
  ),
  "expense-spaces": dynamic(() => import("@/modules/expense-spaces/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  "emi-tracker": dynamic(() => import("@/modules/emi-tracker/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  lending: dynamic(() => import("@/modules/lending/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  calculators: dynamic(() => import("@/modules/calculators/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  blog: dynamic(() => import("@/modules/blog/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  portfolio: dynamic(() => import("@/modules/portfolio/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  reading: dynamic(() => import("@/modules/reading/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  bookshelf: dynamic(() => import("@/modules/bookshelf/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  journal: dynamic(() => import("@/modules/journal/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  notes: dynamic(() => import("@/modules/notes/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  ideas: dynamic(() => import("@/modules/ideas/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  habits: dynamic(() => import("@/modules/habits/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  analytics: dynamic(() => import("@/modules/analytics/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  compass: dynamic(() => import("@/modules/compass/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  "rain-tracker": dynamic(() => import("@/modules/rain-tracker/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  calendar: dynamic(() => import("@/modules/calendar/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  reminders: dynamic(() => import("@/modules/reminders/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  todo: dynamic(() => import("@/modules/todo/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  "shopping-list": dynamic(() => import("@/modules/shopping-list/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  "ai-usage": dynamic(() => import("@/modules/ai-usage/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  people: dynamic(() => import("@/modules/people/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  vehicle: dynamic(() => import("@/modules/vehicle/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  places: dynamic(() => import("@/modules/places/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  maintenance: dynamic(() => import("@/modules/maintenance/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  fitness: dynamic(() => import("@/modules/fitness/Widget"), {
    loading: () => <WidgetSkeleton />,
  }),
  health: dynamic(() => import("@/modules/health/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  whiteboard: dynamic(() => import("@/modules/whiteboard/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  slides: dynamic(() => import("@/modules/slides/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  bills: dynamic(() => import("@/modules/bills/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  "crop-history": dynamic(() => import("@/modules/crop-history/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  insurance: dynamic(() => import("@/modules/insurance/Widget"), {
    loading: () => <WidgetSkeleton />,
  }),
  warranty: dynamic(() => import("@/modules/warranty/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  trips: dynamic(() => import("@/modules/trips/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
  wishlist: dynamic(() => import("@/modules/wishlist/Widget"), {
    ssr: false,
    loading: () => <WidgetSkeleton />,
  }),
};

function LazyTile({ children }: { children: ReactNode }) {
  const [node, attach] = useState<HTMLDivElement | null>(null);
  const [visible, show] = useState(false);
  useEffect(() => {
    if (!node || visible || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          show(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, visible]);
  return (
    <div ref={attach} className="h-full min-h-44">
      {visible || typeof IntersectionObserver === "undefined" ? (
        children
      ) : (
        <WidgetSkeleton />
      )}
    </div>
  );
}

type Config = SystemConfig & {
  expenseSettings?: {
    timezone?: string;
    monthStartDay?: number;
    defaultCurrency?: string;
    monthlyBudget?: number;
    trackBudgets?: boolean;
  };
};
const icon = cn(control, "w-11 h-11 px-0 shrink-0");
const periods = [
  "Today",
  "This week",
  "Last week",
  "This month",
  "Last month",
  "This year",
  "Custom",
];
export default function AdminDashboard() {
  const [config, configure] = useState<Config>(),
    [failed, fail] = useState(false),
    [attempt, retry] = useState(0);
  const [index, select] = useState(0),
    [editing, edit] = useState(false),
    [mobile, phone] = useState(false);
  const [masked, mask] = useState(false),
    [capture, add] = useState(false),
    [busy, saving] = useState(false);
  const [now, tick] = useState<Date>(),
    [rangeName, choose] = useState("This month"),
    [custom, change] = useState<Range>();
  const [revision, refresh] = useState(0),
    [message, notify] = useState(""),
    [undo, setUndo] = useState("");
  useEffect(() => {
    let alive = true;
    const media = window.matchMedia?.("(max-width: 767px)");
    const sync = () => phone(!!media?.matches);
    sync();
    media?.addEventListener?.("change", sync);
    try {
      mask(localStorage.getItem("dashboard.private") === "1");
    } catch {
      /* optional */
    }
    tick(new Date());
    const timer = setInterval(() => tick(new Date()), 60000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        tick(new Date());
        refresh((v) => v + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    fetchSystem({ reuse: true })
      .then(async (r) => {
        const { data } = await r.json();
        if (r.ok === false || !data) throw Error();
        if (alive) {
          configure(data);
          fail(false);
        }
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      media?.removeEventListener?.("change", sync);
    };
  }, [attempt]);
  const modules = useMemo(
    () =>
      getOrderedAdminModules(config)
        .map((m) => m.key)
        .filter((k) => Object.hasOwn(widgetImports, k)),
    [config],
  );
  const flags = config?.widgetRegistry || {};
  const settings = useMemo(
    () => config?.dashboardSettings ?? defaults(modules),
    [config, modules],
  );
  const view = settings.views[index] || settings.views[0];
  const enabled = modules.filter((k) => flags[k] !== false);
  const available = ordered(view, mobile).filter((k) =>
    k === "spending"
      ? enabled.includes("expenses")
      : Object.hasOwn(panels, k) || enabled.includes(k),
  );
  const canAdd =
    enabled.some((k) => ["todo", "ideas", "expenses"].includes(k)) ||
    (enabled.includes("lending") && enabled.includes("people"));
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = now ? calendar(zone)(now) : "";
  const range = today
    ? rangeName === "Custom" && custom
      ? custom
      : preset(rangeName, today)
    : undefined;
  const valid =
    range &&
    range.from >= "1901-01-01" &&
    range.from <= range.to &&
    range.to <= today &&
    distance(range.from, range.to) <= 365;
  const params = today
    ? new URLSearchParams({
        ...(valid ? range : preset("This month", today)),
        zone,
      }).toString()
    : "";
  const money = config?.expenseSettings,
    preferred = money?.defaultCurrency || "USD";
  const expenseZone = resolveTimeZone({ timezone: money?.timezone || "" });
  const month = rangeName === "This month" || rangeName === "Last month";
  const expenseParams = month
    ? new URLSearchParams({
        zone: expenseZone,
        last: rangeName === "Last month" ? "1" : "0",
        startDay: String(money?.monthStartDay || 1),
      }).toString()
    : params;
  const showData = config && !masked && params;
  const showBrief = available.some((k) =>
    ["attention", "agenda", "recent", "review"].includes(k),
  );
  const brief = useSummary<Briefing>(
    showData && showBrief
      ? params +
          "&module_type=briefing&modules=" +
          enabled.join(",") +
          "&day=" +
          today
      : null,
    revision,
  );
  const spend = useSummary<Spending>(
    showData && available.includes("spending")
      ? expenseParams +
          "&module_type=expense&currency=" +
          encodeURIComponent(preferred)
      : null,
    revision,
  );
  const data = brief?.data;
  const attention = useQueueVisibility(data, false);
  const agenda = useQueueVisibility(data, true);
  function privacy() {
    const next = !masked;
    mask(next);
    add(false);
    notify("");
    setUndo("");
    edit(false);
    try {
      localStorage.setItem("dashboard.private", next ? "1" : "0");
    } catch {
      /* optional */
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.repeat ||
        editing ||
        capture ||
        (e.target instanceof HTMLElement &&
          e.target.matches("input,textarea,select,[contenteditable]"))
      )
        return;
      if (e.code === "KeyP") {
        e.preventDefault();
        privacy();
      }
      if (e.code === "KeyN" && canAdd && !masked) {
        e.preventDefault();
        add(true);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function reload() {
    refresh((v) => v + 1);
  }
  async function complete(id: string, done = true) {
    saving(true);
    notify("");
    try {
      const r = await fetch("/api/content/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload: done
            ? { completed: true, completed_at: new Date().toISOString() }
            : { completed: false },
        }),
      });
      if (!r.ok) throw Error();
      setUndo(done ? id : "");
      notify(done ? "Task completed" : "Task restored");
      reload();
    } catch {
      notify("Task update failed. Please try again.");
    } finally {
      saving(false);
    }
  }
  const customize = (
    <button
      className={icon}
      aria-label="Customize dashboard"
      title="Customize dashboard"
      onClick={() => edit(true)}
    >
      <Settings2 size={18} />
    </button>
  );
  if (failed)
    return (
      <Panel title="Dashboard unavailable">
        <button
          className={control}
          onClick={() => {
            fail(false);
            retry((n) => n + 1);
          }}
        >
          Retry loading settings
        </button>
      </Panel>
    );
  if (!config || !now || !range)
    return (
      <div className="space-y-5">
        <div className="flex gap-3">
          <SkeletonBlock className="h-12 flex-1" />
          {customize}
        </div>
        <SkeletonBlock className="h-32 sm:h-52 rounded-2xl" />
        <DashboardSkeleton />
      </div>
    );
  if (editing)
    return (
      <Editor
        initial={settings}
        visibility={flags}
        modules={modules}
        start={index}
        cancel={() => edit(false)}
        save={async (dashboardSettings, widgetRegistry, next) => {
          const patch = { dashboardSettings, widgetRegistry };
          const res = await fetch("/api/system", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(patch),
          });
          if (!res.ok) throw Error();
          invalidateSystem();
          configure({ ...config, ...patch });
          select(next);
          edit(false);
        }}
      />
    );
  const hour = now.getHours(),
    name = settings.name || config.site_title?.match(/^(.+?)[’']s Life$/i)?.[1];
  const totals = { overdue: 0, today: 0, other: 0 };
  for (const item of attention.visible) {
    if (item.date && item.date < today) totals.overdue += item.count;
    else if (item.date === today) totals.today += item.count;
    else totals.other += item.count;
  }
  const facts = [
    totals.overdue && totals.overdue + " overdue",
    totals.today && totals.today + " today",
    totals.other && totals.other + " to review",
    attention.hiddenCount && attention.hiddenCount + " hidden",
  ]
    .filter(Boolean)
    .join("  ·  ");
  const hasPeriod = available.some((k) => ["review", "spending"].includes(k));
  function panel(k: string) {
    if (masked)
      return (
        <Panel title={label(k)}>
          <p className="text-sm text-zinc-400 flex gap-2 py-4">
            <EyeOff size={17} />
            Hidden for privacy
          </p>
        </Panel>
      );
    if (!panels[k]) {
      const Tile = widgetImports[k];
      return (
        <LazyTile key={revision}>
          <Tile />
        </LazyTile>
      );
    }
    if (!valid && (k === "spending" || k === "review"))
      return <Panel title={label(k)}>Select a valid period.</Panel>;
    if ((k === "spending" ? spend : brief)?.error)
      return (
        <Panel title={label(k)}>
          <p className="text-sm text-zinc-400 mb-3">Summary unavailable</p>
          <button className={control} onClick={reload}>
            Try again
          </button>
        </Panel>
      );
    if (k === "spending")
      return spend?.data ? (
        <Spend
          data={spend.data}
          preferred={preferred}
          budget={money?.trackBudgets === false ? 0 : money?.monthlyBudget || 0}
        />
      ) : (
        <div className="grid min-h-80">
          <WidgetSkeleton />
        </div>
      );
    if (!data)
      return (
        <div className={k === "review" ? "grid min-h-52" : "grid min-h-80"}>
          <WidgetSkeleton />
        </div>
      );
    if (k === "recent") return <Recent data={data} />;
    if (k === "review") return <Review data={data} modules={enabled} />;
    return (
      <Queue
        data={data}
        upcoming={k === "agenda"}
        visibility={k === "agenda" ? agenda : attention}
        busy={busy}
        complete={complete}
      />
    );
  }
  return (
    <div className="space-y-3 sm:space-y-5 pb-6">
      <div className="flex gap-2 items-center">
        <div className="hidden lg:block mr-auto">
          <GlobalModuleSearch variant="header" initialConfig={config} />
        </div>
        <span className="lg:hidden mr-auto font-semibold text-sm">
          Command Center
        </span>
        <button
          className={icon}
          aria-label="Refresh dashboard"
          title="Refresh dashboard"
          onClick={reload}
        >
          <RefreshCw size={16} />
        </button>
        <button
          className={icon}
          aria-pressed={masked}
          aria-label="Privacy mode"
          title="Privacy mode (Alt+P)"
          onClick={privacy}
        >
          {masked ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        {!masked && customize}
      </div>
      <header
        className="relative isolate overflow-hidden rounded-2xl px-4 py-4 sm:rounded-3xl sm:px-8 sm:py-6"
        style={{ color: "#fafaff" }}
      >
        <Sky hour={hour} />
        <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 sm:block">
          <p className="col-span-full text-xs sm:text-sm font-medium opacity-90">
            {now.toLocaleDateString(undefined, {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
          <h1 className="col-span-full text-xl sm:text-4xl tracking-tight font-semibold mt-1 mb-1 sm:mb-2 break-words">
            Good {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}
            {!masked && name ? ", " + name : ""}.
          </h1>
          <p className="text-sm font-medium min-h-5 sm:max-w-[68%] break-words line-clamp-3">
            {masked
              ? "Privacy mode is on"
              : facts ||
                (data
                  ? agenda.visible.length
                    ? "Next up · " + agenda.visible[0].title
                    : "Nothing needs attention right now."
                  : view.name)}
          </p>
          {!masked && canAdd && (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl px-3 h-11 sm:mt-5 text-sm font-semibold hover:opacity-90"
              style={{ color: "#191d3e", background: "#fafaff" }}
              onClick={() => add(true)}
              title="Quick add (Alt+N)"
            >
              <Plus size={17} /> Quick add
            </button>
          )}
        </div>
      </header>
      {capture && !masked && canAdd && (
        <Capture
          modules={enabled}
          today={today}
          currency={preferred}
          onClose={() => add(false)}
          saved={(m) => {
            add(false);
            setUndo("");
            notify(m);
            reload();
          }}
        />
      )}
      {message && !masked && (
        <div
          role="status"
          className="surface px-4 py-2 flex items-center gap-4 text-sm"
        >
          <span>{message}</span>
          {undo && (
            <button
              disabled={busy}
              className="text-accent"
              onClick={() => complete(undo, false)}
            >
              Undo
            </button>
          )}
          <button
            className="ml-auto py-2"
            onClick={() => {
              notify("");
              setUndo("");
            }}
          >
            Dismiss
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className={cn(control, "flex-1 min-w-0 min-h-11 md:hidden")}>
          <span className="sr-only">Dashboard view</span>
          <select
            className="w-full min-w-0 h-11 bg-transparent"
            value={index}
            onChange={(event) => select(Number(event.target.value))}
          >
            {settings.views.map((v, i) => (
              <option key={i} value={i}>
                {masked ? "View " + (i + 1) : v.name}
              </option>
            ))}
          </select>
        </label>
        <nav
          className="hidden md:flex flex-wrap gap-1 max-w-full"
          aria-label="Dashboard views"
        >
          {settings.views.map((v, i) => (
            <button
              key={i}
              className={cn(
                "text-sm font-medium rounded-xl px-3 min-h-11 text-zinc-400 hover:bg-zinc-800 whitespace-nowrap",
                index === i && "text-zinc-50 bg-zinc-800",
              )}
              aria-pressed={i === index}
              onClick={() => select(i)}
            >
              {masked ? "View " + (i + 1) : v.name}
            </button>
          ))}
        </nav>
        {hasPeriod && !masked && (
          <label className={cn(control, "min-h-11 max-w-full")}>
            <CalendarDays size={16} />
            <select
              className="bg-transparent min-w-0 h-11"
              aria-label="Spending and activity period"
              value={rangeName}
              onChange={(e) => choose(e.target.value)}
            >
              {periods.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {hasPeriod && rangeName === "Custom" && !masked && (
        <div className="flex flex-wrap gap-2 items-center text-sm">
          {(["from", "to"] as const).map((which) => (
            <label key={which}>
              {which}{" "}
              <input
                className={control}
                type="date"
                min="1901-01-01"
                max={today}
                value={range[which]}
                onChange={(e) => change({ ...range, [which]: e.target.value })}
              />
            </label>
          ))}
          {!valid && (
            <p role="alert">Choose up to 366 days ending today or earlier.</p>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {available.map((k) => (
          <Fragment key={k}>
            {!masked && view.headings[k] && (
              <h2 className="col-span-full text-xl font-semibold mt-3">
                {view.headings[k]}
              </h2>
            )}
            <div className={cn("min-w-0", spans[size(view, k)])}>
              {panel(k)}
            </div>
          </Fragment>
        ))}
      </div>
      {!available.length && (
        <p className="text-zinc-400">Customize this view to add widgets.</p>
      )}
      {data && !masked && (
        <p className="text-xs text-zinc-400">
          Updated{" "}
          {new Date(data.asOf).toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
          })}{" "}
          · {zone} · Dates apply to spending and activity. Reminders stay
          current.
        </p>
      )}
    </div>
  );
}
