import { calendar, distance, type Period } from "./period";

type Entry = {
  date: string;
  amount: number;
  category: string;
  currency?: string;
  type?: string;
};
export function spending(
  entries: { payload: Entry }[],
  range: Period,
  zone: string,
  preferred: string,
) {
  const day = calendar(zone);
  const totals = new Map<
    string,
    {
      current: number[];
      prior: number[];
      categories: Map<string, number>;
      count: number;
    }
  >();
  const priorDays = distance(range.previous.from, range.previous.to) + 1;
  // Keep at most 62 buckets even for a year-long review.
  const step = Math.ceil(range.days / 62);
  for (const { payload: e } of entries) {
    if (
      e.type === "income" ||
      !Number.isFinite(e.amount) ||
      !Number.isFinite(Date.parse(e.date))
    )
      continue;
    const key = day(e.date);
    const current = key >= range.from && key <= range.to;
    if (!current && (key < range.previous.from || key > range.previous.to))
      continue;
    const code = e.currency || preferred;
    let group = totals.get(code);
    if (!group) {
      group = {
        current: Array(Math.ceil(range.days / step)).fill(0),
        prior: Array(Math.ceil(priorDays / step)).fill(0),
        categories: new Map(),
        count: 0,
      };
      totals.set(code, group);
    }
    if (current) {
      group.current[Math.floor(distance(range.from, key) / step)] += e.amount;
      group.count++;
      const cat = e.category || "Uncategorized";
      group.categories.set(cat, (group.categories.get(cat) || 0) + e.amount);
    } else
      group.prior[Math.floor(distance(range.previous.from, key) / step)] +=
        e.amount;
  }
  const cumulative = (values: number[]) => {
    let total = 0;
    return values.map((v) => {
      total += v;
      return Math.round(total * 100) / 100;
    });
  };
  const currencies = Array.from(totals, ([currency, g]) => {
    const series = cumulative(g.current),
      previous = cumulative(g.prior);
    const total = series.at(-1) ?? 0,
      baseline = previous.at(-1) ?? 0;
    const comparable = baseline > 0 && priorDays === range.days;
    return {
      currency,
      total,
      series,
      previous,
      baseline,
      count: g.count,
      trend: comparable
        ? Math.round(((total - baseline) * 1000) / baseline) / 10
        : null,
      categories: [...g.categories].sort((a, b) => b[1] - a[1]).slice(0, 4),
    };
  }).sort(
    (a, b) =>
      Number(!!b.count) - Number(!!a.count) ||
      Number(b.currency === preferred) - Number(a.currency === preferred) ||
      a.currency.localeCompare(b.currency),
  );
  const primary = currencies[0];
  return {
    period: range,
    zone,
    asOf: new Date().toISOString(),
    currencies,
    step,
    totalThisMonth: primary?.total ?? 0,
    trend: primary?.trend ?? null,
    topCategory: primary?.categories[0] ?? null,
  };
}
export type Spending = ReturnType<typeof spending> & { isMonth: boolean };
