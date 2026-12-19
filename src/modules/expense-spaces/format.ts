const moneyFormatterCache = new Map<string, Intl.NumberFormat>();

export function formatExpenseMoney(
  amount: number,
  currency: string,
  format: "western" | "indian" = "western",
) {
  const cacheKey = `${format}:${currency}`;
  let formatter = moneyFormatterCache.get(cacheKey);
  if (!formatter) {
    formatter = new Intl.NumberFormat(format === "indian" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    });
    moneyFormatterCache.set(cacheKey, formatter);
  }
  return formatter.format(amount);
}

export function expenseDate(date: string) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
