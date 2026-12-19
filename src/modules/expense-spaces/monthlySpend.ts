import type { ExpenseSpaceAnalytics } from "./types";

// Keep the chart's calendar spacing without changing the active-month count.
export function monthlySpendSeries(rows: ExpenseSpaceAnalytics["by_month"]) {
  if (rows.length < 2) return rows;
  const series: typeof rows = [];
  const cursor = new Date(rows[0].month + "-01T00:00:00Z");
  for (const row of rows) {
    const time = Date.parse(row.month + "-01T00:00:00Z");
    while (cursor.getTime() < time) {
      series.push({
        month: cursor.toISOString().slice(0, 7),
        amount: 0,
        count: 0,
      });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    series.push(row);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return series;
}
