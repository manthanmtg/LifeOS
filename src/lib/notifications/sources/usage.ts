import { z } from "zod";
import { billingRange, calendar, shift } from "@/lib/dashboard/period";
import { AiUsageSchema, ExpenseSchema } from "@/lib/schemas";
import { normalizeExpenseSettings } from "@/modules/expenses/lib/settings-migration";
import {
  zonedTimeToUtc,
  utcToZonedInput,
} from "@/modules/expenses/lib/timezone";
import { eventEnabled, sourceCatalog, sourceRoute } from "../catalog";
import type {
  NotificationCandidate,
  NotificationSource,
  NotificationSourceContext,
  NotificationSourceCollectionResult,
} from "../contracts";

type Context = NotificationSourceContext;
type Module = "expense" | "ai_usage";

function notice(
  context: Context,
  module_type: Module,
  document_id: string,
  event: string,
  title: string,
  body: string,
  when = context.now.toISOString(),
): NotificationCandidate {
  const event_date = calendar(context.settings.timezone)(when);
  return {
    source: { module_type, document_id, event, event_date },
    scheduled_date: event_date,
    ...(when.length > 10 && { scheduled_at: when }),
    offset_days: 0,
    message: { title, body, url: "/admin/" + sourceCatalog[module_type].slug },
  };
}

function source(
  moduleType: Module,
  read: (context: Context) => Promise<NotificationSourceCollectionResult>,
): NotificationSource {
  async function collectCandidates(context: Context) {
    const route = sourceRoute(context.settings, moduleType);
    const { candidates, items_skipped } = await read(context);
    return {
      candidates: candidates.filter((c) =>
        eventEnabled(moduleType, route, c.source.event),
      ),
      items_skipped,
    };
  }
  return {
    moduleType,
    collectCandidates,
    async getActivationSummary(context) {
      const { candidates } = await collectCandidates(context);
      return {
        module_type: moduleType,
        label: sourceCatalog[moduleType].label,
        eligible_count: candidates.length,
        explicit_count: 0,
        inherited_count: candidates.length,
      };
    },
  };
}

const expenseFields = ExpenseSchema.pick({
  date: true,
  type: true,
  amount: true,
  currency: true,
});

async function expenses(context: Context) {
  const { db, settings, now } = context;
  const route = sourceRoute(settings, "expense");
  const config = normalizeExpenseSettings(
    context.systemConfig.expenseSettings as Parameters<
      typeof normalizeExpenseSettings
    >[0],
  );
  const zone = config.timezone || settings.timezone;
  const day = calendar(zone);
  const today = day(now);
  const current = billingRange(today, config.monthStartDay);
  const previous = billingRange(today, config.monthStartDay, true);
  const currency = config.defaultCurrency;
  const budget = config.trackBudgets ? config.monthlyBudget : 0;
  const candidates: NotificationCandidate[] = [];
  let items_skipped = 0;
  const summary = eventEnabled("expense", route, "monthly_summary");
  if (!budget && !summary) return { candidates, items_skipped };

  const start = summary ? previous.from : current.from;
  const rows = await db
    .collection("content")
    .find(
      {
        module_type: "expense",
        "payload.date": {
          $gte: zonedTimeToUtc(start + "T00:00", zone),
          $lte: now.toISOString(),
        },
      },
      {
        projection: {
          _id: 0,
          "payload.date": 1,
          "payload.type": 1,
          "payload.amount": 1,
          "payload.currency": 1,
        },
      },
    )
    .toArray();
  let spent = 0,
    last = 0;
  for (const row of rows) {
    const parsed = expenseFields.safeParse(row.payload);
    if (!parsed.success) {
      items_skipped++;
      continue;
    }
    const { date, type, amount, currency: code } = parsed.data;
    if (
      type !== "expense" ||
      code !== currency ||
      Date.parse(date) > now.getTime()
    )
      continue;
    const key = day(date);
    if (key >= current.from) spent += amount;
    else if (key >= previous.from) last += amount;
  }
  const money = (n: number) => currency + " " + n.toFixed(2);
  // Compare at the precision displayed by the expense ledger.
  spent = Number(spent.toFixed(2));
  if (budget > 0 && spent * 100 >= (route.threshold ?? 80) * budget) {
    const over =
      spent > budget && eventEnabled("expense", route, "overspending");
    candidates.push(
      notice(
        context,
        "expense",
        currency + ":" + current.from,
        over ? "overspending" : "budget_threshold",
        over
          ? "Monthly spending is over budget"
          : "Monthly budget threshold reached",
        `${money(spent)} spent of ${money(budget)} since ${current.from}.`,
      ),
    );
  }
  if (summary && last > 0) {
    // Schedule on the first notification day whose delivery time follows
    // the close of the expense period, even if the time zones differ.
    const boundary = zonedTimeToUtc(current.from + "T00:00", zone);
    const [date, time] = utcToZonedInput(boundary, settings.timezone).split(
      "T",
    );
    const delivery =
      route.deliveryTime ??
      String(settings.deliveryHour).padStart(2, "0") +
        ":" +
        String(settings.deliveryMinute ?? 0).padStart(2, "0");
    candidates.push(
      notice(
        context,
        "expense",
        currency + ":" + previous.from,
        "monthly_summary",
        "Monthly spending summary",
        `${money(last)} spent from ${previous.from} through ${previous.to}.`,
        time > delivery ? shift(date, 1) : date,
      ),
    );
  }
  return { candidates, items_skipped };
}

