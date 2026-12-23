"use client";
import { useRef, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  FileCheck2,
  LockKeyhole,
  Plus,
  Search,
  ShieldCheck,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  annualCost,
  timeline,
  categories,
  milestones,
  nextDue,
  openClaim,
  state,
  type Item,
} from "@/lib/insurance/model";
import { Coast } from "./Coast";
import {
  dateLabel,
  field,
  kinds,
  money,
  primary,
  relative,
  secondary,
  TypeIcon,
  PolicySelect,
  type Open,
} from "./shared";

const hero =
  "relative isolate overflow-hidden rounded-3xl bg-(--ink-panel) p-6 text-(--ink-text) @2xl:p-8";
const tabs = {
  Policies: WalletCards,
  Schedule: CalendarDays,
  Claims: FileCheck2,
  Nominees: UsersRound,
};
type Tab = keyof typeof tabs;
const catalog = "grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3 @7xl:grid-cols-4";
const interactive =
  "surface min-w-0 text-left transition-colors hover:border-accent hover:ring-1 hover:ring-accent/50";
export function Portfolio({
  items,
  today,
  open,
}: {
  items: Item[];
  today: string;
  open: Open;
}) {
  const [tab, setTab] = useState<Tab>("Policies");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [category, setCategory] = useState("");
  const [unit, setUnit] = useState("");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [history, setHistory] = useState(false);
  const views = useRef<HTMLElement>(null);
  function showView(view: Tab) {
    setTab(view);
    if (view === "Schedule") setHistory(false);
    setOnlyOpen(view === "Claims");
    views.current?.scrollIntoView?.({ block: "start" });
    views.current
      ?.querySelectorAll("button")
      [Object.keys(tabs).indexOf(view)]?.focus({ preventScroll: true });
  }
  const currencies = [...new Set(items.map((i) => i.payload.currency))];
  const currency =
    currencies.find((c) => c === unit) ??
    items.find((i) => state(i.payload, today) === "Active")?.payload.currency ??
    currencies[0];
  const active = items.filter(
    ({ payload: p }) => state(p, today) === "Active" && p.currency === currency,
  );
  const events = items
    .flatMap((item) =>
      milestones(item.payload, today).map((event) => ({ ...event, item })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const claims = items
    .flatMap((item) =>
      item.payload.claims.map((claim, index) => ({ item, index, claim })),
    )
    .sort(
      (a, b) =>
        Number(openClaim(b.claim)) - Number(openClaim(a.claim)) ||
        b.claim.date.localeCompare(a.claim.date),
    );
  const openClaims = claims.filter(
    ({ claim, item }) => item.payload.currency === currency && openClaim(claim),
  );
  const visibleClaims = onlyOpen ? openClaims : claims;
  const nominees = items.flatMap((item) =>
    item.payload.nominees.map((n) => ({ ...n, item })),
  );
  const payments = items
    .flatMap((item) =>
      item.payload.payments.map((payment, index) => ({ item, payment, index })),
    )
    .sort((a, b) => b.payment.paid.localeCompare(a.payment.paid));
  const shown = items.filter(
    ({ payload: p }) =>
      (!filter || state(p, today) === filter) &&
      (!category || p.category === category) &&
      [
        p.name,
        p.number,
        p.insurer,
        p.holder,
        p.insured,
        ...p.nominees.map((n) => n.name),
      ].some((v) => v.toLowerCase().includes(search.trim().toLowerCase())),
  );
  function add() {
    open({ view: "new", category: "Life" });
  }
  function details(item: Item) {
    open({ view: "details", item });
  }
  function dateRows(list: typeof events) {
    return list.map(({ date, kind, item, index }) => {
      const d = new Date(date);
      const p = item.payload;
      return (
        <button
          className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-3 text-left hover:text-accent @xs/dates:grid-cols-[auto_minmax(0,1fr)_auto_auto] @md/dates:gap-x-3"
          key={item._id + kind + index}
          onClick={() =>
            kind === "Premium"
              ? open({ view: "payment", item })
              : kind === "Follow-up"
                ? open({ view: "claim", item, index })
                : details(item)
          }
        >
          <span className="row-span-2 @xs/dates:row-span-1 grid w-12 shrink-0 justify-items-center rounded-xl bg-zinc-800/65 py-1">
            <span className="text-xs font-medium uppercase text-zinc-300">
              {d.toLocaleDateString("en", { month: "short", timeZone: "UTC" })}
            </span>
            <strong className="text-lg">{d.getUTCDate()}</strong>
          </span>
          <span className="min-w-0 flex-1">
            <span
              className="line-clamp-2 font-semibold [overflow-wrap:break-word]"
              title={p.name}
            >
              {p.name}
            </span>
            <span className="text-xs text-zinc-400">
              {kind === "Follow-up"
                ? "Claim follow-up"
                : kind === "Waiting"
                  ? "Waiting begins"
                  : kind}{" "}
              · {d.getUTCFullYear()}
            </span>
            {kind === "Follow-up" && index !== undefined && (
              <span
                className="block truncate text-xs text-zinc-300"
                title={p.claims[index].title}
              >
                {p.claims[index].title}
              </span>
            )}
          </span>
          <span className="col-start-2 row-start-2 flex flex-wrap items-center gap-x-2 text-xs font-medium @xs/dates:col-start-auto @xs/dates:row-start-auto @xs/dates:block @xs/dates:max-w-32 @xs/dates:text-right @xs/dates:text-sm">
            {kind === "Premium"
              ? money(p.premium, p.currency)
              : (kind === "Income" || kind === "Money-back") && p.payoutAmount
                ? money(p.payoutAmount, p.currency)
                : kind === "Maturity" && p.benefit
                  ? money(p.benefit, p.currency)
                  : null}
            <span
              className={cn(
                "block text-xs",
                date < today
                  ? "text-danger"
                  : date === today
                    ? "text-warning"
                    : "text-zinc-300",
              )}
            >
              {relative(date, today)}
            </span>
          </span>
          <ChevronRight
            size={15}
            className="col-start-3 row-span-2 row-start-1 @xs/dates:col-start-auto @xs/dates:row-span-1 @xs/dates:row-start-auto text-zinc-400"
          />
        </button>
      );
    });
  }
  return (
    <section className="insurance-workspace @container mx-auto space-y-5 pt-2 pb-6 lg:pt-0 text-sm text-zinc-50 tabular-nums [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-bold @2xl:text-4xl">Insurance</h1>
          <span className="hidden items-center gap-1.5 rounded-full border border-zinc-800 px-2.5 py-1 text-xs text-zinc-400 @md:flex">
            <LockKeyhole size={12} />
            Private
          </span>
        </div>
        <button className={primary} onClick={add}>
          <Plus size={18} />
          Add policy
        </button>
      </header>
      {!items.length ? (
        <>
          <div
            className={cn(hero, "min-h-80 pb-[42cqw] @2xl:min-h-64 @2xl:pb-8")}
          >
            <Coast />
            <div className="relative max-w-md space-y-3 @2xl:w-[48%]">
              <ShieldCheck className="mb-5 text-(--ink-chart)" size={32} />
              <h2 className="text-2xl font-semibold tracking-tight @2xl:text-3xl">
                All your policies in one place
              </h2>
              <p className="max-w-sm text-base leading-relaxed opacity-85">
                See what’s covered, when premiums are due and who to contact for
                a claim.
              </p>
            </div>
          </div>
          <div>
            <h2 className="mb-4 text-lg font-semibold">
              Choose a policy to get started
            </h2>
            <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
              {categories.map((c) => (
                <button
                  className={cn(interactive, "group p-4 @5xl:p-5")}
                  key={c}
                  onClick={() => open({ view: "new", category: c })}
                >
                  <span className="mb-4 flex justify-between">
                    <TypeIcon category={c} />
                    <ArrowUpRight
                      className="text-zinc-400 group-hover:text-accent"
                      size={18}
                    />
                  </span>
                  <strong className="block text-base">{c}</strong>
                  <span className="text-xs text-zinc-400 @md:text-sm">
                    {kinds[c][2]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] @5xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <div
              className={cn(
                hero,
                "flex min-h-56 flex-col justify-between gap-9 p-5 @2xl:p-5 @5xl:p-7",
              )}
            >
              <div className="absolute right-0 top-0 bottom-20 w-[68%] max-w-[31rem] @md:w-[76%]">
                <Coast />
              </div>
              <div className="relative mr-auto [text-shadow:0_1px_5px_var(--ink-panel)]">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  <ShieldCheck size={18} className="text-(--ink-chart)" />
                  Active coverage
                  {currencies.length > 1 && (
                    <PolicySelect
                      aria-label="Summary currency"
                      className="rounded-lg bg-(--ink-panel) pl-2 text-base pointer-fine:text-sm"
                      value={currency}
                      onChange={(e) => setUnit(e.target.value)}
                    >
                      {currencies.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </PolicySelect>
                  )}
                </div>
                <p className="mt-2 text-3xl font-semibold tracking-tight @md:text-4xl @4xl:text-[2.6rem]">
                  {money(
                    active.reduce((sum, { payload: p }) => sum + p.cover, 0),
                    currency,
                  )}
                </p>
                <p className="mt-1 text-xs opacity-80">
                  {active.length} active{" "}
                  {active.length === 1 ? "policy" : "policies"} · {currency}
                </p>
              </div>
              <div className="relative flex flex-wrap gap-x-7 gap-y-2 border-t border-(--ink-text)/15 pt-3">
                <div>
                  <span className="text-xs opacity-80">Annualized premium</span>
                  <p className="text-lg font-semibold">
                    {money(
                      active.reduce(
                        (sum, { payload: p }) => sum + annualCost(p, today),
                        0,
                      ),
                      currency,
                    )}
                  </p>
                </div>
                <button
                  className="min-h-11 text-left hover:text-(--ink-chart)"
                  aria-label={`Open claims ${openClaims.length} · ${currency}`}
                  onClick={() => showView("Claims")}
                >
                  <span className="text-xs opacity-80">Open claims</span>
                  <span className="flex items-center gap-2 text-lg font-semibold">
                    {openClaims.length}
                    <ArrowUpRight size={15} />
                  </span>
                </button>
              </div>
            </div>
            <div className="surface @container/dates min-w-0 px-4 py-2 @md:px-5">
              <div className="flex min-h-11 items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <CalendarDays className="text-accent" size={18} />
                  Key dates
                </h2>
                {events.length > 3 && (
                  <button
                    className="min-h-11 font-medium text-accent"
                    onClick={() => showView("Schedule")}
                  >
                    View all ({events.length})
                  </button>
                )}
              </div>
              {events.length ? (
                <div className="divide-y divide-zinc-800">
                  {dateRows(events.slice(0, 3))}
                </div>
              ) : (
                <p className="py-6 text-zinc-400">
                  No dates scheduled. Add a premium due date, expiry or maturity
                  in policy details.
                </p>
              )}
            </div>
          </div>
          <nav
            ref={views}
            aria-label="Insurance views"
            className="flex scroll-mt-16 border-b border-zinc-800 lg:scroll-mt-4 @md:gap-5"
          >
            {(Object.keys(tabs) as Tab[]).map((t) => {
              const Icon = tabs[t];
              return (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => {
                    setTab(t);
                    setOnlyOpen(false);
                  }}
                  className={cn(
                    "flex min-h-12 flex-1 flex-col items-center justify-center gap-1 border-b-2 pb-2 text-xs font-semibold @md:flex-none @md:flex-row @md:gap-2 @md:text-sm",
                    tab === t
                      ? "border-accent text-accent"
                      : "border-transparent text-zinc-400 hover:text-zinc-100",
                  )}
                >
                  <Icon size={17} />
                  {t}
                </button>
              );
            })}
          </nav>
          {tab === "Policies" && (
            <>
              <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-[1fr_auto_auto]">
                <label className="relative col-span-full @2xl:col-span-1">
                  <Search
                    className="absolute left-3 top-3.5 text-zinc-400"
                    size={16}
                  />
                  <input
                    className={cn(field, "pl-10")}
                    type="search"
                    aria-label="Search policies"
                    placeholder="Search policies, numbers or people"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <PolicySelect
                  aria-label="Policy type"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">All types</option>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </PolicySelect>
                <PolicySelect
                  aria-label="Policy status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="">All statuses</option>
                  {["Active", "Upcoming", "Expired", "Matured", "Archived"].map(
                    (c) => (
                      <option key={c}>{c}</option>
                    ),
                  )}
                </PolicySelect>
              </div>
              {!shown.length && (
                <button
                  className={secondary}
                  onClick={() => {
                    setSearch("");
                    setFilter("");
                    setCategory("");
                  }}
                >
                  No matches · Clear filters
                </button>
              )}
              <div className={catalog}>
                {shown.map((item) => {
                  const p = item.payload,
                    s = state(p, today),
                    due = nextDue(p),
                    plan = timeline(p, today);
                  return (
                    <button
                      key={item._id}
                      onClick={() => details(item)}
                      className={cn(
                        interactive,
                        "group flex flex-col gap-5 p-5",
                      )}
                    >
                      <span className="flex w-full items-center gap-3">
                        <TypeIcon category={p.category} />
                        <span className="flex-1 text-sm font-medium text-zinc-300">
                          {p.category}
                          {plan && s === "Active" && " · " + plan.phase}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-xs font-medium",
                            s === "Active"
                              ? "bg-success/10 text-success"
                              : s === "Expired"
                                ? "bg-danger/10 text-danger"
                                : "bg-zinc-800 text-zinc-300",
                          )}
                        >
                          {s}
                        </span>
                      </span>
                      <span>
                        <strong className="block text-lg tracking-tight group-hover:text-accent">
                          {p.name}
                        </strong>
                        <span className="text-zinc-400">
                          {p.insurer}
                          {p.number && " · •••• " + p.number.slice(-4)}
                        </span>
                      </span>
                      <span className="mt-auto flex w-full flex-wrap gap-2 [&>span]:grow [&>span]:basis-auto [&>span]:max-w-full">
                        <span>
                          <span className="block text-xs text-zinc-400">
                            Sum insured
                          </span>
                          <strong className="text-base">
                            {p.cover ? money(p.cover, p.currency) : "—"}
                          </strong>
                        </span>
                        <span>
                          <span className="block text-xs text-zinc-400">
                            {p.frequency} premium
                          </span>
                          <strong className="text-base">
                            {p.premium ? money(p.premium, p.currency) : "—"}
                          </strong>
                        </span>
                      </span>
                      <span
                        className={cn(
                          "flex w-full items-center justify-between border-t border-zinc-800 pt-3 text-xs font-medium",
                          due && due < today ? "text-danger" : "text-zinc-300",
                        )}
                      >
                        {due
                          ? "Premium due " + dateLabel(due)
                          : plan?.nextPayout
                            ? (plan.termType === "Income"
                                ? "Income"
                                : "Money back") +
                              " · " +
                              dateLabel(plan.nextPayout)
                            : p.maturity
                              ? "Maturity · " + dateLabel(p.maturity)
                              : p.expiry
                                ? "Expiry · " + dateLabel(p.expiry)
                                : "Policy details"}
                        <ChevronRight size={16} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {tab === "Schedule" && (
            <>
              <div className="grid grid-cols-2 gap-2 @md:flex">
                {["Upcoming & overdue", "Payment history"].map((t, i) => (
                  <button
                    key={t}
                    className={cn(
                      secondary,
                      "px-2 text-xs @md:px-4 @md:text-sm",
                      history === !!i && "border-accent text-accent",
                    )}
                    aria-pressed={history === !!i}
                    onClick={() => setHistory(!!i)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="surface @container/dates divide-y divide-zinc-800 px-4 py-2">
                {history ? (
                  payments.length ? (
                    payments.map(({ item, index, payment }) => (
                      <button
                        className="flex w-full items-center justify-between gap-4 py-4 text-left hover:text-accent"
                        key={item._id + index}
                        onClick={() => open({ view: "payment", item, index })}
                      >
                        <span>
                          {item.payload.name}
                          <small className="block text-xs text-zinc-400">
                            Paid {dateLabel(payment.paid)} · Due{" "}
                            {dateLabel(payment.due)}
                          </small>
                        </span>
                        <strong>
                          {money(payment.amount, item.payload.currency)}
                        </strong>
                      </button>
                    ))
                  ) : (
                    <p className="py-4">
                      Open a policy to record your first payment.
                    </p>
                  )
                ) : events.length ? (
                  dateRows(events)
                ) : (
                  <p className="py-4">No upcoming or overdue dates.</p>
                )}
              </div>
            </>
          )}
          {tab === "Claims" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">
                  Claims ({visibleClaims.length})
                </h2>
                <button
                  className={secondary}
                  onClick={() =>
                    open({
                      view: "claim",
                      item:
                        (onlyOpen
                          ? items.find((i) => i.payload.currency === currency)
                          : undefined) ?? items[0],
                    })
                  }
                >
                  <Plus size={16} />
                  Add claim
                </button>
              </div>
              {onlyOpen && (
                <div className="flex items-center gap-2 justify-between flex-wrap">
                  <span className="text-zinc-300">
                    {openClaims.length ? "Open claims" : "No open claims"} ·{" "}
                    {currency}
                  </span>
                  <button
                    className={secondary}
                    onClick={() => setOnlyOpen(false)}
                  >
                    Show all claims
                  </button>
                </div>
              )}
              {!onlyOpen && !claims.length && (
                <p className="text-zinc-300">
                  Record a submitted claim to track follow-ups, status and
                  payouts.
                </p>
              )}
              <div className={catalog}>
                {visibleClaims.map(({ item, index, claim: c }) => (
                  <button
                    className={cn(interactive, "space-y-3 p-5")}
                    key={item._id + index}
                    onClick={() => open({ view: "claim", item, index })}
                  >
                    <span className="flex flex-wrap justify-between gap-2 text-xs">
                      <span
                        className={
                          openClaim(c) ? "text-warning" : "text-zinc-300"
                        }
                      >
                        {c.status}
                      </span>
                      {dateLabel(c.date)}
                    </span>
                    <strong className="block text-base">{c.title}</strong>
                    <span className="block text-zinc-300">
                      {item.payload.name} ·{" "}
                      {money(c.amount, item.payload.currency)}
                    </span>
                    <span className="block text-success">
                      Received {money(c.received, item.payload.currency)}
                    </span>
                    {c.followUp && openClaim(c) && (
                      <span className="block">
                        Follow up · {dateLabel(c.followUp)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}
          {tab === "Nominees" && (
            <>
              {!nominees.length && (
                <p className="text-zinc-300">
                  Open a policy and choose Edit to add nominees and their
                  shares.
                </p>
              )}
              <div className={catalog}>
                {nominees.map(({ item, name, relation, share }, i) => (
                  <button
                    key={i}
                    className={cn(interactive, "p-5")}
                    onClick={() => details(item)}
                  >
                    <span className="flex justify-between gap-2 font-semibold">
                      {name}
                      <span className="text-accent">{share}%</span>
                    </span>
                    <span className="mt-2 block text-zinc-300">
                      {relation && relation + " · "}
                      {item.payload.name}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
