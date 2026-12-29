"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  Clock3,
  Inbox,
  Mail,
  MailOpen,
  RefreshCw,
  X,
} from "lucide-react";
import Link from "@/components/shell/AdminNavigation";
import Dialog from "@/components/ui/Dialog";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import type { InboxPage, InboxAction } from "@/lib/notifications/contracts";
import { isSourceId, sourceCatalog } from "@/lib/notifications/catalog";
import {
  btn,
  linkBtn,
  timestamp,
} from "@/components/settings/notifications/controls";

const InboxContext = createContext<{ open: () => void; count: number }>({
  open: () => {},
  count: 0,
});
export function InboxButton({
  mobile = false,
  collapsed = false,
}: {
  mobile?: boolean;
  collapsed?: boolean;
}) {
  const { open, count } = useContext(InboxContext);
  const Icon = count ? BellRing : Bell;
  return (
    <button
      type="button"
      onClick={open}
      aria-label={
        count ? "Notifications, " + count + " unread" : "Notifications inbox"
      }
      className={cn(
        "flex min-h-11 shrink-0 items-center rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800",
        mobile ? "size-12 justify-center" : "w-full gap-3 px-3",
      )}
    >
      <span className="relative">
        <Icon
          size={mobile ? 18 : 16}
          className={count ? "text-accent" : undefined}
        />
        {count > 0 && (mobile || collapsed) && (
          <span className="absolute -right-1 -top-1 size-2 rounded-full bg-accent" />
        )}
      </span>
      {!mobile && !collapsed && (
        <>
          <span>Inbox</span>
          {count > 0 && (
            <span className="ml-auto rounded-full bg-accent/15 px-2 text-xs font-medium text-accent">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </>
      )}
    </button>
  );
}
const endpoint = "/api/notifications/inbox";
async function read(
  view: string,
  signal?: AbortSignal,
  cursor?: string,
): Promise<InboxPage> {
  const query = new URLSearchParams({ view });
  if (cursor) query.set("cursor", cursor);
  const response = await fetch(endpoint + "?" + query, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("Inbox unavailable");
  return (await response.json()).data;
}
export function InboxProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) return;
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const data = await read("count", controller.signal);
        if (!controller.signal.aborted) setCount(data.unread);
      } catch {
        /* The full inbox displays a retry if offline. */
      }
    };
    void refresh();
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [open]);
  return (
    <InboxContext.Provider value={{ count, open: () => setOpen(true) }}>
      {children}
      {open && <InboxPanel close={() => setOpen(false)} onCount={setCount} />}
    </InboxContext.Provider>
  );
}

