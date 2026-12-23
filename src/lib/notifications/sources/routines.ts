import type { Filter } from "mongodb";
import type { z } from "zod";
import { calendar, shift } from "@/lib/dashboard/period";
import {
  BookSchema,
  ReadingItemSchema,
  SchemaRegistry,
  ShoppingListSchema,
} from "@/lib/schemas";
import type { ContentDocument } from "@/lib/types";
import { FitnessWorkoutSchema } from "@/modules/fitness/model";
import {
  getStreak,
  HABIT_DEFAULTS,
  type Habit,
} from "@/modules/habits/components/types";
import { getQueue, initialFilters } from "@/modules/reading/queue";
import { summarizeList } from "@/modules/shopping-list/helpers";
import {
  eventEnabled,
  sourceCatalog,
  sourceRoute,
  type SourceId,
} from "../catalog";
import type {
  NotificationCandidate,
  NotificationSource,
  NotificationSourceContext,
} from "../contracts";

const daily = [0, 1, 2, 3, 4, 5, 6];
const milestones = new Set([7, 14, 30, 60, 90, 100, 180, 365]);

type LocalSchedule = {
  today: string;
  day: ReturnType<typeof calendar>;
  weekday: number;
  selected: boolean;
  config: NotificationSourceContext["systemConfig"];
  enabled: (event: string) => boolean;
};
type Alert = {
  event: string;
  title: string;
  body: string;
  id?: string;
  url?: string;
  instant?: string;
};

function routine<T>(options: {
  moduleType: SourceId;
  weekdays: number[];
  schema: z.ZodType<T>;
  filter?: (today: string) => Filter<ContentDocument>;
  fields: string[];
  alerts: (
    rows: (Omit<ContentDocument<T>, "_id"> & { _id: string })[],
    schedule: LocalSchedule,
  ) => Alert[];
}): NotificationSource {
  const { moduleType } = options;
  const catalog = sourceCatalog[moduleType];
  const projection = {
    created_at: 1,
    updated_at: 1,
    ...Object.fromEntries(
      options.fields.map((field) => ["payload." + field, 1]),
    ),
  };

  async function collectCandidates({
    db,
    now,
    settings,
    systemConfig,
  }: NotificationSourceContext) {
    const route = sourceRoute(settings, moduleType);
    const day = calendar(settings.timezone);
    const today = day(now);
    const weekday = new Date(today).getUTCDay();
    const selected = (route.weekdays ?? options.weekdays).includes(weekday);
    const enabled = (event: string) => eventEnabled(moduleType, route, event);
    const candidates: NotificationCandidate[] = [];
    let items_skipped = 0;
    // Progress covers the previous Monday through Sunday, independent of
    // which weekdays the user has chosen for workout reminders.
    if (
      !selected &&
      !(
        moduleType === "fitness_workout" &&
        weekday === 1 &&
        enabled("weekly_progress")
      )
    ) {
      return { candidates, items_skipped };
    }
    const records = await db
      .collection<ContentDocument>("content")
      .find(
        { module_type: moduleType, ...options.filter?.(today) },
        { projection },
      )
      .toArray();
    const rows = [];
    for (const record of records) {
      const parsed = options.schema.safeParse(record.payload);
      if (!parsed.success) {
        items_skipped++;
        continue;
      }
      rows.push({ ...record, _id: String(record._id), payload: parsed.data });
    }
    for (const alert of options.alerts(rows, {
      today,
      day,
      weekday,
      selected,
      config: systemConfig,
      enabled,
    })) {
      if (!enabled(alert.event)) continue;
      // A summary has a stable identity even if the set of items changes.
      candidates.push({
        source: {
          module_type: moduleType,
          document_id: alert.id ?? moduleType,
          event: alert.event,
          event_date: today,
        },
        scheduled_date: today,
        ...(alert.instant && { scheduled_at: alert.instant }),
        offset_days: 0,
        message: {
          title: alert.title,
          body: alert.body,
          url: alert.url ?? "/admin/" + catalog.slug,
        },
      });
    }
    return { candidates, items_skipped };
  }

  return {
    moduleType,
    collectCandidates,
    async getActivationSummary(context) {
      const { candidates } = await collectCandidates(context);
      return {
        module_type: moduleType,
        label: catalog.label,
        eligible_count: candidates.length,
        explicit_count: 0,
        inherited_count: candidates.length,
      };
    },
  };
}

