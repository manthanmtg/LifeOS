/**
 * EMI Tracker CLI adapter (`emi_loan`).
 */

import { z } from "zod";
import { EmiLoanSchema } from "@/lib/schemas";
import {
  computeSchedule,
  roundTo,
  toCSV,
} from "@/modules/emi-tracker/lib/emi-utils";
import type { EmiLoan } from "@/modules/emi-tracker/types";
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

const EMI_STATUSES = ["active", "closed", "archived"] as const;
const EMI_INTEREST_TYPES = ["fixed", "floating"] as const;

export const EmiCreateInputSchema = EmiLoanSchema.extend({
  start_date: CliDateInputSchema,
  first_due_date: CliDateInputSchema.optional(),
  closed_at: CliDateInputSchema.optional(),
}).strict();

// Unwrap ZodDefault before marking fields optional so Zod v4 does not
// inject defaults (like `payments: []`, `rate_adjustments: []`, or
// `status: "active"`) for omitted keys during partial updates.
const EmiUpdateShape = Object.fromEntries(
  Object.entries(EmiCreateInputSchema.shape).map(([key, schema]) => [
    key,
    (schema instanceof z.ZodDefault ? schema.unwrap() : schema).optional(),
  ]),
) as {
  [K in keyof typeof EmiCreateInputSchema.shape]: z.ZodOptional<
    (typeof EmiCreateInputSchema.shape)[K] extends z.ZodDefault<infer Inner>
      ? Inner
      : (typeof EmiCreateInputSchema.shape)[K]
  >;
};

export const EmiUpdateInputSchema = z
  .object(EmiUpdateShape)
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

const EmiPaymentReceiptUrlSchema =
  EmiLoanSchema.shape.payments.unwrap().element.shape.receipt_url;

export const EmiPaymentInputSchema = z
  .object({
    date: CliDateInputSchema.optional(),
    amount: z
      .number()
      .positive("Payment amount must be greater than 0")
      .optional(),
    note: z.string().trim().max(2000).optional(),
    receipt_url: EmiPaymentReceiptUrlSchema,
  })
  .strict();

export const EmiPrepaymentInputSchema = z
  .object({
    date: CliDateInputSchema.optional(),
    amount: z.number().positive("Prepayment amount must be greater than 0"),
    note: z.string().trim().max(2000).optional(),
    receipt_url: EmiPaymentReceiptUrlSchema,
  })
  .strict();

export const EmiRateChangeInputSchema = z
  .object({
    effective_date: CliDateInputSchema.optional(),
    annual_interest_rate: z.number().min(0, "Interest rate cannot be negative"),
    note: z.string().trim().max(2000).optional(),
  })
  .strict();

export const EmiSimulateInputSchema = z
  .object({
    extra_monthly: z.number().min(0).default(0),
    new_rate: z.number().min(0).optional(),
    decimals: z.number().int().min(0).max(4).default(2),
  })
  .strict();

function normalizeEmiDates(
  input: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...input };
  for (const field of ["start_date", "first_due_date", "closed_at"] as const) {
    if (typeof next[field] === "string") {
      next[field] = normalizeCliDate(next[field] as string, "start");
    }
  }
  return next;
}

