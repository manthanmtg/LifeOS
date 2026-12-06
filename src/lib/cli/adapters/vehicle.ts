/**
 * Vehicle Manager CLI adapter (`vehicle`).
 */

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { VehicleSchema } from "@/lib/schemas";

const VehicleCurrencySchema = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/, "Use a 3-letter ISO currency code")
  .default("INR");
import { CliErrors, zodDetails } from "../errors";
import {
  decodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  type ContentRecord,
} from "../version";
import {
  casUpdateRecord,
  CliDateInputSchema,
  createContentAdapter,
  loadTypedRecord,
  matchesSearchFields,
  normalizeCliDate,
  paginateFilteredRecords,
  parseDeclaredFilters,
  parseEnumFilter,
  PROTECTED_RECORD_FIELDS,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const FUEL_TYPES = [
  "petrol",
  "diesel",
  "electric",
  "hybrid",
  "cng",
  "lpg",
  "other",
] as const;

const ServiceRecordInputSchema = z
  .object({
    id: z.string().trim().min(1).max(100).optional(),
    date: CliDateInputSchema,
    type: z
      .enum([
        "routine",
        "repair",
        "inspection",
        "tire",
        "oil_change",
        "brake",
        "battery",
        "wash",
        "other",
      ])
      .default("routine"),
    description: z.string().trim().min(1).max(500),
    odometer: z.number().min(0).optional(),
    cost: z.number().min(0).optional(),
    currency: VehicleCurrencySchema,
    garage: z.string().trim().max(200).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

const FuelLogInputSchema = z
  .object({
    id: z.string().trim().min(1).max(100).optional(),
    date: CliDateInputSchema,
    quantity: z.number().positive(),
    fuel_unit: z.enum(["liters", "gallons"]).default("liters"),
    cost: z.number().min(0),
    currency: VehicleCurrencySchema,
    odometer: z.number().min(0).optional(),
    full_tank: z.boolean().default(true),
    station: z.string().trim().max(200).optional(),
  })
  .strict();

const DocumentEntryInputSchema = z
  .object({
    id: z.string().trim().min(1).max(100).optional(),
    type: z
      .enum([
        "insurance",
        "registration",
        "pollution",
        "license",
        "warranty",
        "other",
      ])
      .default("other"),
    title: z.string().trim().min(1).max(200),
    expiry_date: CliDateInputSchema.optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const VehicleCreateInputSchema = VehicleSchema.extend({
  insurance_expiry: CliDateInputSchema.optional(),
  pollution_certificate_expiry: CliDateInputSchema.optional(),
  next_service_due: CliDateInputSchema.optional(),
  service_records: z.array(ServiceRecordInputSchema).default([]),
  fuel_logs: z.array(FuelLogInputSchema).default([]),
  documents: z.array(DocumentEntryInputSchema).default([]),
}).strict();

export const VehicleUpdateInputSchema = VehicleCreateInputSchema.partial()
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const VehicleAddEntryInputSchema = z
  .object({
    kind: z.enum(["service", "fuel", "document"]),
    entry: z.record(z.string(), z.unknown()),
  })
  .strict();

export const VehicleUpdateEntryInputSchema = z
  .object({
    kind: z.enum(["service", "fuel", "document"]),
    entry_id: z.string().trim().min(1).max(100),
    patch: z.record(z.string(), z.unknown()),
  })
  .strict();

export const VehicleRemoveEntryInputSchema = z
  .object({
    kind: z.enum(["service", "fuel", "document"]),
    entry_id: z.string().trim().min(1).max(100),
  })
  .strict();

const ARRAY_KEY: Record<"service" | "fuel" | "document", string> = {
  service: "service_records",
  fuel: "fuel_logs",
  document: "documents",
};

function normalizeEntryDates(entry: Record<string, unknown>) {
  const next = { ...entry };
  for (const key of ["date", "expiry_date"] as const) {
    if (typeof next[key] === "string") {
      next[key] = normalizeCliDate(next[key] as string, "start");
    }
  }
  if (!next.id || typeof next.id !== "string") {
    next.id = randomUUID();
  }
  return next;
}

function normalizeVehicleDates(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...raw };
  for (const field of [
    "insurance_expiry",
    "pollution_certificate_expiry",
    "next_service_due",
  ] as const) {
    if (typeof next[field] === "string") {
      next[field] = normalizeCliDate(next[field] as string, "start");
    }
  }
  for (const arrField of [
    "service_records",
    "fuel_logs",
    "documents",
  ] as const) {
    if (Array.isArray(next[arrField])) {
      next[arrField] = next[arrField].map((item) =>
        item && typeof item === "object"
          ? normalizeEntryDates(item as Record<string, unknown>)
          : item,
      );
    }
  }
  return next;
}

export function createVehicleAdapter() {
  const crud = createContentAdapter({
    resource: "vehicle",
    contentType: "vehicle",
  });

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, ["fuel_type", "search"]);
      const fuelType = parseEnumFilter(
        "fuel_type",
        filters.fuel_type,
        FUEL_TYPES,
      );

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "vehicle",
            fingerprint,
          )
        : undefined;
      const extraFilter: Record<string, unknown> = {};
      if (fuelType) extraFilter["payload.fuel_type"] = fuelType;

      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "vehicle",
          moduleType: "vehicle",
          limit,
          cursor,
          fingerprint,
          extraFilter,
        });
        return {
          data: records.map((r) => projectRecord(withNormalizedId(r))),
          nextCursor,
        };
      }

      const all = (await ctx.db
        .collection<ContentRecord>("content")
        .find({ module_type: "vehicle", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        return matchesSearchFields(
          [p.name, p.make, p.model, p.registration_number, p.notes],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "vehicle",
        limit,
        cursor,
        fingerprint,
      });
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsedInput = VehicleCreateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "Vehicle failed validation.",
          zodDetails(parsedInput.error),
        );
      }
      const normalized = normalizeVehicleDates(
        parsedInput.data as Record<string, unknown>,
      );
      return crud.create({ ...ctx, body: { input: normalized } });
    },

    async update(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      for (const field of Object.keys(input)) {
        if (PROTECTED_RECORD_FIELDS.has(field)) {
          throw CliErrors.invalidInput(
            `Field "${field}" is not writable through the CLI.`,
          );
        }
      }
      const parsedPartial = VehicleUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "Vehicle update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }
      const normalized = normalizeVehicleDates(
        parsedPartial.data as Record<string, unknown>,
      );
      return crud.update({
        ...ctx,
        body: { version: ctx.body?.version, input: normalized },
      });
    },

    async "add-entry"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "vehicle", ctx.id);
      const parsed = VehicleAddEntryInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Vehicle entry failed validation.",
          zodDetails(parsed.error),
        );
      }
      const { kind, entry } = parsed.data;
      const schema =
        kind === "service"
          ? ServiceRecordInputSchema
          : kind === "fuel"
            ? FuelLogInputSchema
            : DocumentEntryInputSchema;
      const parsedEntry = schema.safeParse(entry);
      if (!parsedEntry.success) {
        throw CliErrors.validationFailed(
          `Invalid ${kind} entry.`,
          zodDetails(parsedEntry.error),
        );
      }
      const normalizedEntry = normalizeEntryDates(
        parsedEntry.data as Record<string, unknown>,
      );
      const field = ARRAY_KEY[kind];
      const current = record.payload as Record<string, unknown>;
      const list = Array.isArray(current[field])
        ? [...(current[field] as unknown[]), normalizedEntry]
        : [normalizedEntry];
      const verified = VehicleSchema.safeParse({ ...current, [field]: list });
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Vehicle payload failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async "update-entry"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "vehicle", ctx.id);
      const parsed = VehicleUpdateEntryInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Vehicle entry update failed validation.",
          zodDetails(parsed.error),
        );
      }
      const { kind, entry_id, patch } = parsed.data;
      const field = ARRAY_KEY[kind];
      const current = record.payload as Record<string, unknown>;
      const list = Array.isArray(current[field])
        ? [...(current[field] as Array<Record<string, unknown>>)]
        : [];
      const idx = list.findIndex((item) => item.id === entry_id);
      if (idx === -1) {
        throw CliErrors.recordNotFound("vehicle", "Entry not found.");
      }
      const mergedEntry = normalizeEntryDates({
        ...list[idx],
        ...patch,
        id: entry_id,
      });
      list[idx] = mergedEntry;
      const verified = VehicleSchema.safeParse({ ...current, [field]: list });
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Updated vehicle entry failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async "remove-entry"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "vehicle", ctx.id);
      const parsed = VehicleRemoveEntryInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Remove vehicle entry failed validation.",
          zodDetails(parsed.error),
        );
      }
      const field = ARRAY_KEY[parsed.data.kind];
      const current = record.payload as Record<string, unknown>;
      const list = Array.isArray(current[field])
        ? (current[field] as Array<Record<string, unknown>>)
        : [];
      const nextList = list.filter((item) => item.id !== parsed.data.entry_id);
      if (nextList.length === list.length) {
        throw CliErrors.recordNotFound("vehicle", "Entry not found.");
      }
      const verified = VehicleSchema.safeParse({
        ...current,
        [field]: nextList,
      });
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Updated vehicle payload failed validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },
  };
}
