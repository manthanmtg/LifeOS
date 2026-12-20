"use client";
import { shift } from "@/lib/dashboard/period";
import { cn } from "@/lib/utils";
import type { TodoDocument } from "../types";

const weekday = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "UTC",
});
export default function TodoMetrics({
  todos,
  today,
  overdue,
}: {
  todos: TodoDocument[];
  today: string;
  overdue: number;
}) {
  const days = Array.from({ length: 7 }, (_, i) => shift(today, i - 6));
  const daily = new Map<string, number>();
  let done = 0;
  for (const { payload: p } of todos) {
    if (!p.completed) continue;
    done++;
    if (!p.completed_at) continue;
    const day = new Date(p.completed_at).toLocaleDateString("sv-SE");
    daily.set(day, (daily.get(day) ?? 0) + 1);
  }
  const values = days.map((day) => daily.get(day) ?? 0);
  const peak = Math.max(1, ...values);
  return (
    <div className="space-y-5 p-5">
      <div className="rounded-xl bg-(--ink-panel) p-4 text-(--ink-text)">
        <p className="text-sm font-medium">Completed in 7 days</p>
        <p className="mt-1 text-3xl font-semibold">
          {values.reduce((a, b) => a + b, 0)}
        </p>
        <div className="mt-3 grid grid-cols-7 gap-2 text-center text-xs">
          {days.map((day, i) => (
            <div key={day} title={day}>
              <span>{values[i]}</span>
              <div className="mx-auto my-2 flex h-20 w-4 items-end overflow-hidden rounded-md bg-(--ink-text)/10">
                <div
                  className={cn(
                    "w-full rounded-md bg-(--ink-chart)",
                    day !== today && "opacity-75",
                  )}
                  style={{ height: (values[i] / peak) * 100 + "%" }}
                />
              </div>
              <span>{weekday.format(new Date(day))}</span>
            </div>
          ))}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="text-sm text-zinc-400">Completion rate</dt>
          <dd className="mt-1 text-xl font-semibold">
            {todos.length ? Math.round((100 * done) / todos.length) + "%" : "—"}
          </dd>
          <dd className="text-xs text-zinc-400">
            {done} of {todos.length} tasks
          </dd>
        </div>
        <div>
          <dt className="text-sm text-zinc-400">Overdue</dt>
          <dd className="mt-1 text-xl font-semibold">{overdue}</dd>
          <dd className="text-xs text-zinc-400">
            Of {todos.length - done} active
          </dd>
        </div>
      </dl>
    </div>
  );
}
