import type { Cell, Metric } from "./analytics-data";

export function formatMetric(value: number, metric: Metric): string {
  const number = new Intl.NumberFormat("en-IN", {
    maximumSignificantDigits: 12,
  }).format(value);
  if (metric.format === "currency") {
    const unit = metric.unit?.trim();
    return `₹${number}${unit?.startsWith("₹") ? unit.slice(1) : unit ? ` ${unit}` : ""}`;
  }
  if (metric.format === "percentage" || metric.unit === "%")
    return `${number}%`;
  return `${number}${metric.unit ? ` ${metric.unit}` : ""}`;
}
export function formatAxisTick(value: number, metric: Metric): string {
  const magnitude = Math.abs(value);
  const scientific = value !== 0 && (magnitude < 0.1 || magnitude >= 1e15);
  const number = new Intl.NumberFormat(
    "en-IN",
    scientific
      ? { notation: "scientific", maximumFractionDigits: 1 }
      : { notation: "compact", maximumSignificantDigits: 4 },
  ).format(Math.abs(value));
  const sign = value < 0 ? "−" : "";
  if (metric.format === "currency") return `${sign}₹${number}`;
  if (metric.format === "percentage" || metric.unit === "%")
    return `${sign}${number}%`;
  return `${sign}${number}`;
}
export function cellText(cell: Cell | undefined, metric: Metric): string {
  if (!cell || cell.value === null)
    return cell?.status === "invalid" || cell?.status === "duplicate"
      ? `Unavailable${cell.issue ? `: ${cell.issue}` : ""}`
      : `Not recorded${cell?.issue ? `: ${cell.issue}` : ""}`;
  return `${formatMetric(cell.value, metric)}${cell.status === "partial" ? ` (${cell.recorded !== undefined ? `${cell.recorded} of ${cell.total} areas recorded` : "partial data"})` : ""}`;
}
export function deltaText(
  current: Cell | undefined,
  baseline: Cell | undefined,
  metric: Metric,
): string {
  if (
    !current ||
    !baseline ||
    current.value === null ||
    baseline.value === null ||
    current.status !== "recorded" ||
    baseline.status !== "recorded"
  )
    return "Change unavailable: missing or partial data";
  const difference = current.value - baseline.value;
  if (!Number.isFinite(difference))
    return "Change unavailable: invalid arithmetic";
  if (difference === 0) return "No change";
  const sign = difference > 0 ? "+" : "−";
  if (metric.format === "percentage" || metric.unit === "%")
    return `${sign}${new Intl.NumberFormat("en-IN", { maximumSignificantDigits: 15 }).format(Math.abs(difference))} percentage points`;
  const percentage =
    baseline.value > 0 ? Math.abs((difference / baseline.value) * 100) : null;
  const relative =
    percentage !== null && Number.isFinite(percentage) && percentage > 0
      ? ` (${sign}${new Intl.NumberFormat("en-IN", percentage < 0.1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 1 }).format(percentage)}%)`
      : "";
  return `${sign}${formatMetric(Math.abs(difference), metric)}${relative}`;
}