function InboxPanel({
  close,
  onCount,
}: {
  close: () => void;
  onCount: (n: number) => void;
}) {
  const [page, setPage] = useState<InboxPage>();
  const [view, setView] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const seq = useRef(0);
  const load = useCallback(
    async (cursor?: string) => {
      const n = ++seq.current;
      setError("");
      setBusy(true);
      try {
        const data = await read(view, undefined, cursor);
        if (n !== seq.current) return;
        setPage((prev) =>
          cursor && prev
            ? { ...data, items: [...prev.items, ...data.items] }
            : data,
        );
        onCount(data.unread);
      } catch {
        if (n === seq.current)
          setError("Couldn’t load notifications. Try refreshing.");
      } finally {
        if (n === seq.current) setBusy(false);
      }
    },
    [view, onCount],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function act(action: InboxAction, id?: string) {
    setBusy(true);
    setNote("");
    setError("");
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          id,
          zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      if (!res.ok) {
        setError(
          res.status === 409
            ? "This alert has changed. Refresh to check its status."
            : "Couldn’t update the inbox.",
        );
        return;
      }
      if (action === "snooze" || action === "complete") {
        window.dispatchEvent(new Event("lifeos-reminders-changed"));
        setNote(
          action === "complete"
            ? "Reminder completed."
            : "Snoozed for 10 minutes.",
        );
      }
      await load();
    } catch {
      setError("Couldn’t update the inbox.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      isOpen
      onClose={close}
      aria-label="Notification inbox"
      className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden"
    >
      <div className="flex items-center gap-3 p-4 pb-1">
        <Inbox className="text-accent" size={22} />
        <h2 className="flex-1 text-lg font-semibold">Inbox</h2>
        <button
          className={cn(btn, "min-w-11")}
          aria-label="Refresh inbox"
          disabled={busy}
          onClick={() => load()}
        >
          <RefreshCw size={16} />
        </button>
        <button
          className={cn(btn, "min-w-11")}
          aria-label="Close inbox"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      <fieldset disabled={busy} className="flex min-h-0 min-w-0 flex-col">
        <div className="flex flex-wrap items-center gap-x-4 border-b border-zinc-800 px-4">
          {["all", "unread"].map((tab) => (
            <button
              key={tab}
              aria-pressed={tab === view}
              className={cn(
                linkBtn,
                "min-w-11 border-b-2 sm:min-w-0",
                view === tab
                  ? "border-accent text-accent"
                  : "border-transparent",
              )}
              onClick={() => {
                if (tab !== view) {
                  setPage(undefined);
                  setView(tab);
                  setNote("");
                }
              }}
            >
              {tab === "all" ? "All" : "Unread"}
            </button>
          ))}
          {!!page?.unread && (
            <button
              className={cn(linkBtn, "ml-auto")}
              onClick={() => act("read_all")}
            >
              <CheckCheck size={16} />
              Mark all read
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="p-4 text-sm text-danger">
            {error}
          </p>
        )}
        {note && (
          <p role="status" className="px-4 pt-3 text-sm text-success">
            {note}
          </p>
        )}
        <div
          className="min-h-0 overflow-y-auto divide-y divide-zinc-800"
          aria-busy={busy}
        >
          {!page && !error && (
            <div
              role="status"
              aria-label="Loading notifications"
              className="motion-safe:animate-pulse space-y-4 p-4"
            >
              <SkeletonBlock className="h-20 w-full" />
              <SkeletonBlock className="h-20 w-full" />
            </div>
          )}
          {page && !page.items.length && (
            <p className="px-4 py-12 text-center text-sm text-zinc-400">
              {view === "all"
                ? "Your notifications will appear here."
                : "You’re all caught up."}
            </p>
          )}
          {page?.items.map((item) => (
            <article
              key={item.id}
              className={cn(
                "px-4 pt-4 pb-1 text-sm [overflow-wrap:anywhere]",
                !item.read && "bg-accent/5",
              )}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                {!item.read && (
                  <span
                    className="size-2 rounded-full bg-accent"
                    aria-label="Unread"
                  />
                )}
                {isSourceId(item.module_type) &&
                  sourceCatalog[item.module_type].label}
                <span className="ml-auto">{timestamp(item.created_at)}</span>
              </div>
              <Link
                className="mt-1 block font-semibold hover:underline"
                href={item.href}
                onClick={() => {
                  if (!item.read) void act("read", item.id);
                  close();
                }}
              >
                {item.title}
              </Link>
              <p className="mt-1 whitespace-pre-line text-zinc-400">
                {item.body}
              </p>
              <div className="flex flex-wrap items-center gap-x-1 sm:gap-x-3">
                {!item.resolved && item.module_type === "reminder" && (
                  <button
                    className={cn(linkBtn, "text-success")}
                    onClick={() => act("complete", item.id)}
                  >
                    <Check size={15} />
                    Complete
                  </button>
                )}
                {!item.resolved && (
                  <button
                    className={linkBtn}
                    onClick={() => act("snooze", item.id)}
                  >
                    <Clock3 size={15} />
                    <span className="sr-only sm:not-sr-only">Snooze </span>10
                    min
                  </button>
                )}
                <button
                  className={cn(linkBtn, "ml-auto min-w-11 justify-center")}
                  aria-label={item.read ? "Mark unread" : "Mark read"}
                  onClick={() => act(item.read ? "unread" : "read", item.id)}
                >
                  {item.read ? <Mail size={16} /> : <MailOpen size={16} />}
                </button>
                <button
                  className={cn(linkBtn, "min-w-11 justify-center")}
                  aria-label="Dismiss"
                  onClick={() => act("dismiss", item.id)}
                >
                  <X size={16} />
                </button>
              </div>
            </article>
          ))}
          {page?.next && (
            <button
              className={cn(linkBtn, "w-full justify-center")}
              onClick={() => load(page.next)}
            >
              Load older notifications
            </button>
          )}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 px-4 text-xs text-zinc-400">
        <span>Past 90 days</span>
        <Link
          className={linkBtn}
          href="/admin/settings?tab=notifications"
          onClick={close}
        >
          Notification settings
        </Link>
      </div>
    </Dialog>
  );
}
