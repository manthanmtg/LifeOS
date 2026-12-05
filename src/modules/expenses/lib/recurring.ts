/**
 * Recurring auto-posting period engine.
 *
 * Pure functions used by the /api/expenses/auto-post sweep. A "period" is a
 * concrete posting date (ISO string). Idempotency is achieved with a period
 * key: `${billing_cycle}:${YYYY-MM-DD}` — recorded on the template after a
 * successful post, so re-running the sweep never duplicates entries.
 */

export type BillingCycle =
  | "monthly"
  | "yearly"
  | "weekly"
  | "daily"
  | "quarterly";

export interface RecurringTemplate {
  name: string;
  cost: number;
  currency: string;
  billing_cycle: BillingCycle;
  next_renewal_date: string;
  category: string;
  billing_day?: number;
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
const CYCLE_MONTHS = { monthly: 1, quarterly: 3, yearly: 12 } as const;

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
      next.setDate(
        Math.min(day, new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate()),
      );
      return next;
    }
    case "quarterly": {
      const day = d.getDate();
      const next = new Date(d.getFullYear(), d.getMonth() + 3, 1);
      next.setDate(
        Math.min(day, new Date(d.getFullYear(), d.getMonth() + 4, 0).getDate()),
      );
      return next;
    }
    case "yearly": {
      const day = d.getDate();
      const next = new Date(d.getFullYear() + 1, d.getMonth(), 1);
      next.setDate(
        Math.min(
          day,
          new Date(d.getFullYear() + 2, d.getMonth() + 1, 0).getDate(),
        ),
      );
      return next;
    }
  }
}

function dateOnly(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
}

export function computeDuePeriods(
  template: RecurringTemplate,
  today: Date = new Date(),
  cap = 3,
): DuePeriods {
  const cycle = template.billing_cycle;
  const renewal = dateOnly(template.next_renewal_date);
  const lastPosted =
    template.last_auto_post && dateOnly(template.last_auto_post.posted_at);
  const resume = lastPosted && lastPosted >= renewal ? lastPosted : renewal;
  const firstIndex = resume !== renewal ? 1 : 0;
  const end = dateOnly(today.toISOString());
  const day = template.billing_day ?? renewal.getUTCDate();

  let nthDate: (index: number) => Date;
  let lastIndex: number;
  if (cycle === "daily" || cycle === "weekly") {
    const interval = DAY_MS * (cycle === "daily" ? 1 : 7);
    nthDate = (index) => new Date(resume.getTime() + interval * index);
    lastIndex = Math.floor((end.getTime() - resume.getTime()) / interval);
  } else {
    const interval = CYCLE_MONTHS[cycle];
    nthDate = (index) => {
      if (index === 0) return resume;
      const month = new Date(resume);
      month.setUTCDate(1);
      month.setUTCMonth(month.getUTCMonth() + interval * index + 1, 0);
      month.setUTCDate(Math.min(day, month.getUTCDate()));
      return month;
    };
    const months =
      (end.getUTCFullYear() - resume.getUTCFullYear()) * 12 +
      end.getUTCMonth() -
      resume.getUTCMonth();
    lastIndex = Math.floor(months / interval);
    if (nthDate(lastIndex) > end) lastIndex -= 1;
  }

  const due = Math.max(0, lastIndex - firstIndex + 1);
  const count = Math.min(due, Math.max(0, Math.floor(cap)));
  const post = Array.from({ length: count }, (_, index) =>
    nthDate(lastIndex - count + 1 + index).toISOString(),
  );
  return {
    post,
    skipped: due - count,
    lastPostedDate: post.at(-1) ?? template.last_auto_post?.posted_at ?? null,
    nextRenewal: due
      ? nthDate(lastIndex + 1).toISOString()
      : template.next_renewal_date,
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
    (["daily", "weekly", "monthly", "quarterly", "yearly"] as const).includes(
      template.billing_cycle,
    ) &&
    typeof template.next_renewal_date === "string" &&
    !Number.isNaN(new Date(template.next_renewal_date).getTime())
  );
}
