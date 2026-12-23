import { describe, expect, it, vi } from "vitest";
import { POST } from "../route";
import { getDb } from "@/lib/mongodb";
import { NextRequest } from "next/server";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

describe("POST /api/import", () => {
  it("rejects corrupt gzip without touching the database", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/import", {
        method: "POST",
        headers: { "content-type": "application/gzip" },
        body: "corrupt",
      }),
    );
    expect(response.status).toBe(400);
    expect(getDb).not.toHaveBeenCalled();
  });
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
    collection: () => ({
      deleteMany: vi.fn(),
      insertMany,
      updateOne: vi.fn(),
      insertOne: vi.fn(),
      deleteOne: vi.fn(),
    }),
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

it("rejects an invalid payload for a registered module type before touching the database", async () => {
  vi.mocked(getDb).mockClear();
  const insertMany = vi.fn();
  vi.mocked(getDb).mockResolvedValue({
    collection: () => ({
      deleteMany: vi.fn(),
      insertMany,
      updateOne: vi.fn(),
      insertOne: vi.fn(),
      deleteOne: vi.fn(),
    }),
  } as unknown as Awaited<ReturnType<typeof getDb>>);

  const response = await POST(
    new NextRequest("http://localhost/api/import", {
      method: "POST",
      body: JSON.stringify({
        data: {
          content: [
            {
              module_type: "expense",
              payload: { description: "Coffee", currency: "USD" },
            },
          ],
        },
      }),
    }),
  );

  expect(response.status).toBe(400);
  await expect(response.json()).resolves.toMatchObject({
    error: "Backup contains an invalid expense payload (document 0).",
  });
  expect(getDb).not.toHaveBeenCalled();
  expect(insertMany).not.toHaveBeenCalled();
});

it("restores valid payloads for registered module types", async () => {
  vi.mocked(getDb).mockClear();
  const insertMany = vi.fn();
  vi.mocked(getDb).mockResolvedValue({
    collection: () => ({
      deleteMany: vi.fn(),
      insertMany,
      updateOne: vi.fn(),
      insertOne: vi.fn(),
      deleteOne: vi.fn(),
    }),
  } as unknown as Awaited<ReturnType<typeof getDb>>);

  const response = await POST(
    new NextRequest("http://localhost/api/import", {
      method: "POST",
      body: JSON.stringify({
        data: {
          content: [
            {
              module_type: "todo",
              payload: {
                title: "Water the plants",
              },
            },
            {
              module_type: "note",
              payload: { name: "Plan" },
              noteShare: { tokenHash: "old" },
            },
          ],
        },
      }),
    }),
  );

  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toMatchObject({
    data: { success: true, restored: { content: 2 } },
  });
  expect(insertMany).toHaveBeenCalledTimes(1);
  expect(insertMany.mock.calls[0][0][1]).not.toHaveProperty("noteShare");
});

it("strips imported links and epochs and leaves metrics-only imports alone", async () => {
  const insertMany = vi.fn(),
    updateOne = vi.fn(),
    insertOne = vi.fn(),
    deleteOne = vi.fn();
  vi.mocked(getDb).mockResolvedValue({
    collection: () => ({
      insertMany,
      updateOne,
      insertOne,
      findOne: vi.fn(),
      deleteOne,
      deleteMany: vi.fn(),
    }),
  } as unknown as Awaited<ReturnType<typeof getDb>>);
  const restore = (data: unknown) =>
    POST(
      new NextRequest("http://localhost/api/import", {
        method: "POST",
        body: JSON.stringify({ data }),
      }),
    );
  expect(
    (
      await restore({
        system: [
          {
            _id: "global",
            cropHistoryShare: { nonce: "private" },
            cropHistoryShares: [{}],
            cropHistoryShareEpoch: "old",
          },
        ],
      })
    ).status,
  ).toBe(200);
  expect(insertMany).toHaveBeenCalledWith([{ _id: "global" }]);
  expect((await restore({ content: [] })).status).toBe(200);
  expect((await restore({ metrics: [] })).status).toBe(200);
  expect(insertOne).toHaveBeenCalledTimes(2);
  expect(deleteOne).toHaveBeenCalledTimes(2);
  expect(updateOne).toHaveBeenCalledTimes(4);
});
