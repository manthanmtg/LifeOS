import { describe, expect, it, vi } from "vitest";
import { POST } from "../route";
import { getDb } from "@/lib/mongodb";
import { NextRequest } from "next/server";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

describe("POST /api/import", () => {
  it("rejects malformed JSON as an invalid backup without touching the database", async () => {
    const request = new NextRequest("http://localhost/api/import", {
      method: "POST",
      body: "{",
      headers: { "Content-Type": "application/json" },
    });

    const response = await POST(request);

    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: "Invalid backup format",
    });
    expect(response.status).toBe(400);
    expect(getDb).not.toHaveBeenCalled();
  });
});

it("keeps lending records private and remaps borrower references on restore", async () => {
  const borrower = "507f1f77bcf86cd799439011";
  const insertMany = vi.fn();
  vi.mocked(getDb).mockResolvedValue({
    collection: () => ({ deleteMany: vi.fn(), insertMany }),
  } as unknown as Awaited<ReturnType<typeof getDb>>);

  const response = await POST(
    new NextRequest("http://localhost/api/import", {
      method: "POST",
      body: JSON.stringify({
        data: {
          content: [
            { _id: borrower, module_type: "person", payload: { name: "Asha" } },
            {
              module_type: "lending_loan",
              is_public: true,
              payload: {
                borrower_id: borrower,
                borrower_name: "Asha",
                principal: 50000,
                lent_on: "2026-01-05",
                repayments: [],
              },
            },
          ],
        },
      }),
    }),
  );

  expect(response.status).toBe(200);
  const [contact, loan] = insertMany.mock.calls[0][0];
  expect(String(contact._id)).toMatch(/^[a-f\d]{24}$/);
  expect(String(contact._id)).not.toBe(borrower);
  expect(loan.payload.borrower_id).toBe(String(contact._id));
  expect(loan.is_public).toBe(false);
});
