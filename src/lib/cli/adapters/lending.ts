/**
 * Lending CLI adapter (`lending_loan`).
 *
 * Amounts are denominated in minor units (integer paise: 100 paise = ₹1),
 * matching `LendingLoanSchema`.
 */

import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { z } from "zod";
import {
  BorrowerIdSchema,
  BorrowerNameSchema,
  LENDING_TYPE,
  LendingLoanSchema,
  outstanding,
  type LendingLoan,
} from "@/modules/lending/model";
import type { ContentDocument } from "@/lib/types";
import { CliErrors, zodDetails } from "../errors";
import {
  conditionFilter,
  contentIdValid,
  decodeCursor,
  fetchContentPage,
  filterFingerprint,
  parseLimit,
  projectRecord,
  recordVersion,
  stripUndefinedDeep,
  versionFormatValid,
  type ContentRecord,
} from "../version";
import {
  casUpdateRecord,
  loadTypedRecord,
  matchesSearchFields,
  paginateFilteredRecords,
  parseDeclaredFilters,
  parseEnumFilter,
  withNormalizedId,
  type ContentActionContext,
} from "./content";

const LENDING_STATUSES = ["open", "settled"] as const;

export const LendingCreateInputSchema = z
  .object({
    id: BorrowerIdSchema.optional(),
    borrower_id: BorrowerIdSchema,
    principal: z.number().int().positive().max(100_000_000_000),
    lent_on: z.iso.date(),
    due_on: z.iso.date().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine(
    (v) => v.due_on === undefined || v.due_on >= v.lent_on,
    "Due date must be on or after the loan date.",
  );

export const LendingUpdateInputSchema = z
  .object({
    principal: z.number().int().positive().max(100_000_000_000).optional(),
    due_on: z.iso.date().nullable().optional(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field to update.",
  );

export const LendingRepayInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    amount: z.number().int().positive().max(100_000_000_000),
    paid_on: z.iso.date().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export function createLendingAdapter() {
  return {
    async list(ctx: ContentActionContext) {
      const limit = parseLimit(ctx.query.get("limit"));
      const filters = parseDeclaredFilters(ctx.query, [
        "borrower_id",
        "status",
        "search",
      ]);
      if (filters.borrower_id && !contentIdValid(filters.borrower_id)) {
        throw CliErrors.invalidInput("borrower_id must be a 24-hex ObjectId.");
      }
      const status = parseEnumFilter(
        "status",
        filters.status,
        LENDING_STATUSES,
      );

      const fingerprint = filterFingerprint(filters);
      const cursor = ctx.query.get("cursor")
        ? decodeCursor(
            ctx.query.get("cursor") as string,
            "lending",
            fingerprint,
          )
        : undefined;

      const extraFilter: Record<string, unknown> = {};
      if (filters.borrower_id) {
        extraFilter["payload.borrower_id"] = filters.borrower_id.toLowerCase();
      }

      if (!status && !filters.search) {
        const { records, nextCursor } = await fetchContentPage(ctx.db, {
          resource: "lending",
          moduleType: LENDING_TYPE,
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
        .find({ module_type: LENDING_TYPE, ...extraFilter })
        .toArray()) as ContentRecord[];
      const matched = all.filter((record) => {
        const loan = record.payload as LendingLoan;
        if (status === "open" && outstanding(loan) <= 0) return false;
        if (status === "settled" && outstanding(loan) > 0) return false;
        return matchesSearchFields(
          [loan.borrower_name, loan.note],
          filters.search,
        );
      });
      return paginateFilteredRecords(matched, {
        resource: "lending",
        limit,
        cursor,
        fingerprint,
      });
    },

    async get(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, LENDING_TYPE, ctx.id);
      return { data: projectRecord(record) };
    },

    async create(ctx: ContentActionContext) {
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsed = LendingCreateInputSchema.safeParse(input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Loan input failed validation.",
          zodDetails(parsed.error),
        );
      }

      const borrower = await ctx.db.collection("content").findOne({
        _id: new ObjectId(parsed.data.borrower_id),
        module_type: "person",
      });
      if (!borrower) {
        throw CliErrors.recordNotFound(
          "people",
          "Borrower contact not found in People.",
        );
      }
      const borrowerName = BorrowerNameSchema.safeParse(
        (borrower.payload as { name?: unknown } | undefined)?.name,
      );
      if (!borrowerName.success) {
        throw CliErrors.validationFailed(
          "Selected People contact needs a valid name before recording a loan.",
          [],
        );
      }

      const payloadCandidate: LendingLoan = {
        borrower_id: parsed.data.borrower_id,
        borrower_name: borrowerName.data,
        principal: parsed.data.principal,
        lent_on: parsed.data.lent_on,
        due_on: parsed.data.due_on,
        note: parsed.data.note,
        repayments: [],
      };
      const verified = LendingLoanSchema.safeParse(payloadCandidate);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Loan failed schema validation.",
          zodDetails(verified.error),
        );
      }

      const now = new Date().toISOString();
      const storedPayload = stripUndefinedDeep(verified.data);
      const _id = parsed.data.id
        ? new ObjectId(parsed.data.id)
        : new ObjectId();
      const doc: ContentDocument = {
        _id,
        module_type: LENDING_TYPE,
        is_public: false,
        created_at: now,
        updated_at: now,
        payload: storedPayload,
      };
      try {
        await ctx.db.collection("content").insertOne(doc as never);
      } catch (err) {
        if ((err as { code?: number })?.code === 11000) {
          throw CliErrors.conflict("A loan with this id already exists.");
        }
        throw err;
      }
      return {
        data: {
          id: _id.toHexString(),
          version: recordVersion({
            payload: storedPayload,
            is_public: false,
            created_at: now,
            updated_at: now,
          }),
          is_public: false,
          created_at: now,
          updated_at: now,
          payload: storedPayload,
        },
        status: 201,
      };
    },

    async update(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, LENDING_TYPE, ctx.id);
      const input = ctx.body?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw CliErrors.invalidInput(
          "A JSON body with an `input` object is required.",
        );
      }
      const parsed = LendingUpdateInputSchema.safeParse(input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Loan update failed validation.",
          zodDetails(parsed.error),
        );
      }
      const current = { ...(record.payload as LendingLoan) };
      if (parsed.data.principal !== undefined) {
        current.principal = parsed.data.principal;
      }
      if (parsed.data.due_on === null) delete current.due_on;
      else if (parsed.data.due_on !== undefined)
        current.due_on = parsed.data.due_on;
      if (parsed.data.note === null) delete current.note;
      else if (parsed.data.note !== undefined) current.note = parsed.data.note;

      const verified = LendingLoanSchema.safeParse(current);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Updated loan failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async delete(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, LENDING_TYPE, ctx.id);
      if (!versionFormatValid(ctx.body?.version)) {
        throw CliErrors.invalidInput(
          "An observed `version` token is required for deletes.",
        );
      }
      if (recordVersion(record) !== ctx.body?.version) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }
      const deleted = await ctx.db
        .collection("content")
        .findOneAndDelete(conditionFilter(record));
      if (!deleted) {
        throw CliErrors.conflict(
          "The record changed since it was observed. Get the current record and retry.",
        );
      }
      return { data: { id: ctx.id, deleted: true } };
    },

    async repay(ctx: ContentActionContext) {
      const record = await loadTypedRecord(ctx.db, LENDING_TYPE, ctx.id);
      const parsed = LendingRepayInputSchema.safeParse(ctx.body?.input);
      if (!parsed.success) {
        throw CliErrors.validationFailed(
          "Repayment input failed validation.",
          zodDetails(parsed.error),
        );
      }
      const loan = record.payload as LendingLoan;
      const repayment = {
        id: parsed.data.id ?? randomUUID(),
        amount: parsed.data.amount,
        paid_on: parsed.data.paid_on ?? new Date().toISOString().slice(0, 10),
        ...(parsed.data.note ? { note: parsed.data.note } : {}),
      };
      if (loan.repayments.some((r) => r.id === repayment.id)) {
        throw CliErrors.conflict("Repayment id already exists on this loan.");
      }
      if (repayment.paid_on < loan.lent_on) {
        throw CliErrors.validationFailed(
          "Repayment date must be on or after the loan date.",
          [],
        );
      }
      if (repayment.amount > outstanding(loan)) {
        throw CliErrors.validationFailed(
          "Repayment exceeds the outstanding balance.",
          [],
        );
      }
      const nextPayload = {
        ...loan,
        repayments: [...loan.repayments, repayment],
      };
      const verified = LendingLoanSchema.safeParse(nextPayload);
      if (!verified.success) {
        throw CliErrors.validationFailed(
          "Loan failed schema validation.",
          zodDetails(verified.error),
        );
      }
      return {
        data: await casUpdateRecord(ctx.db, record, ctx.body?.version, {
          payload: verified.data as Record<string, unknown>,
        }),
      };
    },

    async borrowers(ctx: ContentActionContext) {
      const docs = await ctx.db
        .collection("content")
        .find({ module_type: "person" })
        .sort({ "payload.name": 1 })
        .toArray();
      const borrowers = docs.flatMap((doc) => {
        const p = (doc.payload ?? {}) as Record<string, unknown>;
        const nameRes = BorrowerNameSchema.safeParse(p.name);
        if (!nameRes.success) return [];
        return [
          {
            id: String(doc._id),
            name: nameRes.data,
            email: typeof p.email === "string" ? p.email : undefined,
            phone: typeof p.phone === "string" ? p.phone : undefined,
            company: typeof p.company === "string" ? p.company : undefined,
          },
        ];
      });
      return { data: borrowers };
    },
  };
}