const costFields = AiUsageSchema.pick({
  provider_config_id: true,
  currency: true,
  cost: true,
  date: true,
});
const observation = z.object({
  observed_at: z.iso.datetime(),
  used_percent: z.int().min(0).max(100),
});

async function aiUsage(context: Context) {
  const { db, settings, now } = context;
  const route = sourceRoute(settings, "ai_usage");
  const threshold = route.threshold ?? 80;
  const day = calendar(settings.timezone);
  const month = day(now).slice(0, 7);
  const candidates: NotificationCandidate[] = [];
  let items_skipped = 0;
  // Only the existing sync and limits endpoints contact providers. Credentials,
  // responses, model names and per-request labels never enter the collector.
  const providers = await db
    .collection("ai_providers")
    .find(
      { is_active: true },
      {
        projection: {
          name: 1,
          is_active: 1,
          monthly_budget: 1,
          last_sync_failed_at: 1,
          last_synced_at: 1,
          last_limit_observation: 1,
        },
      },
    )
    .toArray();
  const costs = new Map<string, number>();
  for (const provider of providers) {
    if (
      provider.is_active &&
      Number.isFinite(provider.monthly_budget) &&
      provider.monthly_budget > 0
    )
      costs.set(String(provider._id), 0);
  }
  if (costs.size) {
    const rows = await db
      .collection("content")
      .find(
        {
          module_type: "ai_usage",
          "payload.provider_config_id": { $in: [...costs.keys()] },
          "payload.date": {
            $gte: zonedTimeToUtc(month + "-01T00:00", settings.timezone),
            $lte: now.toISOString(),
          },
        },
        {
          projection: {
            _id: 0,
            "payload.date": 1,
            "payload.cost": 1,
            "payload.currency": 1,
            "payload.provider_config_id": 1,
          },
        },
      )
      .toArray();
    for (const row of rows) {
      const parsed = costFields.safeParse(row.payload);
      if (!parsed.success) {
        items_skipped++;
        continue;
      }
      const { date, currency, cost, provider_config_id: id } = parsed.data;
      if (
        id &&
        costs.has(id) &&
        currency === "USD" &&
        day(date).startsWith(month) &&
        Date.parse(date) <= now.getTime()
      )
        costs.set(id, costs.get(id)! + cost);
    }
  }
  const recent = (time: string) => {
    const age = now.getTime() - Date.parse(time);
    return age >= 0 && age <= settings.catchUpHours * 3600000;
  };
  for (const provider of providers) {
    if (!provider.is_active || !provider._id) continue;
    const id = String(provider._id);
    const name =
      typeof provider.name === "string"
        ? provider.name.slice(0, 100)
        : "AI provider";
    const failure = z.iso.datetime().safeParse(provider.last_sync_failed_at);
    const lastSuccess = Date.parse(provider.last_synced_at);
    if (
      failure.success &&
      recent(failure.data) &&
      (!Number.isFinite(lastSuccess) || lastSuccess < Date.parse(failure.data))
    ) {
      candidates.push(
        notice(
          context,
          "ai_usage",
          id,
          "sync_failure",
          name + " sync failed",
          "Usage data may be incomplete. Check the provider and retry the sync.",
          failure.data,
        ),
      );
    }
    function limit(
      key: string,
      used: number,
      description: string,
      detail: string,
      when?: string,
    ) {
      if (used < threshold) return;
      const exhausted =
        used >= 100 && eventEnabled("ai_usage", route, "quota_exhausted");
      candidates.push(
        notice(
          context,
          "ai_usage",
          id + ":" + key,
          exhausted ? "quota_exhausted" : "usage_limit",
          `${name} · ${Math.floor(used)}% of ${description} used`,
          detail,
          when,
        ),
      );
    }
    const cost = costs.get(id);
    if (cost !== undefined) {
      limit(
        "cost:" + month,
        (cost * 100) / provider.monthly_budget,
        "monthly budget",
        `USD ${cost.toFixed(2)} of USD ${provider.monthly_budget.toFixed(2)} for ${month}.`,
      );
    }
    const observed = observation.safeParse(provider.last_limit_observation);
    if (observed.success && recent(observed.data.observed_at)) {
      const { observed_at, used_percent } = observed.data;
      limit(
        "rate:" + day(observed_at),
        used_percent,
        "rate limit",
        `Highest usage observed at ${utcToZonedInput(observed_at, settings.timezone).replace("T", " ")} (${settings.timezone}).`,
        observed_at,
      );
    }
  }
  return { candidates, items_skipped };
}

export const usageSources: NotificationSource[] = [
  source("expense", expenses),
  source("ai_usage", aiUsage),
];
