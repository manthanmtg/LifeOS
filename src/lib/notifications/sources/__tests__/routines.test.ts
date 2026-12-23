import { describe, expect, it } from "vitest";
import type { SourceId } from "../../catalog";
import type { NotificationSourceContext, SourceRoute } from "../../contracts";
import { routineSources } from "../routines";

const today = "2026-08-03"; // Monday
const saved = "2026-08-02T21:00:00.000Z";
const now = "2026-08-02T22:00:00.000Z";

function fixture(
  id: SourceId,
  payloads: unknown[],
  route: Partial<SourceRoute> = {},
) {
  const records = payloads.map((payload, i) => ({
    _id: String(i),
    created_at: saved,
    updated_at: saved,
    payload,
  }));
  const context: NotificationSourceContext = {
    now: new Date(now),
    db: {
      collection: () => ({
        find: ({ module_type }: { module_type: string }) => ({
          toArray: async () => (module_type === id ? records : []),
        }),
      }),
    } as never,
    settings: {
      enabled: true,
      timezone: "Asia/Kolkata",
      deliveryHour: 9,
      catchUpHours: 36,
      routes: { [id]: { enabled: true, ...route } },
    },
    systemConfig: {
      _id: "global",
      site_title: "",
      active_theme: "",
      bio: "",
      moduleRegistry: {},
    },
  };
  const source = routineSources.find((source) => source.moduleType === id)!;
  return {
    context,
    read: () => source.collectCandidates(context),
    summary: () => source.getActivationSummary(context),
  };
}

describe("routine notifications", () => {
  it("chooses one check-in or at-risk alert for unfinished habits, skips malformed data and celebrates a new streak once", async () => {
    const streak = Array.from({ length: 7 }, (_, i) => ({
      date: new Date(Date.parse(today) - i * 86400000)
        .toISOString()
        .slice(0, 10),
      count: 2,
    }));
    const habit = { name: "Read", target_count: 2 };
    const data = fixture("habit", [
      habit,
      {
        ...habit,
        completions: [...streak.slice(1), { date: today, count: 1 }],
      },
      { ...habit, completions: streak.slice(0, 1) },
      { ...habit, completions: streak },
      { ...habit, completions: "invalid" },
    ]);
    const { candidates, items_skipped } = await data.read();
    expect(candidates).toMatchObject([
      {
        source: { document_id: "0", event: "check_in", event_date: today },
        offset_days: 0,
      },
      { source: { document_id: "1", event: "streak_at_risk" } },
      {
        source: { document_id: "3", event: "milestone" },
        scheduled_at: saved,
        scheduled_date: today,
      },
    ]);
    expect(candidates[1].message.body).toContain("6");
    expect(candidates[2].message.body).toContain("7");
    expect(items_skipped).toBe(1);
    expect((await data.summary()).eligible_count).toBe(3);
  });

  it("honors weekly targets, the selected week boundary and event switches", async () => {
    const habit = {
      name: "Practice",
      frequency: "weekly",
      target_count: 2,
      completions: [
        { date: "2026-08-02", count: 1 },
        { date: today, count: 1 },
      ],
    };
    const data = fixture("habit", [habit]);
    expect((await data.read()).candidates).toHaveLength(1);
    data.context.systemConfig.habitSettings = { weekStartMon: false };
    expect((await data.read()).candidates).toEqual([]);
    const daily = fixture(
      "habit",
      [
        {
          ...habit,
          frequency: "daily",
          target_count: 1,
          completions: [{ date: "2026-08-02", count: 1 }],
        },
      ],
      { events: { streak_at_risk: { enabled: false } } },
    );
    expect((await daily.read()).candidates).toMatchObject([
      { source: { event: "check_in" } },
    ]);
  });

  it("reports only the previous week on Monday even if today is not a workout day", async () => {
    const workout = (date: string) => ({
      date,
      title: "Ride",
      activity: "cycle",
      duration_minutes: 15,
    });
    const data = fixture(
      "fitness_workout",
      ["2026-07-26", "2026-07-27", "2026-08-02", today, "2026-08-04"].map(
        workout,
      ),
      { weekdays: [2] },
    );
    const { candidates } = await data.read();
    expect(candidates).toMatchObject([
      { source: { event: "weekly_progress", event_date: today } },
    ]);
    expect(candidates[0].message.body).toContain("2 workouts");
    expect(candidates[0].message.body).toContain("30");
    data.context.now = new Date("2026-08-04T12:00:00Z");
    expect((await data.read()).candidates).toEqual([]);
  });

  it("sends a workout reminder only on a selected day before a workout is logged", async () => {
    const data = fixture("fitness_workout", []);
    expect((await data.read()).candidates).toMatchObject([
      { source: { event: "workout" } },
    ]);
    data.context.now = new Date("2026-08-04T10:00:00Z");
    expect((await data.read()).candidates).toEqual([]);
    const completed = fixture("fitness_workout", [
      { date: today, title: "Walk", activity: "walk" },
    ]);
    expect((await completed.read()).candidates).toEqual([]);
  });

  it("combines active shopping lists, excluding purchased items and completed lists", async () => {
    const item = { id: "a", name: "Apple" };
    const list = { title: "Groceries", items: [item] };
    const data = fixture("shopping_list", [
      list,
      { ...list, title: "Markets" },
      { ...list, title: "Closed", is_completed: true },
      { ...list, title: "Purchased", items: [{ ...item, purchased: true }] },
      { ...list, title: "Empty", items: [] },
    ]);
    const { candidates } = await data.read();
    expect(candidates).toHaveLength(1);
    expect(candidates[0].message.body).toContain("Groceries");
    expect(candidates[0].message.body).toContain("Markets");
    expect(candidates[0].message.body).not.toMatch(/Closed|Purchased|Empty/);
  });

  it("uses the configured annual goal and ignores other years, unfinished and future books", async () => {
    const book = {
      title: "A",
      author: "B",
      status: "completed",
      finished_at: saved,
    };
    const data = fixture("book", [
      book,
      { ...book, status: "reading" },
      { ...book, finished_at: "2025-12-30T00:00:00.000Z" },
      { ...book, finished_at: "2026-12-30T00:00:00.000Z" },
    ]);
    expect((await data.read()).candidates).toEqual([]);
    data.context.systemConfig.bookshelfSettings = { yearlyGoal: 12 };
    const { candidates } = await data.read();
    expect(candidates).toMatchObject([
      { source: { event: "reading_goal", event_date: today } },
    ]);
    expect(candidates[0].message.body).toContain("1 of 12");
    data.context.systemConfig.bookshelfSettings = { yearlyGoal: 1 };
    expect((await data.read()).candidates).toEqual([]);
  });

  it("sorts one unread digest by priority, excludes read items and observes the local weekday", async () => {
    const link = {
      title: "Later",
      priority: "low",
      url: "https://example.com",
    };
    const data = fixture("reading_item", [
      link,
      { ...link, title: "First", priority: "high" },
      { ...link, title: "Read already", is_read: true },
    ]);
    const { candidates } = await data.read();
    expect(candidates).toHaveLength(1);
    expect(candidates[0].message.body).toMatch(/First[\s\S]+Later/);
    expect(candidates[0].message.body).not.toContain("Read already");
    data.context.settings.timezone = "UTC";
    expect((await data.read()).candidates).toEqual([]);
  });
});
