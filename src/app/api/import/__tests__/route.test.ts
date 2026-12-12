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

it("rejects duplicate schedule and linked entry IDs before deleting any data", async () => {
  vi.mocked(getDb).mockClear();
  const id = "507f1f77bcf86cd799439011";
  const timestamp = "2026-01-01T00:00:00.000Z";
  const response = await POST(
    new NextRequest("http://localhost/api/import", {
      method: "POST",
      body: JSON.stringify({
        data: {
          content: [
            {
              _id: id,
              module_type: "expense_schedule",
              created_at: timestamp,
              updated_at: timestamp,
              payload: {
                description: "Internet",
                amount: 49,
                category: "Utilities",
                billing_cycle: "monthly",
                next_date: "2026-01-31",
                billing_day: 31,
              },
            },
            {
              _id: id.toUpperCase(),
              module_type: "expense",
              payload: { recurring_source_id: id },
            },
          ],
        },
      }),
    }),
  );

  expect(response.status).toBe(400);
  await expect(response.json()).resolves.toMatchObject({
    error: "Backup contains duplicate content IDs.",
  });
  expect(getDb).not.toHaveBeenCalled();
});

it("rejects duplicate Blog slugs before touching the database", async () => {
  vi.mocked(getDb).mockClear();
  const response = await POST(
    new NextRequest("http://localhost/api/import", {
      method: "POST",
      body: JSON.stringify({
        data: {
          system: [{ site_title: "Test" }],
          content: [
            { module_type: "blog_post", payload: { slug: "same" } },
            { module_type: "blog_post", payload: { slug: "same" } },
          ],
        },
      }),
    }),
  );
  expect(response.status).toBe(409);
  expect(getDb).not.toHaveBeenCalled();
});
