export type Range = { from: string; to: string };
export type Period = Range & { previous: Range; days: number };

export function shift(day: string, offset: number) {
  return new Date(Date.parse(day) + offset * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function distance(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
}

// Calendar keys are civil dates. UTC arithmetic here avoids DST changing a day to 23 or 25 hours.
export function billingRange(
  today: string,
  startDay: number,
  last = false,
): Range {
  const start = today.slice(0, 8) + String(startDay).padStart(2, "0");
  const month = start > today ? -1 : 0;
  const from = monthOffset(start, month - Number(last));
  return { from, to: last ? shift(monthOffset(from, 1), -1) : today };
}
function monthOffset(key: string, offset: number) {
  const d = new Date(key);
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 10);
}
export function period({ from, to }: Range, billing = false): Period {
  const days = distance(from, to) + 1;
  const last = shift(from, -1);
  const start = billing ? monthOffset(from, -1) : shift(from, -days);
  return {
    from,
    to,
    days,
    previous: {
      from: start,
      to: billing
        ? shift(start, Math.min(days - 1, distance(start, last)))
        : last,
    },
  };
}
export function preset(name: string, today: string): Range {
  const month = today.slice(0, 8) + "01";
  const last = shift(month, -1);
  switch (name) {
    case "Today":
      return { from: today, to: today };
    case "This week":
      return {
        from: shift(today, -((new Date(today).getUTCDay() + 6) % 7)),
        to: today,
      };
    case "Last week": {
      const end = shift(preset("This week", today).from, -1);
      return { from: shift(end, -6), to: end };
    }
    case "Last month":
      return { from: last.slice(0, 8) + "01", to: last };
    case "This year":
      return { from: today.slice(0, 4) + "-01-01", to: today };
    default:
      return { from: month, to: today };
  }
}
export function calendar(zone: string) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return (date: Date | string) =>
    typeof date === "string" && date.length === 10
      ? date
      : formatter.format(new Date(date));
}
