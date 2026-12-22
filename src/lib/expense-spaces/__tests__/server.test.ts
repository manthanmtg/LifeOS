// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId, type Collection, type Document } from "mongodb";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import type { ContentDocument } from "@/lib/types";
import type { ExpenseSpaceEntryPayload } from "@/modules/expense-spaces/types";
import {
  aggregateDistinctValues,
  bulkExpenseEntry,
  entryReceipts,
  logExpenseSpacesRouteError,
  requireExpenseSpacesAdmin,
} from "../server";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/auth", () => ({ verifyToken: vi.fn() }));

function makeEntryPayload(
  overrides: Partial<ExpenseSpaceEntryPayload> = {},
): ExpenseSpaceEntryPayload {
  return {
    space_key: "trip-2026",
    amount: 42.5,
    currency: "USD",
    description: "Airport taxi",
    paid_to: "City Cab",
    category_id: "transport",
    date: "2026-12-01",
    tags: ["travel"],
    ...overrides,
  };
}

describe("expense-spaces server helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("entryReceipts", () => {
    it("returns an empty array when no receipts are attached", () => {
      expect(entryReceipts(makeEntryPayload())).toEqual([]);
    });

    it("returns modern receipts in order", () => {
      const r1 = {
        filename: "a.pdf",
        content_type: "application/pdf",
        data: "AAA",
        size: 3,
      };
      const r2 = {
        filename: "b.png",
        content_type: "image/png",
        data: "BBB",
        size: 6,
      };

      expect(entryReceipts(makeEntryPayload({ receipts: [r1, r2] }))).toEqual([
        r1,
        r2,
      ]);
    });

    it("returns legacy single receipt when only receipt is present", () => {
      const legacy = {
        filename: "legacy.jpg",
        content_type: "image/jpeg",
        data: "CCC",
        size: 9,
      };

      expect(entryReceipts(makeEntryPayload({ receipt: legacy }))).toEqual([
        legacy,
      ]);
    });

    it("combines modern receipts followed by legacy receipt", () => {
      const modern = {
        filename: "modern.pdf",
        content_type: "application/pdf",
        data: "DDD",
        size: 12,
      };
      const legacy = {
        filename: "legacy.png",
        content_type: "image/png",
        data: "EEE",
        size: 15,
      };

      expect(
        entryReceipts(
          makeEntryPayload({ receipts: [modern], receipt: legacy }),
        ),
      ).toEqual([modern, legacy]);
    });
  });

  describe("bulkExpenseEntry", () => {
    it("maps entry metadata, strips receipt binary data, and excludes space/currency", () => {
      const id = new ObjectId("507f1f77bcf86cd799439011");
      const doc: ContentDocument<ExpenseSpaceEntryPayload> = {
        _id: id,
        module_type: "expense_space_entry",
        is_public: false,
        created_at: "2026-12-01T10:00:00.000Z",
        updated_at: "2026-12-02T12:00:00.000Z",
        payload: makeEntryPayload({
          subcategory_id: "taxi",
          payment_method: "Credit Card",
          reference: "TX-123",
          notes: "Reimbursable",
          receipt_url: "https://example.com/r",
          receipts: [
            {
              filename: "one.pdf",
              content_type: "application/pdf",
              data: "SECRET_BASE64_1",
              size: 100,
            },
          ],
          receipt: {
            filename: "old.png",
            content_type: "image/png",
            data: "SECRET_BASE64_2",
            size: 200,
          },
        }),
      };

      const result = bulkExpenseEntry(doc);

      expect(result).toEqual({
        _id: "507f1f77bcf86cd799439011",
        updated_at: "2026-12-02T12:00:00.000Z",
        payload: {
          amount: 42.5,
          description: "Airport taxi",
          paid_to: "City Cab",
          date: "2026-12-01",
          category_id: "transport",
          subcategory_id: "taxi",
          payment_method: "Credit Card",
          reference: "TX-123",
          notes: "Reimbursable",
          tags: ["travel"],
          receipt_url: "https://example.com/r",
          receipts: [
            {
              filename: "one.pdf",
              content_type: "application/pdf",
              size: 100,
            },
            {
              filename: "old.png",
              content_type: "image/png",
              size: 200,
            },
          ],
        },
      });
      expect("space_key" in result.payload).toBe(false);
      expect("currency" in result.payload).toBe(false);
      expect(
        result.payload.receipts.every((receipt) => !("data" in receipt)),
      ).toBe(true);
    });

    it("emits an empty receipts array when entry has no attachments", () => {
      const doc: ContentDocument<ExpenseSpaceEntryPayload> = {
        _id: new ObjectId(),
        module_type: "expense_space_entry",
        is_public: false,
        created_at: "2026-12-01T10:00:00.000Z",
        updated_at: "2026-12-01T11:00:00.000Z",
        payload: makeEntryPayload(),
      };

      const result = bulkExpenseEntry(doc);

      expect(result._id).toBe(String(doc._id));
      expect(result.payload.receipts).toEqual([]);
      expect(result.payload.subcategory_id).toBeUndefined();
      expect(result.payload.notes).toBeUndefined();
    });
  });

  describe("aggregateDistinctValues", () => {
    function mockCollection(rows: unknown[]) {
      const toArray = vi.fn().mockResolvedValue(rows);
      const aggregate = vi.fn().mockReturnValue({ toArray });
      return {
        collection: { aggregate } as unknown as Collection<Document>,
        aggregate,
      };
    }

    it("runs match and group stages without unwind by default", async () => {
      const { collection, aggregate } = mockCollection([
        { values: ["Cash", "UPI"] },
      ]);
      const filter = { module_type: "expense_space_entry" };

      const values = await aggregateDistinctValues(
        collection,
        "payload.payment_method",
        filter,
      );

      expect(values).toEqual(["Cash", "UPI"]);
      expect(aggregate).toHaveBeenCalledWith([
        { $match: filter },
        {
          $group: {
            _id: null,
            values: { $addToSet: "$payload.payment_method" },
          },
        },
      ]);
    });

    it("includes unwind stage when unwind option is true", async () => {
      const { collection, aggregate } = mockCollection([
        { values: ["travel", "food"] },
      ]);
      const filter = { module_type: "expense_space_entry" };

      const values = await aggregateDistinctValues(
        collection,
        "payload.tags",
        filter,
        { unwind: true },
      );

      expect(values).toEqual(["travel", "food"]);
      expect(aggregate).toHaveBeenCalledWith([
        { $match: filter },
        { $unwind: "$payload.tags" },
        { $group: { _id: null, values: { $addToSet: "$payload.tags" } } },
      ]);
    });

    it("returns an empty array when aggregation returns no documents", async () => {
      const { collection } = mockCollection([]);

      await expect(
        aggregateDistinctValues(collection, "payload.tags", {}),
      ).resolves.toEqual([]);
    });

    it("returns an empty array when result values is not an array", async () => {
      const { collection } = mockCollection([{ values: null }]);

      await expect(
        aggregateDistinctValues(collection, "payload.tags", {}),
      ).resolves.toEqual([]);
    });
  });

  describe("requireExpenseSpacesAdmin", () => {
    it("returns false without verifying when lifeos_token cookie is absent", async () => {
      vi.mocked(cookies).mockResolvedValue({
        get: vi.fn().mockReturnValue(undefined),
      } as never);

      await expect(requireExpenseSpacesAdmin()).resolves.toBe(false);
      expect(verifyToken).not.toHaveBeenCalled();
    });

    it("returns true when lifeos_token verifies successfully", async () => {
      vi.mocked(cookies).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: "valid-jwt" }),
      } as never);
      vi.mocked(verifyToken).mockResolvedValue({ sub: "admin" } as never);

      await expect(requireExpenseSpacesAdmin()).resolves.toBe(true);
      expect(verifyToken).toHaveBeenCalledWith("valid-jwt");
    });

    it("returns false when lifeos_token fails verification", async () => {
      vi.mocked(cookies).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: "invalid-jwt" }),
      } as never);
      vi.mocked(verifyToken).mockResolvedValue(null);

      await expect(requireExpenseSpacesAdmin()).resolves.toBe(false);
      expect(verifyToken).toHaveBeenCalledWith("invalid-jwt");
    });
  });

  describe("logExpenseSpacesRouteError", () => {
    it("logs error name without leaking the error message", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const err = new TypeError("sensitive db uri details");

      logExpenseSpacesRouteError("/api/expense-spaces", "GET", err);

      expect(errorSpy).toHaveBeenCalledWith(
        "[Expense Spaces] /api/expense-spaces GET failed",
        { error_type: "TypeError" },
      );
      errorSpy.mockRestore();
    });

    it("logs UnknownError for non-Error values", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      logExpenseSpacesRouteError("/api/expense-spaces", "POST", "raw string");

      expect(errorSpy).toHaveBeenCalledWith(
        "[Expense Spaces] /api/expense-spaces POST failed",
        { error_type: "UnknownError" },
      );
      errorSpy.mockRestore();
    });
  });
});
