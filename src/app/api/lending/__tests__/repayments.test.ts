import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { POST } from "../[id]/repayments/route";
import type { LendingLoan } from "@/modules/lending/model";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));

const id = "507f1f77bcf86cd799439011";
const repaymentId = "915bdafe-df0e-47a3-b8b8-07b854c1f24a";
const loan: LendingLoan = {
  borrower_id: "507f1f77bcf86cd799439012",
  borrower_name: "Asha",
  principal: 10000,
  lent_on: "2026-01-05",
  repayments: [],
};

const collection = { findOne: vi.fn(), findOneAndUpdate: vi.fn() };

function record(amount: number, paymentId = repaymentId) {
  return POST(
    new Request("http://localhost/api/lending/" + id + "/repayments", {
      method: "POST",
      body: JSON.stringify({ id: paymentId, amount, paid_on: "2026-02-01" }),
    }),
    { params: Promise.resolve({ id }) },
  );
}

describe("recording a repayment", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getDb).mockResolvedValue({
      collection: () => collection,
    } as unknown as Awaited<ReturnType<typeof getDb>>);
    collection.findOne.mockResolvedValue({
      _id: new ObjectId(id),
      payload: loan,
    });
  });

  it("rejects an overpayment before writing", async () => {
    expect((await record(10001)).status).toBe(400);
    expect(collection.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("returns the saved repayment on retry without adding it again", async () => {
    collection.findOne.mockResolvedValueOnce({
      _id: new ObjectId(id),
      payload: {
        ...loan,
        repayments: [{ id: repaymentId, amount: 10000, paid_on: "2026-02-01" }],
      },
    });
    expect((await record(10000)).status).toBe(200);
    expect(collection.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("rechecks the balance after another request updates the loan", async () => {
    collection.findOneAndUpdate.mockResolvedValueOnce(null);
    collection.findOne.mockResolvedValueOnce({
      _id: new ObjectId(id),
      payload: loan,
    });
    collection.findOne.mockResolvedValueOnce({
      _id: new ObjectId(id),
      payload: {
        ...loan,
        repayments: [
          {
            id: "2aac913e-cf04-4b00-95e3-eb641a592723",
            amount: 8000,
            paid_on: "2026-02-01",
          },
        ],
      },
    });
    expect((await record(3000)).status).toBe(400);
    expect(collection.findOneAndUpdate).toHaveBeenCalledExactlyOnceWith(
      {
        _id: new ObjectId(id),
        module_type: "lending_loan",
        "payload.repayments": [],
      },
      {
        $push: {
          "payload.repayments": {
            id: repaymentId,
            amount: 3000,
            paid_on: "2026-02-01",
          },
        },
        $set: { updated_at: expect.any(String) },
      },
      { returnDocument: "after" },
    );
  });
});
