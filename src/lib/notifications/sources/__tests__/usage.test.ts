import { describe, expect, it, vi } from "vitest";
import type { NotificationSourceContext } from "../../contracts";
import { keyForChannel } from "../../delivery-key";
import { NotificationCandidateSchema } from "../../schemas";
import { usageSources } from "../usage";

const [expense, ai] = usageSources;
const id = "64f0f0f0f0f0f0f0f0f0f0f4";
const now = "2026-08-04T20:00:00.000Z";
const observed = "2026-08-04T19:00:00.000Z";
const provider = {
  _id: id,
  is_active: true,
  name: "Example",
  monthly_budget: 10,
  admin_api_key: "private",
};

function fixture(payloads: unknown[], providers: unknown[] = []) {
  const collection = vi.fn((name: string) => ({
    find: vi.fn(() => ({
      toArray: async () =>
        name === "ai_providers"
          ? providers
          : payloads.map((payload) => ({ payload })),
    })),
  }));
  const context: NotificationSourceContext = {
    db: { collection } as never,
    now: new Date(now),
    systemConfig: {
      _id: "global",
      site_title: "",
      active_theme: "",
      bio: "",
      moduleRegistry: {},
      expenseSettings: {
        monthlyBudget: 100,
        monthStartDay: 5,
        defaultCurrency: "INR",
        timezone: "Asia/Kolkata",
      },
    },
    settings: {
      enabled: true,
      timezone: "UTC",
      deliveryHour: 9,
      catchUpHours: 36,
      routes: { expense: { enabled: true }, ai_usage: { enabled: true } },
    },
  };
  return context;
}

describe("expense notifications", () => {
  const item = { date: observed, amount: 80, currency: "INR" };
  it("uses the billing zone, custom start date and default currency without mixing income or future entries", async () => {
    const context = fixture([
      item,
      { ...item, date: "2026-08-04T18:29:59.000Z", amount: 50 },
      { ...item, date: "2026-07-01T15:00:00.000Z" },
      { ...item, date: "2026-08-05T20:00:00.000Z" },
      { ...item, type: "income" },
      { ...item, currency: "USD" },
      { ...item, amount: -50 },
    ]);
    const { candidates, items_skipped } =
      await expense.collectCandidates(context);
    expect(items_skipped).toBe(1);
    expect(candidates).toMatchObject([
      {
        source: {
          event: "budget_threshold",
          document_id: "INR:2026-08-05",
          event_date: "2026-08-04",
        },
        scheduled_at: now,
        message: { body: expect.stringContaining("INR 80.00") },
      },
      {
        source: { event: "monthly_summary", event_date: "2026-08-05" },
        message: { body: expect.stringContaining("INR 50.00") },
      },
    ]);
    expect(candidates[1].scheduled_at).toBeUndefined();
    for (const candidate of candidates)
      expect(NotificationCandidateSchema.safeParse(candidate).success).toBe(
        true,
      );
    context.now = new Date("2026-08-05T10:00:00Z");
    expect(
      keyForChannel(
        (await expense.collectCandidates(context)).candidates[0],
        "c",
      ),
    ).toBe(keyForChannel(candidates[0], "c"));
  });
  it("honors the route threshold and prefers an overspending notice once over budget", async () => {
    const context = fixture([item]);
    context.settings.routes = { expense: { enabled: true, threshold: 90 } };
    expect((await expense.collectCandidates(context)).candidates).toHaveLength(
      0,
    );
    const over = fixture([{ ...item, amount: 101 }]);
    expect(
      (await expense.collectCandidates(over)).candidates.map(
        (c) => c.source.event,
      ),
    ).toEqual(["overspending"]);
    expect((await expense.getActivationSummary(over)).eligible_count).toBe(1);
  });
  it("keeps summaries available with budget tracking disabled", async () => {
    const context = fixture([
      item,
      { ...item, date: "2026-07-14T00:00:00.000Z" },
    ]);
    context.systemConfig.expenseSettings = {
      monthlyBudget: 10,
      defaultCurrency: "INR",
      trackBudgets: false,
    };
    expect(
      (await expense.collectCandidates(context)).candidates.map(
        (c) => c.source.event,
      ),
    ).toEqual(["monthly_summary"]);
  });
});

describe("AI usage notifications", () => {
  const cost = {
    date: observed,
    cost: 8,
    provider_config_id: id,
    currency: "USD",
  };
  it("keeps USD costs separate by provider and month and alerts independently for recent observed rate limits and sync failure", async () => {
    const context = fixture(
      [
        cost,
        { ...cost, currency: "EUR" },
        { ...cost, date: "2026-07-31T00:00:00.000Z" },
        { ...cost, provider_config_id: "67f0f0f0f0f0f0f0f0f0f0f5" },
      ],
      [
        {
          ...provider,
          last_sync_failed_at: observed,
          last_limit_observation: { observed_at: observed, used_percent: 100 },
        },
        { ...provider, is_active: false, last_sync_failed_at: observed },
      ],
    );
    const { candidates } = await ai.collectCandidates(context);
    expect(candidates).toMatchObject([
      { source: { event: "sync_failure" }, scheduled_at: observed },
      {
        source: { event: "usage_limit", document_id: id + ":cost:2026-08" },
        scheduled_at: now,
      },
      {
        source: {
          event: "quota_exhausted",
          document_id: id + ":rate:2026-08-04",
        },
        scheduled_at: observed,
      },
    ]);
    expect(JSON.stringify(candidates)).not.toContain("private");
    for (const candidate of candidates)
      expect(NotificationCandidateSchema.safeParse(candidate).success).toBe(
        true,
      );
  });
  it("honors the threshold, ignores stale readings and clears recovered failures", async () => {
    const context = fixture(
      [cost],
      [
        {
          ...provider,
          last_sync_failed_at: observed,
          last_synced_at: now,
          last_limit_observation: {
            observed_at: "2025-12-01T00:00:00.000Z",
            used_percent: 100,
          },
        },
      ],
    );
    context.settings.routes = { ai_usage: { enabled: true, threshold: 90 } };
    expect((await ai.getActivationSummary(context)).eligible_count).toBe(0);
  });
  it("keeps cost exhaustion distinct from a rate warning and respects event switches", async () => {
    const context = fixture(
      [{ ...cost, cost: 10 }],
      [
        {
          ...provider,
          last_limit_observation: { observed_at: observed, used_percent: 80 },
        },
      ],
    );
    expect(
      (await ai.collectCandidates(context)).candidates.map(
        (c) => c.source.event,
      ),
    ).toEqual(["quota_exhausted", "usage_limit"]);
    context.settings.routes = {
      ai_usage: { enabled: true, events: { usage_limit: { enabled: false } } },
    };
    expect(
      (await ai.collectCandidates(context)).candidates.map(
        (c) => c.source.event,
      ),
    ).toEqual(["quota_exhausted"]);
  });
});
