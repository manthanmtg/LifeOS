import { z } from "zod";
import { CalendarDateSchema } from "@/lib/schemas";
import {
  HABIT_DEFAULTS,
  computeMetrics,
  type Habit,
} from "@/modules/habits/components/types";
import { CliErrors, zodDetails } from "../errors";
import { subdocumentVersion, versionFormatValid } from "../version";
import { createContentAdapter, type ContentActionContext } from "./content";

export const HabitCheckInSchema = z
  .object({ date: CalendarDateSchema })
  .strict();
export const HabitSettingsSchema = z
  .object({
    defaultFrequency: z.enum(["daily", "weekly"]).optional(),
    defaultTarget: z.number().int().positive().optional(),
    weekStartMon: z.boolean().optional(),
    heatmapMonths: z
      .union([z.literal(3), z.literal(6), z.literal(12)])
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export function createHabitsAdapter() {
  const crud = createContentAdapter({
    resource: "habits",
    contentType: "habit",
  });
  async function changeCompletion(ctx: ContentActionContext, undo: boolean) {
    const parsed = HabitCheckInSchema.safeParse(ctx.body?.input);
    if (!parsed.success)
      throw CliErrors.validationFailed(
        "Invalid check-in date.",
        zodDetails(parsed.error),
      );
    const record = (await crud.get(ctx)).data;
    const payload = record.payload as {
      completions: { date: string; count: number }[];
      target_count: number;
    };
    const completions = payload.completions.map((entry) => ({ ...entry }));
    const index = completions.findIndex(
      (entry) => entry.date === parsed.data.date,
    );
    if (undo) {
      if (index >= 0) completions.splice(index, 1);
    } else if (index >= 0) {
      completions[index].count = Math.min(
        completions[index].count + 1,
        payload.target_count,
      );
    } else {
      completions.push({ date: parsed.data.date, count: 1 });
    }
    return crud.update({
      ...ctx,
      body: { ...ctx.body, input: { completions } },
    });
  }
  return {
    ...crud,
    async metrics(ctx: ContentActionContext) {
      const parsed = HabitCheckInSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Invalid metrics date.",
          zodDetails(parsed.error),
        );
      const records = await ctx.db
        .collection("content")
        .find({ module_type: "habit" })
        .toArray();
      const habits = records.map((record) => ({
        ...record,
        _id: String(record._id),
      })) as unknown as Habit[];
      const [year, month, day] = parsed.data.date.split("-").map(Number);
      return { data: computeMetrics(habits, new Date(year, month - 1, day)) };
    },
    "check-in": (ctx: ContentActionContext) => changeCompletion(ctx, false),
    "undo-check-in": (ctx: ContentActionContext) => changeCompletion(ctx, true),
    async "settings-get"(ctx: ContentActionContext) {
      const doc = await ctx.db
        .collection<{
          _id: string;
          habitSettings?: Record<string, unknown>;
        }>("system")
        .findOne({ _id: "global" });
      const raw = doc?.habitSettings;
      return {
        data: {
          version: subdocumentVersion(raw),
          settings: { ...HABIT_DEFAULTS, ...raw },
        },
      };
    },
    async "settings-update"(ctx: ContentActionContext) {
      if (!versionFormatValid(ctx.body?.version))
        throw CliErrors.invalidInput(
          "An observed `version` token is required for updates.",
        );
      const parsed = HabitSettingsSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Settings update failed validation.",
          zodDetails(parsed.error),
        );
      const collection = ctx.db.collection<{
        _id: string;
        habitSettings?: Record<string, unknown>;
      }>("system");
      const raw = (await collection.findOne({ _id: "global" }))?.habitSettings;
      if (subdocumentVersion(raw) !== ctx.body?.version)
        throw CliErrors.conflict(
          "Settings changed; read them again and retry.",
        );
      const settings = { ...HABIT_DEFAULTS, ...raw, ...parsed.data };
      const updated = await collection.findOneAndUpdate(
        { _id: "global", habitSettings: raw },
        { $set: { habitSettings: settings } },
        { returnDocument: "after" },
      );
      if (!updated)
        throw CliErrors.conflict(
          "Settings changed; read them again and retry.",
        );
      return { data: { version: subdocumentVersion(settings), settings } };
    },
  };
}