export function createEmiTrackerAdapter() {
  const crud = createContentAdapter({
    resource: "emi-tracker",
    contentType: "emi_loan",
  });

  async function appendPayment(
    ctx: ContentActionContext,
    kind: "emi" | "prepayment",
  ) {
    const record = await loadTypedRecord(ctx.db, "emi_loan", ctx.id);
    const schema =
      kind === "emi" ? EmiPaymentInputSchema : EmiPrepaymentInputSchema;
    const parsed = schema.safeParse(ctx.body?.input ?? {});
    if (!parsed.success) {
      throw CliErrors.validationFailed(
        "Payment input failed validation.",
        zodDetails(parsed.error),
      );
    }

    const loan = record.payload as EmiLoan["payload"];
    const amount = parsed.data.amount ?? loan.monthly_emi;
    const payment = {
      date: parsed.data.date
        ? normalizeCliDate(parsed.data.date, "start")
        : new Date().toISOString(),
      amount,
      kind,
      ...(parsed.data.note ? { note: parsed.data.note } : {}),
      ...(parsed.data.receipt_url
        ? { receipt_url: parsed.data.receipt_url }
        : {}),
    };
    const nextPayload = {
      ...loan,
      payments: [...(loan.payments ?? []), payment],
    };
    const verified = EmiLoanSchema.safeParse(nextPayload);
    if (!verified.success) {
      throw CliErrors.validationFailed(
        "Updated loan payload failed validation.",
        zodDetails(verified.error),
      );
    }
    return {
      data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
        payload: verified.data as Record<string, unknown>,
      }),
    };
  }

  return {
    ...crud,
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "status",
        "interest_type",
        "category",
        "search",
      ]);
      const status = parseEnumFilter("status", filters.status, EMI_STATUSES);
      const interestType = parseEnumFilter(
        "interest_type",
        filters.interest_type,
        EMI_INTEREST_TYPES,
      );

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "emi-tracker",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (status) extraFilter["payload.status"] = status;
      if (interestType) extraFilter["payload.interest_type"] = interestType;
      if (filters.category) extraFilter["payload.category"] = filters.category;

      if (!filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "emi-tracker",
          moduleType: "emi_loan",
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
        .find({ module_type: "emi_loan", ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const p = (record.payload ?? {}) as Record<string, unknown>;
        return matchesSearchFields(
          [p.title, p.lender_name, p.category],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "emi-tracker",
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
      const parsedInput = EmiCreateInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw CliErrors.validationFailed(
          "EMI loan input failed validation.",
          zodDetails(parsedInput.error),
        );
      }
      const normalized = normalizeEmiDates(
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
      const parsedPartial = EmiUpdateInputSchema.safeParse(input);
      if (!parsedPartial.success) {
        throw CliErrors.validationFailed(
          "EMI loan update failed validation.",
          zodDetails(parsedPartial.error),
        );
      }
      const normalized = normalizeEmiDates(
        parsedPartial.data as Record<string, unknown>,
      );
      return crud.update({
        ...ctx,
        body: { version: ctx.body?.version, input: normalized },
      });
    },

    async schedule(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "emi_loan", ctx.id);
      const loan = record.payload as EmiLoan["payload"];
      const res = computeSchedule(loan, 2);
      return {
        data: {
          loanId: String(record._id),
          title: loan.title,
          currency: loan.currency,
          ...res,
        },
      };
    },

    async simulate(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "emi_loan", ctx.id);
      const parsed = EmiSimulateInputSchema.safeParse(ctx.body?.input ?? {});
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Simulation input failed validation.",
          zodDetails(parsed.error),
        );
      }
      const loan = record.payload as EmiLoan["payload"];
      const decimals = parsed.data.decimals;
      const baseline = computeSchedule(loan, decimals);
      const simulatedLoan: EmiLoan["payload"] = {
        ...loan,
        monthly_emi: roundTo(
          loan.monthly_emi + parsed.data.extra_monthly,
          decimals,
        ),
        annual_interest_rate: parsed.data.new_rate ?? loan.annual_interest_rate,
      };
      const simulated = computeSchedule(simulatedLoan, decimals);
      return {
        data: {
          loanId: String(record._id),
          title: loan.title,
          baseline: {
            months: baseline.rows.length,
            totalInterest: baseline.totals.total_interest,
            totalPaid: baseline.totals.total_emi,
            payoffDate: baseline.rows.at(-1)?.due_date ?? null,
          },
          simulated: {
            months: simulated.rows.length,
            totalInterest: simulated.totals.total_interest,
            totalPaid: simulated.totals.total_emi,
            payoffDate: simulated.rows.at(-1)?.due_date ?? null,
          },
          monthsSaved: Math.max(
            0,
            baseline.rows.length - simulated.rows.length,
          ),
          interestSaved: roundTo(
            Math.max(
              0,
              baseline.totals.total_interest - simulated.totals.total_interest,
            ),
            decimals,
          ),
        },
      };
    },

    async "record-payment"(ctx: ContentActionContext) {
      return appendPayment(ctx, "emi");
    },

    async "record-prepayment"(ctx: ContentActionContext) {
      return appendPayment(ctx, "prepayment");
    },

    async "record-rate-change"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "emi_loan", ctx.id);
      const loan = record.payload as EmiLoan["payload"];
      if (loan.interest_type !== "floating") {
        throw CliErrors.invalidInput(
          "Rate adjustments apply only to floating-rate loans.",
        );
      }
      const parsed = EmiRateChangeInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Rate adjustment input failed validation.",
          zodDetails(parsed.error),
        );
      }
      const adjustment = {
        effective_date: parsed.data.effective_date
          ? normalizeCliDate(parsed.data.effective_date, "start")
          : new Date().toISOString(),
        annual_interest_rate: parsed.data.annual_interest_rate,
        ...(parsed.data.note ? { note: parsed.data.note } : {}),
      };
      const nextPayload = {
        ...loan,
        rate_adjustments: [...(loan.rate_adjustments ?? []), adjustment],
      };
      const verified = EmiLoanSchema.safeParse(nextPayload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Updated loan payload failed validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async "export-schedule"(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, "emi_loan", ctx.id);
      const loan = record.payload as EmiLoan["payload"];
      const res = computeSchedule(loan, 2);
      const csv = toCSV(
        res.rows.map((r) => ({
          month: r.index,
          dueDate: r.due_date,
          rate: r.annual_rate,
          opening: r.opening_balance,
          emi: r.emi,
          interest: r.interest,
          principal: r.principal,
          prepayment: r.prepayment,
          closing: r.closing_balance,
        })),
      );
      const slug =
        loan.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "loan";
      return {
        data: {
          filename: `${slug}-schedule.csv`,
          format: "csv",
          rowCount: res.rows.length,
          csv,
        },
      };
    },
  };
}
