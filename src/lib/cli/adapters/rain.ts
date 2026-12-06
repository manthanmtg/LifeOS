import { z } from "zod";
import { CliErrors, zodDetails } from "../errors";
import { subdocumentVersion, versionFormatValid } from "../version";
import { createContentAdapter, type ContentActionContext } from "./content";
import {
  buildRainAnalytics,
  CONVERSION_TO_MM,
  DEFAULT_RAIN_SETTINGS,
} from "@/modules/rain-tracker/utils";
import type { RainEntry } from "@/modules/rain-tracker/types";

export const RainAnalyticsInputSchema = z
  .object({
    area_id: z.string().min(1),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    unit: z.enum(["mm", "cm", "in", "in-cents", "cents"]).default("mm"),
  })
  .strict();
export const RainSettingsInputSchema = z
  .object({
    defaultUnit: z.enum(["mm", "cm", "in", "in-cents", "cents"]).optional(),
    chartType: z.enum(["bar", "area"]).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0);

export function createRainAdapter() {
  const crud = createContentAdapter({
    resource: "rain-tracker",
    contentType: "rain_area",
  });
  return {
    ...crud,
    async analytics(ctx: ContentActionContext) {
      const parsed = RainAnalyticsInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Analytics input failed validation.",
          zodDetails(parsed.error),
        );
      const { area_id, from, to, unit } = parsed.data;
      if (from && to && from > to)
        throw CliErrors.invalidInput(
          "The start date must not be after the end date.",
        );
      await crud.get({ ...ctx, id: area_id });
      const docs = await ctx.db
        .collection("content")
        .find({ module_type: "rain_entry", "payload.area_id": area_id })
        .toArray();
      const entries = docs
        .filter(
          (d) =>
            (!from || d.payload.date >= from) && (!to || d.payload.date <= to),
        )
        .map((d) => ({ ...d, _id: String(d._id) })) as unknown as RainEntry[];
      return {
        data: { area_id, unit, ...buildRainAnalytics(entries, area_id, unit) },
      };
    },
    async "settings-get"(ctx: ContentActionContext) {
      const doc = await ctx.db
        .collection<{
          _id: string;
          rainTrackerSettings?: Record<string, unknown>;
        }>("system")
        .findOne({ _id: "global" });
      const raw = doc?.rainTrackerSettings;
      return {
        data: {
          version: subdocumentVersion(raw),
          settings: { ...DEFAULT_RAIN_SETTINGS, ...raw },
        },
      };
    },
    async "settings-update"(ctx: ContentActionContext) {
      if (!versionFormatValid(ctx.body?.version))
        throw CliErrors.invalidInput(
          "An observed `version` token is required for updates.",
        );
      const parsed = RainSettingsInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success)
        throw CliErrors.validationFailed(
          "Settings update failed validation.",
          zodDetails(parsed.error),
        );
      const collection = ctx.db.collection<{
        _id: string;
        rainTrackerSettings?: Record<string, unknown>;
      }>("system");
      const doc = await collection.findOne({ _id: "global" });
      const raw = doc?.rainTrackerSettings;
      if (subdocumentVersion(raw) !== ctx.body?.version)
        throw CliErrors.conflict(
          "Settings changed; read them again and retry.",
        );
      const settings = { ...DEFAULT_RAIN_SETTINGS, ...raw, ...parsed.data };
      const updated = await collection.findOneAndUpdate(
        { _id: "global", rainTrackerSettings: raw },
        { $set: { rainTrackerSettings: settings } },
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

export function createRainEntryAdapter() {
  const crud = createContentAdapter({
    resource: "rain-tracker.entries",
    contentType: "rain_entry",
  });
  function normalize(input: Record<string, unknown>) {
    const unit = input.rainfall_unit;
    if (unit === "mm" || unit === "cm" || unit === "in") {
      if (typeof input.rainfall_amount === "number")
        return {
          ...input,
          rainfall_amount: input.rainfall_amount * CONVERSION_TO_MM[unit],
          rainfall_unit: "mm",
        };
    }
    return input;
  }
  return {
    ...crud,
    async create(ctx: ContentActionContext) {
      return crud.create({
        ...ctx,
        body: ctx.body?.input
          ? { ...ctx.body, input: normalize(ctx.body.input) }
          : ctx.body,
      });
    },
    async update(ctx: ContentActionContext) {
      if (
        ctx.body?.input?.rainfall_unit &&
        ctx.body.input.rainfall_amount === undefined
      )
        throw CliErrors.invalidInput(
          "Provide rainfall_amount when changing its unit.",
        );
      return crud.update({
        ...ctx,
        body: ctx.body?.input
          ? { ...ctx.body, input: normalize(ctx.body.input) }
          : ctx.body,
      });
    },
  };
}
