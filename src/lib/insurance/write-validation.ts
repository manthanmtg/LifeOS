import { calendar } from "@/lib/dashboard/period";
import { validateIanaTimezone } from "@/lib/notifications/time";
import type { Policy } from "./model";

// The admin calendar and widget use the viewer's civil day. Only the zone
// comes from the client. The server supplies the clock.
export function insuranceRequestDay(request: Request) {
  const zone = request.headers.get("X-LifeOS-Timezone");
  return calendar(zone && validateIanaTimezone(zone) ? zone : "UTC")(
    new Date(),
  );
}

// Apply these rules to live writes, separately from timeless backup validation.
// Check the old ledger even when the replacement payload omits its entries.
export function policyWriteIssue(p: Policy, day: string, previous?: Policy) {
  if (
    previous &&
    previous.currency !== p.currency &&
    (previous.payments?.length || previous.claims?.length)
  )
    return "Currency is locked while payments or claims exist.";
  if (
    p.payments.some((v) => v.paid > day) ||
    p.claims.some((c) => c.date > day)
  )
    return "Payment and claim submission dates cannot be in the future.";
}
