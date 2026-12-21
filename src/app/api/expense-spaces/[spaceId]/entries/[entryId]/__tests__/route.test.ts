/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, PUT } from "../route";
import { getDb } from "@/lib/mongodb";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/auth", () => ({ verifyToken: vi.fn() }));

const spaceId = "507f1f77bcf86cd799439011";
const entryId = "507f1f77bcf86cd799439012";
const params = { params: Promise.resolve({ spaceId, entryId }) };
const spaceKey = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";

const parent = {
  _id: spaceId,
  module_type: "expense_space",
  payload: {
    space_key: spaceKey,
    currency: "INR",
    status: "active",
    categories: [
      {
        id: categoryId,
        name: "Other",
        is_active: true,
        subcategories: [],
      },
    ],
  },
};

const entry = {
  _id: entryId,
  module_type: "expense_space_entry",
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
  payload: {
    space_key: spaceKey,
    currency: "INR",
    amount: 10,
    description: "Old expense",
    paid_to: "Supplier",
    category_id: categoryId,
    date: "2026-08-01",
    tags: [],
  },
};

function admin() {
  vi.mocked(cookies).mockResolvedValue({
    get: vi.fn().mockReturnValue({ value: "token" }),
  } as any);
  vi.mocked(verifyToken).mockResolvedValue({ role: "admin" } as any);
}

function request(method: string, body?: unknown) {
  return new Request(
    `http://localhost/api/expense-spaces/${spaceId}/entries/${entryId}`,
    {
      method,
      headers: { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
}

describe("/api/expense-spaces/[spaceId]/entries/[entryId]", () => {
  let collection: any;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-19T10:00:00.000Z"));
    admin();
    collection = {
      findOne: vi
        .fn()
        .mockResolvedValueOnce(parent)
        .mockResolvedValueOnce(entry),
      updateOne: vi.fn().mockResolvedValue({ matchedCount: 1 }),
      deleteOne: vi.fn().mockResolvedValue({ deletedCount: 1 }),
    };
    vi.mocked(getDb).mockResolvedValue({
      collection: vi.fn().mockReturnValue(collection),
    } as any);
  });

  it("returns 404 when an entry is not owned by the route parent", async () => {
    collection.findOne
      .mockReset()
      .mockResolvedValueOnce(parent)
      .mockResolvedValueOnce(null);

    const response = await PUT(
      request("PUT", {
        amount: 12,
        description: "Updated expense",
        paid_to: "Supplier",
        category_id: categoryId,
        date: "2026-08-01",
      }),
      params,
    );

    expect(response.status).toBe(404);
    expect(collection.findOne).toHaveBeenLastCalledWith({
      _id: expect.any(Object),
      module_type: "expense_space_entry",
      "payload.space_key": spaceKey,
    });
    expect(collection.updateOne).not.toHaveBeenCalled();
  });

  it("preserves immutable space and currency fields during replacement", async () => {
    const response = await PUT(
      request("PUT", {
        amount: 12,
        currency: "USD",
        space_key: "99999999-9999-4999-8999-999999999999",
        description: "Updated expense",
        paid_to: "Supplier",
        category_id: categoryId,
        date: "2026-08-19",
        tags: ["Updated"],
      }),
      params,
    );

    expect(response.status).toBe(200);
    expect(collection.updateOne).toHaveBeenCalledWith(
      {
        _id: expect.any(Object),
        module_type: "expense_space_entry",
        "payload.space_key": spaceKey,
      },
      {
        $set: {
          payload: expect.objectContaining({
            space_key: spaceKey,
            currency: "INR",
            amount: 12,
          }),
          updated_at: "2026-08-19T10:00:00.000Z",
        },
      },
    );
  });

  const bulk_edit = {
    expected_updated_at: entry.updated_at,
    remove_receipts: [],
  };
  const file = {
    filename: "keep.pdf",
    content_type: "application/pdf",
    size: 3,
    data: "YWJj",
  };
  const legacy = { ...file, filename: "legacy.pdf" };

  it("preserves current and legacy receipts when editing other fields", async () => {
    collection.findOne
      .mockReset()
      .mockResolvedValueOnce(parent)
      .mockResolvedValueOnce({
        ...entry,
        payload: { ...entry.payload, receipt: legacy, receipts: [file] },
      });
    const res = await PUT(
      request("PUT", { ...entry.payload, amount: 22, bulk_edit }),
      params,
    );
    expect(res.status).toBe(200);
    expect(collection.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({
        updated_at: entry.updated_at,
        "payload.space_key": spaceKey,
      }),
      expect.objectContaining({
        $set: expect.objectContaining({
          payload: expect.objectContaining({
            amount: 22,
            receipt: legacy,
            receipts: [file],
          }),
        }),
      }),
    );
    expect(await res.text()).not.toContain(file.data);
  });

  it("removes only selected attachments and validates the combined files", async () => {
    const withFiles = {
      ...entry,
      payload: { ...entry.payload, receipt: legacy, receipts: [file] },
    };
    collection.findOne
      .mockReset()
      .mockResolvedValueOnce(parent)
      .mockResolvedValueOnce(withFiles)
      .mockResolvedValueOnce(parent)
      .mockResolvedValueOnce(withFiles);
    const added = { ...file, filename: "added.pdf" };
    const bad = await PUT(
      request("PUT", {
        ...entry.payload,
        bulk_edit,
        receipts: Array(9).fill(added),
      }),
      params,
    );
    expect(bad.status).toBe(400);
    expect(collection.updateOne).not.toHaveBeenCalled();

    const res = await PUT(
      request("PUT", {
        ...entry.payload,
        bulk_edit: { ...bulk_edit, remove_receipts: [1] },
        receipts: [added],
      }),
      params,
    );
    expect(res.status).toBe(200);
    const payload = collection.updateOne.mock.calls[0][1].$set.payload;
    expect(payload.receipts).toEqual([file, added]);
    expect(payload).not.toHaveProperty("receipt");
  });

  it("rejects stale drafts and concurrent writes without overwriting changes", async () => {
    const stale = await PUT(
      request("PUT", {
        ...entry.payload,
        bulk_edit: {
          ...bulk_edit,
          expected_updated_at: "2026-07-01T00:00:00.000Z",
        },
      }),
      params,
    );
    expect(stale.status).toBe(409);
    expect(collection.updateOne).not.toHaveBeenCalled();

    collection.findOne
      .mockResolvedValueOnce(parent)
      .mockResolvedValueOnce(entry);
    collection.updateOne.mockResolvedValueOnce({ matchedCount: 0 });
    const race = await PUT(
      request("PUT", { ...entry.payload, bulk_edit }),
      params,
    );
    expect(race.status).toBe(409);
  });

  it("rejects update and delete while the parent is archived", async () => {
    collection.findOne.mockReset().mockResolvedValue({
      ...parent,
      payload: { ...parent.payload, status: "archived" },
    });

    const updateResponse = await PUT(request("PUT", {}), params);
    expect(updateResponse.status).toBe(409);
    expect(collection.updateOne).not.toHaveBeenCalled();

    const deleteResponse = await DELETE(request("DELETE"), params);
    expect(deleteResponse.status).toBe(409);
    expect(collection.deleteOne).not.toHaveBeenCalled();
  });

  it("deletes only an entry owned by the route parent", async () => {
    const response = await DELETE(request("DELETE"), params);

    expect(response.status).toBe(200);
    expect(collection.deleteOne).toHaveBeenCalledWith({
      _id: expect.any(Object),
      module_type: "expense_space_entry",
      "payload.space_key": spaceKey,
    });
  });
});
