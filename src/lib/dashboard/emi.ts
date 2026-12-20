import { computeSchedule } from "@/modules/emi-tracker/lib/emi-utils";
import type { EmiLoan } from "@/modules/emi-tracker/types";

// EMI is an amortization schedule, not an arrears ledger. Only match
// actual EMI payments on the scheduled calendar date. Never infer arrears.
export function nextInstallment(loan: EmiLoan, today: string, decimals = 2) {
  const p = loan.payload;
  if (p.status !== "active") return;
  const recorded = new Map<string, number>();
  for (const payment of p.payments ?? []) {
    if (payment.kind !== "emi") continue;
    const date = payment.date.slice(0, 10);
    recorded.set(date, (recorded.get(date) ?? 0) + payment.amount);
  }
  return computeSchedule(p, decimals).rows.find((row) => {
    const date = row.due_date.slice(0, 10);
    return date >= today && row.emi > (recorded.get(date) ?? 0);
  });
}
