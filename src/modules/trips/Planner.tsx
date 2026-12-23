"use client";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Download,
  Luggage,
  MapPin,
  NotebookPen,
  Pencil,
  Plus,
  Route,
  Ticket,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { distance, shift } from "@/lib/dashboard/period";
import { cn } from "@/lib/utils";
import {
  countdown,
  duration,
  essentialItems,
  makeItem,
  groups,
  money,
  pretty,
  range,
  stats,
  type Dated,
  type Item,
  type Trip,
} from "./model";
import { Action, Cover, Hint, IconButton, input, Meter, panel } from "./ui";
import { downloadItinerary } from "./offline";
import type { EditorState } from "./Editor";

const sections = {
  Itinerary: Route,
  Bookings: Ticket,
  Packing: Luggage,
  Budget: Wallet,
  Notes: NotebookPen,
};
type Section = keyof typeof sections;
type Edit = (e: EditorState) => void;
function DayPicker({
  trip,
  day,
  select,
}: {
  trip: Trip;
  day: string;
  select: (date: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-900 p-2">
      <div className="flex min-w-52 flex-1 items-center justify-between gap-1">
        <IconButton
          label="Previous day"
          disabled={day <= trip.start}
          onClick={() => select(shift(day, -1))}
        >
          <ChevronLeft size={18} />
        </IconButton>
        <div className="text-center">
          <p className="text-sm font-semibold">
            Day {distance(trip.start, day) + 1} of {duration(trip)}
          </p>
          <p className="text-xs text-zinc-400">
            {new Date(day).toLocaleDateString("en-GB", {
              timeZone: "UTC",
              weekday: "long",
            })}
          </p>
        </div>
        <IconButton
          label="Next day"
          disabled={day >= trip.end}
          onClick={() => select(shift(day, 1))}
        >
          <ChevronRight size={18} />
        </IconButton>
      </div>
      <input
        type="date"
        aria-label="Jump to date"
        className={cn(input, "w-auto grow basis-44 text-center @xl:max-w-52")}
        value={day}
        min={trip.start}
        max={trip.end}
        onChange={(e) => {
          if (e.target.value >= trip.start && e.target.value <= trip.end)
            select(e.target.value);
        }}
      />
    </div>
  );
}
function EntryRow({ e, trip, edit }: { e: Dated; trip: Trip; edit: Edit }) {
  const booking = e.kind === "Booking" ? e : null;
  const scheduled = e.kind === "Expense" ? null : e;
  return (
    <article className={cn(panel, "p-4 @xl:p-5")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-zinc-300">
            {scheduled?.time && (
              <span className="flex items-center gap-1.5 font-semibold tabular-nums text-zinc-100">
                <Clock3 size={14} />
                {scheduled.time}
              </span>
            )}
            <span className="text-accent">
              {e.kind === "Activity" ? "Activity" : e.category}
            </span>
            {booking && (
              <span
                className={cn(
                  "rounded-md px-2 py-1",
                  booking.status === "Confirmed"
                    ? "bg-success/10 text-success"
                    : booking.status === "Pending"
                      ? "bg-warning/10 text-warning"
                      : "bg-zinc-800 text-zinc-300",
                )}
              >
                {booking.status}
              </span>
            )}
          </div>
          <h4 className="mt-1.5 font-semibold tracking-tight">{e.title}</h4>
        </div>
        <IconButton
          label={"Edit " + e.title}
          onClick={() => edit({ kind: e.kind, entry: e })}
          className="-mr-2 -mt-2"
        >
          <Pencil size={16} />
        </IconButton>
      </div>
      {scheduled?.place && (
        <a
          className="mt-2 inline-flex min-h-8 items-center gap-1.5 text-sm text-zinc-300 hover:underline"
          href={
            "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent(scheduled.place)
          }
          target="_blank"
          rel="noreferrer"
        >
          <MapPin size={15} className="shrink-0" />
          {scheduled.place}
          <ArrowUpRight size={14} className="shrink-0" />
        </a>
      )}
      {scheduled?.notes && (
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
          {scheduled.notes}
        </p>
      )}
      {(booking || e.cost > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-zinc-800 pt-3 text-sm text-zinc-300">
          {booking?.end && <span>Until {pretty(booking.end, true)}</span>}
          {booking?.reference && (
            <span>
              Ref{" "}
              <code className="select-all text-zinc-100">
                {booking.reference}
              </code>
            </span>
          )}
          {booking?.link && (
            <a
              href={booking.link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-8 items-center gap-1 text-accent hover:underline"
            >
              Booking <ExternalLink size={14} />
            </a>
          )}
          {!!e.cost && (
            <span
              className={cn(
                "ml-auto font-semibold tabular-nums",
                booking?.status === "Cancelled" && "line-through",
              )}
            >
              {money(trip, e.cost)}
            </span>
          )}
        </div>
      )}
    </article>
  );
}
function Packing({
  items,
  packed,
  update,
  edit,
  busy,
}: {
  items: Item[];
  packed: number;
  update: (items: Item[]) => void;
  edit: Edit;
  busy: boolean;
}) {
  const [hide, setHide] = useState(false);
  const missing = essentialItems.filter(
    (e) => !items.some((i) => i.title.toLowerCase() === e.title.toLowerCase()),
  );
  return (
    <>
      <div className={cn(panel, "space-y-3 p-4")}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium">
            {packed} of {items.length} packed
          </span>
          <label className="flex min-h-9 cursor-pointer items-center gap-2 text-zinc-300">
            <input
              className="size-4 accent-accent"
              type="checkbox"
              checked={hide}
              onChange={(e) => setHide(e.target.checked)}
            />
            Hide packed
          </label>
        </div>
        {!!items.length && (
          <Meter label="Packed items" value={packed} max={items.length} />
        )}
        {!!missing.length && (
          <Action
            secondary
            className="w-full"
            disabled={busy}
            onClick={() => update(missing.map(makeItem))}
          >
            <Plus size={16} />
            Add essentials ({missing.length})
          </Action>
        )}
      </div>
      {!items.length ? (
        <Hint>
          Start with essentials like ID, chargers and medication, or add your
          own items.
        </Hint>
      ) : (
        packed === items.length && <Hint>All packed. Safe travels!</Hint>
      )}
      {groups.map((group) => {
        const rows = items.filter(
          (i) => i.category === group && (!hide || !i.packed),
        );
        return (
          !!rows.length && (
            <section key={group} className={panel}>
              <h3 className="border-b border-zinc-800 bg-zinc-900 px-4 py-3 text-sm font-semibold">
                {group}
              </h3>
              <div className="divide-y divide-zinc-800">
                {rows.map((i) => (
                  <div key={i.id} className="flex items-center gap-2 pl-4 pr-1">
                    <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
                      <input
                        aria-label={i.title}
                        type="checkbox"
                        checked={i.packed}
                        disabled={busy}
                        onChange={() => update([{ ...i, packed: !i.packed }])}
                        className="size-5 shrink-0 accent-accent [color-scheme:dark] [.light_&]:[color-scheme:light]"
                      />
                      <span
                        className={cn(
                          "text-sm font-medium",
                          i.packed && "text-zinc-400 line-through",
                        )}
                      >
                        {i.title}
                        {i.quantity > 1 && ` × ${i.quantity}`}
                      </span>
                    </label>
                    <IconButton
                      label={"Edit " + i.title}
                      onClick={() => edit({ kind: "Item", entry: i })}
                    >
                      <Pencil size={15} />
                    </IconButton>
                  </div>
                ))}
              </div>
            </section>
          )
        );
      })}
    </>
  );
}
function SummaryLink({
  icon: Icon,
  title,
  detail,
  onClick,
  progress,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  onClick: () => void;
  progress?: [number, number];
}) {
  return (
    <button
      className="block w-full cursor-pointer space-y-3 p-4 text-left hover:bg-zinc-900"
      onClick={onClick}
    >
      <span className="flex items-center gap-3">
        <Icon size={18} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="text-sm text-zinc-300">{detail}</span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-zinc-400" />
      </span>
      {progress && progress[1] > 0 && (
        <Meter label={title} value={progress[0]} max={progress[1]} />
      )}
    </button>
  );
}
export function Planner({
  trip,
  today,
  back,
  edit,
  save,
  busy,
}: {
  trip: Trip;
  today: string;
  back: () => void;
  edit: Edit;
  save: (t: Trip) => void;
  busy: boolean;
}) {
  const [tab, setTab] = useState<Section>("Itinerary");
  const [selected, setSelected] = useState(today);
  const day =
    selected < trip.start || selected > trip.end ? trip.start : selected;
  const [all, setAll] = useState(false);
  const { dated, items, packed, bookings, costs, total } = stats(trip);
  const pending = bookings.filter((b) => b.status === "Pending").length;
  const confirmed = bookings.filter((b) => b.status === "Confirmed").length;
  const remaining = Math.round((trip.budget - total) * 100) / 100;
  const rows =
    tab === "Budget"
      ? costs
      : tab === "Bookings"
        ? bookings
        : dated.filter(
            (e) =>
              e.kind !== "Expense" &&
              !(e.kind === "Booking" && e.status === "Cancelled") &&
              (all ||
                e.date === day ||
                (e.kind === "Booking" && e.date < day && e.end >= day)),
          );
  const kind = (
    {
      Itinerary: "Activity",
      Bookings: "Booking",
      Packing: "Item",
      Budget: "Expense",
      Notes: "Notes",
    } as const
  )[tab];
  const choose = (section: Section) => {
    setTab(section);
    document
      .getElementById("trip-sections")
      ?.scrollIntoView({ block: "nearest" });
  };
  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-2">
        <Action
          className="-ml-3 bg-transparent text-zinc-200 hover:bg-zinc-900"
          onClick={back}
        >
          <ArrowLeft size={17} />
          All trips
        </Action>
        <Action secondary onClick={() => edit({ kind: "Trip" })}>
          <Pencil size={16} />
          Edit trip
        </Action>
      </header>
      <section className="relative isolate overflow-hidden rounded-3xl border border-zinc-800">
        <Cover cover={trip.cover} priority />
        <div className="absolute inset-0 bg-linear-to-t from-zinc-950 via-zinc-950/65 to-transparent @2xl:bg-linear-to-r @2xl:from-zinc-950/95 @2xl:via-zinc-950/60" />
        <div className="relative px-5 pb-6 pt-20 @2xl:p-10 @5xl:py-14">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em]">
            <Route size={16} />
            {countdown(trip, today)}
          </div>
          <h1 className="my-3 max-w-4xl text-3xl font-semibold @2xl:text-5xl">
            {trip.title}
          </h1>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-zinc-100">
            {trip.title !== trip.destination && (
              <span className="flex items-center gap-2">
                <MapPin className="shrink-0" size={16} />
                {trip.destination}
              </span>
            )}
            <span className="flex items-center gap-2">
              <CalendarDays size={16} />
              {range(trip)}
            </span>
            {trip.companions && (
              <span className="flex items-center gap-2">
                <Users className="shrink-0" size={16} />
                {trip.companions}
              </span>
            )}
          </div>
        </div>
      </section>
      <nav
        id="trip-sections"
        aria-label="Trip sections"
        className="grid grid-cols-5 gap-1 border-b border-zinc-800 max-[375px]:gap-0 max-[375px]:tracking-tight @3xl:flex @3xl:gap-5"
      >
        {(Object.keys(sections) as Section[]).map((s) => {
          const Icon = sections[s];
          return (
            <button
              key={s}
              onClick={() => setTab(s)}
              aria-pressed={tab === s}
              className={cn(
                "flex min-h-12 cursor-pointer flex-col items-center justify-center gap-1 border-b-2 py-3 text-xs font-medium @2xl:flex-row @2xl:gap-2 @2xl:text-sm @3xl:px-3",
                tab === s
                  ? "border-accent text-accent"
                  : "border-transparent text-zinc-400 hover:text-zinc-100",
              )}
            >
              <Icon size={18} />
              {s}
            </button>
          );
        })}
      </nav>
      <div className="grid items-start gap-7 @4xl:grid-cols-[minmax(0,1fr)_minmax(285px,31%)] @6xl:gap-10">
        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold tracking-tight">{tab}</h2>
            <Action
              onClick={() =>
                tab === "Notes"
                  ? edit({ kind: "Notes" })
                  : edit({ kind, date: day })
              }
            >
              {tab === "Notes" ? <Pencil size={16} /> : <Plus size={17} />}
              {tab === "Notes" ? "Edit notes" : "Add " + kind.toLowerCase()}
            </Action>
          </div>
          {tab === "Packing" ? (
            <Packing
              items={items}
              packed={packed}
              busy={busy}
              edit={edit}
              update={(changes) =>
                save({
                  ...trip,
                  entries: [
                    ...trip.entries.map(
                      (e) => changes.find((c) => c.id === e.id) ?? e,
                    ),
                    ...changes.filter((c) => !items.some((i) => i.id === c.id)),
                  ],
                })
              }
            />
          ) : tab === "Notes" ? (
            <div
              className={cn(
                panel,
                "whitespace-pre-wrap p-5 text-sm leading-7 text-zinc-200",
              )}
            >
              {trip.notes ||
                "Save emergency contacts, local tips and memories from your trip."}
            </div>
          ) : (
            <>
              {tab === "Itinerary" && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
                    <button
                      className="flex min-h-11 cursor-pointer items-center gap-1.5 text-accent"
                      onClick={() => setAll(!all)}
                    >
                      <CalendarDays size={16} />
                      {all ? "Day view" : "Show all days"}
                    </button>
                    <button
                      className="flex min-h-11 cursor-pointer items-center gap-1.5 text-zinc-200"
                      onClick={() => edit({ kind: "Booking", date: day })}
                    >
                      <Plus size={16} />
                      Add booking
                    </button>
                  </div>
                  {!all && (
                    <DayPicker trip={trip} day={day} select={setSelected} />
                  )}
                </>
              )}
              {tab === "Budget" && (
                <div className={cn(panel, "space-y-3 p-5")}>
                  <p className="text-sm text-zinc-300">Planned cost</p>
                  <div className="text-2xl font-semibold tabular-nums">
                    {money(trip, total)}{" "}
                    {trip.budget > 0 && (
                      <span className="text-sm font-normal text-zinc-400">
                        of {money(trip, trip.budget)}
                      </span>
                    )}
                  </div>
                  {trip.budget > 0 && (
                    <>
                      <Meter
                        label="Budget used"
                        value={total}
                        max={trip.budget}
                      />
                      <p
                        className={cn(
                          "text-sm",
                          remaining < 0 ? "text-danger" : "text-success",
                        )}
                      >
                        {money(trip, Math.abs(remaining))}{" "}
                        {remaining < 0 ? "over budget" : "remaining"}
                      </p>
                    </>
                  )}
                  <p className="text-sm text-zinc-400">
                    Includes activities, expenses and bookings, even when
                    pending. Cancelled bookings are excluded.
                  </p>
                  <Action secondary onClick={() => edit({ kind: "Trip" })}>
                    {trip.budget ? "Edit" : "Set"} budget
                  </Action>
                </div>
              )}
              {!rows.length && (
                <Hint>
                  {tab === "Bookings"
                    ? "Add a flight, hotel, train or other reservation. It will also appear in your itinerary."
                    : tab === "Budget"
                      ? "No costs yet. Add an expense or enter a cost on a booking or activity."
                      : "No plans yet. Add an activity or booking to get started."}
                </Hint>
              )}
              {rows.map((e, i) => (
                <div key={e.id} className="space-y-3">
                  {rows[i - 1]?.date !== e.date && (
                    <h3 className="pt-1 text-sm font-semibold text-zinc-300">
                      {e.date < day && !all && tab === "Itinerary"
                        ? "From "
                        : ""}
                      {pretty(e.date, true)}
                    </h3>
                  )}
                  <EntryRow e={e} trip={trip} edit={edit} />
                </div>
              ))}
            </>
          )}
        </section>
        <aside className="min-w-0 space-y-3">
          <h2 className="flex min-h-11 items-center gap-2 text-lg font-semibold">
            Trip overview
          </h2>
          <div className={cn(panel, "divide-y divide-zinc-800")}>
            <SummaryLink
              icon={Ticket}
              title="Bookings"
              detail={`${confirmed} confirmed · ${pending} pending`}
              onClick={() => choose("Bookings")}
            />
            <SummaryLink
              icon={Luggage}
              title="Packing"
              detail={`${packed} of ${items.length} packed`}
              progress={[packed, items.length]}
              onClick={() => choose("Packing")}
            />
            <SummaryLink
              icon={Wallet}
              title="Budget"
              detail={
                money(trip, total) +
                (trip.budget ? " of " + money(trip, trip.budget) : " planned")
              }
              progress={[total, trip.budget]}
              onClick={() => choose("Budget")}
            />
            {trip.notes && (
              <SummaryLink
                icon={NotebookPen}
                title="Notes"
                detail={
                  trip.notes.slice(0, 90) + (trip.notes.length > 90 ? "…" : "")
                }
                onClick={() => choose("Notes")}
              />
            )}
          </div>
          {items.length > 0 && items.length === packed && (
            <p className="flex items-center gap-2 text-sm text-success">
              <Check size={16} />
              Everything packed
            </p>
          )}
          <Action
            className="w-full"
            secondary
            onClick={() => downloadItinerary(trip)}
          >
            <Download size={16} />
            Download itinerary
          </Action>
          <p className="text-xs leading-relaxed text-zinc-400">
            Offline text file with booking references, activity and reservation
            notes, and your packing list.
          </p>
        </aside>
      </div>
    </div>
  );
}
