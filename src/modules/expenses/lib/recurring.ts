/**
 * Recurring auto-posting period engine.
 *
 * Pure functions used by the /api/expenses/auto-post sweep. A "period" is a
 * concrete posting date (ISO string). Idempotency is achieved with a period
 * key: `${billing_cycle}:${YYYY-MM-DD}` — recorded on the template after a
 * successful post, so re-running the sweep never duplicates entries.
 */

export type BillingCycle = "monthly" | "yearly" | "weekly" | "daily" | "quarterly";

export interface RecurringTemplate {
  name: string;
  cost: number;
  currency: string;
  billing_cycle: BillingCycle;
  next_renewal_date: string;
  category: string;
  auto_post?: boolean;
  is_active?: boolean;
  last_auto_post?: {
    period_key: string;
    posted_at: string;
  };
  notes?: string;
}

export interface DuePeriods {
  /** Posting dates to create now (most recent periods, capped). */
  post: string[];
  /** Number of older missed periods beyond the cap. */
  skipped: number;
  /** The last posted date, for idempotency recording. */
  lastPostedDate: string | null;
  /** The next renewal date strictly after the last posted period. */
  nextRenewal: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const CYCLE_DAYS: Record<BillingCycle, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
  quarterly: 91,
  yearly: 365,
};

export function periodKey(cycle: BillingCycle, dateISO: string): string {
  return `${cycle}:${dateISO.slice(0, 10)}`;
}

/** Add one cycle to a local calendar date, keeping the billing day stable. */
export function addCycle(date: Date, cycle: BillingCycle): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  switch (cycle) {
    case "daily":
      return new Date(d.getTime() + DAY_MS);
    case "weekly":
      return new Date(d.getTime() + 7 * DAY_MS);
    case "monthly": {
      const day = d.getDate();
      const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      next.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate()));
      return next;
    }
    case "quarterly": {
      const day = d.getDate();
      const next = new Date(d.getFullYear(), d.getMonth() + 3, 1);
      next.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 4, 0).getDate()));
      return next;
    }
    case "yearly": {
      const day = d.getDate();
      const next = new Date(d.getFullYear() + 1, d.getMonth(), 1);
      next.setDate(Math.min(day, new Date(d.getFullYear() + 2, d.getMonth() + 1, 0).getDate()));
      return next;
    }
  }
}

function toLocalDate(iso: string): Date {
  const d = new Date(iso);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function toIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T00:00:00.000Z`;
}

/**
 * Compute which recurring periods are due as of `today`.
 *
 * - Starts at the template's next_renewal_date, or the period after the last
 *   auto-posted one (whichever is later).
 * - Returns at most the LAST `cap` due periods; older missed periods are
 *   counted in `skipped` instead of flooding the ledger.
 * - If nothing is due, returns an empty post list and the unchanged template
 *   renewal date.
 */
export function computeDuePeriods(
  template: RecurringTemplate,
  today: Date = new Date(),
  cap = 3,
): DuePeriods {
  const cycle = template.billing_cycle;
  const start = toLocalDate(template.next_renewal_date);
  const lastPosted = template.last_auto_post
    ? toLocalDate(template.last_auto_post.posted_at)
    : null;

  let cursor = start;
  if (lastPosted && lastPosted.getTime() >= start.getTime()) {
    cursor = addCycle(lastPosted, cycle);
  }

  const todayLocal = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  const due: Date[] = [];
  let guard = 0;
  const maxIterations = 1000; // safety valve against runaway loops
  while (cursor.getTime() <= todayLocal.getTime() && guard < maxIterations) {
    due.push(new Date(cursor));
    cursor = addCycle(cursor, cycle);
    guard += 1;
    if (guard === maxIterations) break;
  }

  if (due.length === 0) {
    return {
      post: [],
      skipped: 0,
      lastPostedDate: template.last_auto_post
        ? template.last_auto_post.posted_at
        : null,
      nextRenewal: toIsoDate(start),
    };
  }

  const skipped = Math.max(0, due.length - cap);
  const posting = due.slice(-cap);
  const lastPostedDate = toIsoDate(posting[posting.length - 1]);

  return {
    post: posting.map(toIsoDate),
    skipped,
    lastPostedDate,
    nextRenewal: toIsoDate(cursor),
  };
}

/** Sanity guard used by the sweep route before creating entries. */
export function isValidTemplate(template: RecurringTemplate): boolean {
  return (
    !!template &&
    typeof template.name === "string" &&
    template.name.length > 0 &&
    typeof template.cost === "number" &&
    template.cost > 0 &&
    template.billing_cycle in CYCLE_DAYS &&
    typeof template.next_renewal_date === "string" &&
    !Number.isNaN(new Date(template.next_renewal_date).getTime())
  );
}