const habits = routine({
  moduleType: "habit",
  weekdays: daily,
  schema: SchemaRegistry.habit as z.ZodType<Habit["payload"]>,
  fields: ["name", "frequency", "target_count", "completions"],
  alerts(rows, { today, day, weekday, config, enabled }) {
    const settings = config.habitSettings as
      | { weekStartMon?: boolean }
      | undefined;
    const startMonday = settings?.weekStartMon ?? HABIT_DEFAULTS.weekStartMon;
    const weekStart = shift(today, -((weekday + (startMonday ? 6 : 0)) % 7));
    const yesterday = shift(today, -1);
    const result: Alert[] = [];
    for (const { _id: id, updated_at, payload } of rows) {
      const {
        name: title,
        completions,
        target_count: target,
        frequency,
      } = payload;
      const weekly = frequency === "weekly";
      const start = weekly ? weekStart : today;
      const count = completions.reduce(
        (sum, c) => (c.date >= start && c.date <= today ? sum + c.count : sum),
        0,
      );
      if (count >= target) {
        if (weekly || !enabled("milestone")) continue;
        const { current } = getStreak(completions, target, today);
        // The shared streak helper caps at 365. Avoid repeating that milestone.
        if (
          !milestones.has(current) ||
          (current === 365 &&
            getStreak(completions, target, yesterday).current === 365)
        )
          continue;
        const changed = new Date(updated_at);
        if (!Number.isFinite(changed.getTime()) || day(changed) !== today)
          continue;
        result.push({
          id,
          event: "milestone",
          title,
          body: `${current}-day streak reached`,
          instant: changed.toISOString(),
        });
        continue;
      }
      const streak = weekly
        ? 0
        : getStreak(completions, target, yesterday).current;
      const risk = streak > 0 && enabled("streak_at_risk");
      const progress = `${count} of ${target} completed ${weekly ? "this week" : "today"}`;
      result.push({
        id,
        title,
        event: risk ? "streak_at_risk" : "check_in",
        body: risk ? `Keep your ${streak}-day streak · ${progress}` : progress,
      });
    }
    return result;
  },
});

const fitness = routine({
  moduleType: "fitness_workout",
  weekdays: [1, 3, 5],
  schema: FitnessWorkoutSchema.pick({
    date: true,
    duration_minutes: true,
  }).strip(),
  fields: ["date", "duration_minutes"],
  filter: (today) => ({
    "payload.date": { $gte: shift(today, -7), $lte: today },
  }),
  alerts(rows, { today, weekday, selected }) {
    const result: Alert[] = [];
    if (selected && !rows.some((row) => row.payload.date === today)) {
      result.push({
        event: "workout",
        title: "Workout day",
        body: "Log today’s workout in Fitness.",
        url: "/admin/fitness?tab=workout",
      });
    }
    if (weekday === 1) {
      const monday = shift(today, -7);
      const lastWeek = rows.filter(
        ({ payload }) => payload.date >= monday && payload.date < today,
      );
      const minutes = lastWeek.reduce(
        (sum, { payload }) => sum + (payload.duration_minutes ?? 0),
        0,
      );
      if (lastWeek.length)
        result.push({
          event: "weekly_progress",
          title: "Last week in Fitness",
          body:
            `${lastWeek.length} workout${lastWeek.length === 1 ? "" : "s"}` +
            (minutes ? ` · ${Math.round(minutes)} minutes logged` : ""),
        });
    }
    return result;
  },
});

const shopping = routine({
  moduleType: "shopping_list",
  weekdays: daily,
  schema: ShoppingListSchema,
  fields: ["title", "is_completed", "items"],
  filter: () => ({ "payload.is_completed": { $ne: true } }),
  alerts(rows) {
    const lists = rows
      .filter(({ payload }) => !payload.is_completed)
      .map(({ payload }) => ({
        title: payload.title,
        remaining: summarizeList(payload).remainingItems,
      }))
      .filter((list) => list.remaining > 0)
      .sort((a, b) => b.remaining - a.remaining);
    if (!lists.length) return [];
    const total = lists.reduce((sum, list) => sum + list.remaining, 0);
    return [
      {
        event: "shopping_reminder",
        title: `${total} shopping item${total === 1 ? "" : "s"} left`,
        body:
          lists
            .slice(0, 3)
            .map((list) => `${list.title} (${list.remaining})`)
            .join(" · ") +
          (lists.length > 3 ? ` · +${lists.length - 3} more lists` : ""),
      },
    ];
  },
});

const books = routine({
  moduleType: "book",
  weekdays: [1],
  schema: BookSchema.pick({ status: true, finished_at: true }),
  fields: ["status", "finished_at"],
  filter: () => ({
    "payload.status": "completed",
    "payload.finished_at": { $exists: true },
  }),
  alerts(rows, { day, today, config }) {
    const settings = config.bookshelfSettings as
      | { yearlyGoal?: number }
      | undefined;
    const goal = settings?.yearlyGoal;
    if (!goal || !Number.isInteger(goal) || goal <= 0) return [];
    const year = today.slice(0, 4);
    const completed = rows.filter(({ payload }) => {
      const date = payload.finished_at;
      if (payload.status !== "completed" || !date) return false;
      const finished = date.endsWith("T00:00:00.000Z")
        ? date.slice(0, 10)
        : day(date);
      return finished.startsWith(year) && finished <= today;
    }).length;
    if (completed >= goal) return [];
    return [
      {
        event: "reading_goal",
        title: year + " reading goal",
        body: `${completed} of ${goal} books finished · ${goal - completed} remaining`,
      },
    ];
  },
});

const reading = routine({
  moduleType: "reading_item",
  weekdays: [1],
  schema: ReadingItemSchema,
  fields: ["title", "url", "priority", "is_read"],
  filter: () => ({ "payload.is_read": { $ne: true } }),
  alerts(items) {
    const { rows } = getQueue(items, initialFilters);
    if (!rows.length) return [];
    const high = rows.filter((row) => row.payload.priority === "high").length;
    return [
      {
        event: "unread_digest",
        title: `${rows.length} unread · ${high} high priority`,
        body: rows
          .slice(0, 3)
          .map((row) => row.payload.title)
          .join("\n"),
      },
    ];
  },
});

export const routineSources: NotificationSource[] = [
  habits,
  fitness,
  shopping,
  books,
  reading,
];
