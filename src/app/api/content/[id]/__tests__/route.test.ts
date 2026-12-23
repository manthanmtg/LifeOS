/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, PATCH, PUT } from "../route";
import { getDb } from "@/lib/mongodb";
import { cookies } from "next/headers";
import { recordVersion } from "@/lib/cli/version";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

function createJsonRequest(body: unknown, method: "PATCH" | "PUT" = "PUT") {
  return new Request("http://localhost/api/content/507f1f77bcf86cd799439011", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("/api/content/[id] route", () => {
  let mockFindOne: any;
  let mockUpdateOne: any;
  let mockDeleteOne: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateOne = vi.fn().mockResolvedValue({ modifiedCount: 1 });
    mockDeleteOne = vi.fn().mockResolvedValue({ deletedCount: 1 });
    mockFindOne = vi.fn().mockResolvedValue({
      _id: "507f1f77bcf86cd799439011",
      module_type: "blog_post",
      is_public: false,
      payload: {},
    });
    vi.mocked(getDb).mockResolvedValue({
      collection: vi.fn().mockReturnValue({
        findOne: mockFindOne,
        updateOne: mockUpdateOne,
        deleteOne: mockDeleteOne,
      }),
    } as any);
  });

  it("protects place visits by id and rejects stale writes", async () => {
    const id = "507f1f77bcf86cd799439011";
    const params = Promise.resolve({ id });
    const payload = {
      name: "Garden",
      category: "restaurants",
      visits: [{ date: "2026-12-22", note: "" }],
    };
    mockFindOne.mockResolvedValue({
      _id: id,
      module_type: "place",
      is_public: true,
      payload,
    });
    vi.mocked(cookies).mockResolvedValue({ get: () => undefined } as any);
    expect(
      (await GET(new Request("http://localhost/api/content/" + id), { params }))
        .status,
    ).toBe(401);
    for (const method of [PUT, PATCH, DELETE]) {
      const request = createJsonRequest({ payload });
      request.headers.set("If-Match", "stale");
      expect((await method(request, { params })).status).toBe(409);
    }
    expect(mockUpdateOne).not.toHaveBeenCalled();
    expect(mockDeleteOne).not.toHaveBeenCalled();
  });

  it.each(["reminder", "calendar_event", "place", "journal_entry"])(
    "rejects publishing %s through either update method",
    async (module_type) => {
      const id = "507f1f77bcf86cd799439011";
      mockFindOne.mockResolvedValue({
        _id: id,
        module_type,
        is_public: false,
        payload: {},
      });
      for (const method of [PUT, PATCH]) {
        const response = await method(
          createJsonRequest(
            { is_public: true },
            method === PATCH ? "PATCH" : "PUT",
          ),
          { params: Promise.resolve({ id }) },
        );
        expect(response.status).toBe(400);
      }
      expect(mockUpdateOne).not.toHaveBeenCalled();
    },
  );

  it("protects trip details and rejects stale writes and deletes", async () => {
    const id = "507f1f77bcf86cd799439011";
    const params = Promise.resolve({ id });
    const record = {
      _id: id,
      module_type: "trip",
      is_public: true,
      payload: {},
      updated_at: "2026-12-23",
      created_at: "2026-12-23",
    };
    mockFindOne.mockResolvedValue(record);
    vi.mocked(cookies).mockResolvedValue({ get: () => undefined } as any);
    expect((await GET(createJsonRequest({}), { params })).status).toBe(401);
    expect(
      (await PATCH(createJsonRequest({ is_public: true }, "PATCH"), { params }))
        .status,
    ).toBe(405);
    expect(
      (await PUT(createJsonRequest({ is_public: true }), { params })).status,
    ).toBe(400);
    for (const method of [PUT, DELETE]) {
      const request = createJsonRequest({});
      request.headers.set("If-Match", "stale");
      expect((await method(request, { params })).status).toBe(409);
    }
    expect(mockUpdateOne).not.toHaveBeenCalled();
    expect(mockDeleteOne).not.toHaveBeenCalled();
    const valid = createJsonRequest({ is_public: false });
    valid.headers.set("If-Match", recordVersion(record));
    mockUpdateOne.mockResolvedValue({ matchedCount: 1 });
    const response = await PUT(valid, { params });
    expect(response.status).toBe(200);
    expect((await response.json()).data.version).not.toBe(
      recordVersion(record),
    );
    expect(mockUpdateOne.mock.calls[0][0]).toMatchObject(record);
  });
  it("locks the existing ledger currency and prevents future insurance entries on replacement", async () => {
    const id = "507f1f77bcf86cd799439011";
    const original = {
      name: "Medical",
      category: "Health",
      insurer: "Example",
      currency: "INR",
      payments: [],
      claims: [
        {
          title: "Claim",
          date: "2024-01-02",
          amount: 100,
          status: "Submitted",
        },
      ],
    };
    const record = {
      _id: id,
      module_type: "insurance_policy",
      payload: original,
      is_public: false,
      created_at: "a",
      updated_at: "a",
    };
    mockFindOne.mockResolvedValue(record);
    for (const changes of [
      { currency: "USD", claims: [] },
      { payments: [{ due: "2024-03-01", paid: "2999-03-01", amount: 30 }] },
      { claims: [{ ...original.claims[0], date: "2999-03-01" }] },
    ]) {
      const req = createJsonRequest({ payload: { ...original, ...changes } });
      req.headers.set("if-match", recordVersion(record));
      expect((await PUT(req, { params: Promise.resolve({ id }) })).status).toBe(
        400,
      );
    }
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });

  it("requires the current version for insurance edits and deletes", async () => {
    const id = "507f1f77bcf86cd799439011";
    const params = Promise.resolve({ id });
    const payload = { name: "Plan", insurer: "Provider", category: "Health" };
    const record = {
      _id: id,
      payload,
      module_type: "insurance_policy",
      is_public: false,
      created_at: "a",
      updated_at: "a",
    };
    mockFindOne.mockResolvedValue(record);
    expect(
      (await PATCH(createJsonRequest({ payload }, "PATCH"), { params })).status,
    ).toBe(405);
    expect(
      (await PUT(createJsonRequest({ payload, is_public: true }), { params }))
        .status,
    ).toBe(400);
    for (const method of [PUT, DELETE]) {
      expect(
        (await method(createJsonRequest({ payload }), { params })).status,
      ).toBe(409);
    }
    expect(mockUpdateOne).not.toHaveBeenCalled();
    expect(mockDeleteOne).not.toHaveBeenCalled();
    mockUpdateOne.mockResolvedValue({ matchedCount: 1 });
    const request = createJsonRequest({ payload });
    request.headers.set("if-match", recordVersion(record));
    const res = await PUT(request, { params });
    expect(res.status).toBe(200);
    expect((await res.json()).data.version).not.toBe(recordVersion(record));
  });

  it("protects journal reads even with a public flag and rejects stale changes", async () => {
    const id = "507f1f77bcf86cd799439011";
    const params = Promise.resolve({ id });
    const record = {
      _id: id,
      module_type: "journal_entry",
      is_public: true,
      payload: { date: "2026-12-23", body: "A good day" },
      created_at: "2026-12-23",
      updated_at: "2026-12-23",
    };
    mockFindOne.mockResolvedValue(record);
    vi.mocked(cookies).mockResolvedValue({ get: () => undefined } as any);
    expect(
      (await GET(new Request("http://localhost"), { params })).status,
    ).toBe(401);
    for (const method of [PUT, DELETE]) {
      expect(
        (
          await method(createJsonRequest({ payload: record.payload }), {
            params,
          })
        ).status,
      ).toBe(409);
    }
    expect(mockUpdateOne).not.toHaveBeenCalled();
    expect(mockDeleteOne).not.toHaveBeenCalled();
    const req = createJsonRequest({ payload: record.payload });
    req.headers.set("if-match", recordVersion(record));
    mockUpdateOne.mockResolvedValue({ matchedCount: 1 });
    expect((await PUT(req, { params })).status).toBe(200);
    expect(mockUpdateOne).toHaveBeenCalledWith(
      expect.objectContaining({ payload: record.payload }),
      { $set: expect.objectContaining({ is_public: false }) },
    );
  });

  it("blocks bypassing version history and trash for notes", async () => {
    mockFindOne.mockResolvedValue({
      module_type: "note",
      is_public: false,
      payload: {},
    });
    const params = Promise.resolve({ id: "507f1f77bcf86cd799439011" });
    for (const method of [PUT, PATCH, DELETE]) {
      const response = await method(createJsonRequest({ is_public: true }), {
        params,
      });
      expect(response.status).toBe(400);
    }
    expect(mockDeleteOne).not.toHaveBeenCalled();
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });

  it("removes the completion timestamp on undo without replacing task notes", async () => {
    const id = "507f1f77bcf86cd799439011";
    mockFindOne.mockResolvedValue({
      _id: id,
      module_type: "todo",
      payload: {
        title: "Task",
        notes: "Keep",
        completed: true,
        completed_at: "2026-01-03T00:00:00Z",
      },
    });
    const r = await PATCH(
      createJsonRequest({ payload: { completed: false } }, "PATCH"),
      { params: Promise.resolve({ id }) },
    );
    expect(r.status).toBe(200);
    expect(mockUpdateOne.mock.calls[0][1]).toEqual({
      $set: { "payload.completed": false, updated_at: expect.any(String) },
      $unset: { "payload.completed_at": "" },
    });
  });

  it("rejects stale Blog updates and preserves the first publication date", async () => {
    const record = {
      _id: "507f1f77bcf86cd799439011",
      module_type: "blog_post",
      is_public: true,
      created_at: "2024-07-25T12:00:00.000Z",
      updated_at: "2024-07-25T12:00:00.000Z",
      payload: {
        title: "Example",
        slug: "example",
        content: "text",
        status: "archived",
        tags: [],
        published_at: "2024-07-25T12:00:00.000Z",
      },
    };
    mockFindOne.mockResolvedValue(record);
    const context = { params: Promise.resolve({ id: record._id }) };
    const stale = createJsonRequest({ payload: { status: "draft" } }, "PATCH");
    stale.headers.set("If-Match", "v1-stale");
    expect((await PATCH(stale, context)).status).toBe(409);
    expect(mockUpdateOne).not.toHaveBeenCalled();

    const request = createJsonRequest(
      { payload: { status: "published" } },
      "PATCH",
    );
    request.headers.set("If-Match", recordVersion(record));
    mockUpdateOne.mockResolvedValue({ matchedCount: 1 });
    expect((await PATCH(request, context)).status).toBe(200);
    expect(mockUpdateOne).toHaveBeenCalledWith(
      expect.objectContaining({ payload: record.payload }),
      {
        $set: expect.objectContaining({
          payload: expect.objectContaining({
            status: "published",
            published_at: record.payload.published_at,
          }),
        }),
      },
    );
  });

  it("rejects quick edits based on stale crop history", async () => {
    const id = "507f1f77bcf86cd799439011";
    const record = {
      _id: id,
      module_type: "crop_history",
      is_public: false,
      created_at: "2026-01-01",
      updated_at: "2026-01-02",
      payload: {
        crop_id: "coffee",
        schedule_period: "2026",
        source_data: { area: { kg: 10 } },
      },
    };
    mockFindOne.mockResolvedValue(record);
    const request = createJsonRequest({ payload: record.payload });
    request.headers.set(
      "If-Match",
      recordVersion({ ...record, updated_at: "2026-01-01" }),
    );
    expect(
      (await PUT(request, { params: Promise.resolve({ id }) })).status,
    ).toBe(409);
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });

  it("blocks anonymous reads of legacy public crop records", async () => {
    const id = "507f1f77bcf86cd799439011";
    mockFindOne.mockResolvedValue({
      _id: id,
      module_type: "crop_history",
      is_public: true,
    });
    vi.mocked(cookies).mockResolvedValue({ get: () => undefined } as any);
    expect(
      (await GET(createJsonRequest({}), { params: Promise.resolve({ id }) }))
        .status,
    ).toBe(401);
  });
  it("keeps a historically public Fitness record private and rejects stale writes", async () => {
    const record = {
      _id: "507f1f77bcf86cd799439011",
      module_type: "fitness_bca",
      is_public: true,
      created_at: "2024-07-25T12:00:00Z",
      updated_at: "2024-07-25T12:00:00Z",
      payload: { date: "2024-07-25", weight_kg: 76.2 },
    };
    mockFindOne.mockResolvedValue(record);
    vi.mocked(cookies).mockResolvedValue({ get: () => undefined } as any);
    const context = { params: Promise.resolve({ id: record._id }) };
    const request = createJsonRequest({
      payload: { ...record.payload, weight_kg: 76.6 },
    });
    expect((await GET(request, context)).status).toBe(401);
    expect((await PUT(request.clone(), context)).status).toBe(409);
    expect(mockUpdateOne).not.toHaveBeenCalled();

    request.headers.set("If-Match", recordVersion(record));
    mockUpdateOne.mockResolvedValue({ matchedCount: 1 });
    expect((await PUT(request, context)).status).toBe(200);
    expect(mockUpdateOne).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: record.payload,
        updated_at: record.updated_at,
      }),
      {
        $set: expect.objectContaining({
          is_public: false,
          payload: { ...record.payload, weight_kg: 76.6 },
        }),
      },
    );
  });

  it("rejects non-boolean public visibility before updating content", async () => {
    const response = await PUT(createJsonRequest({ is_public: "true" }), {
      params: Promise.resolve({ id: "507f1f77bcf86cd799439011" }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: "is_public must be a boolean",
    });
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });

  it("keeps, replaces or removes a Health photo when editing compact profiles", async () => {
    const id = "507f1f77bcf86cd799439011";
    const picture = { data: "YWJj", content_type: "image/jpeg" };
    const replacement = { data: "eHl6", content_type: "image/png" };
    mockFindOne.mockResolvedValue({
      _id: id,
      module_type: "health_profile",
      payload: { name: "Milo", profile_pic: picture },
    });
    for (const [keepProfilePhoto, profile_pic, expected] of [
      [true, { content_type: "image/jpeg" }, picture],
      [false, replacement, replacement],
      [false, undefined, undefined],
    ] as const) {
      const response = await PUT(
        createJsonRequest({
          payload: { name: "Max", profile_pic },
          keepProfilePhoto,
        }),
        { params: Promise.resolve({ id }) },
      );
      expect(response.status).toBe(200);
      const { payload } = mockUpdateOne.mock.lastCall[1].$set;
      expect(payload.name).toBe("Max");
      expect(payload.profile_pic).toEqual(expected);
    }
  });
  it("patches only supplied payload fields after validating the merged payload", async () => {
    mockFindOne.mockResolvedValue({
      _id: "507f1f77bcf86cd799439011",
      module_type: "health_profile",
      is_public: false,
      payload: {
        name: "Cookie",
        type: "pet",
        blood_group: "unknown",
        profile_pic: {
          data: "large-base64-profile-picture",
          content_type: "image/jpeg",
        },
      },
    });

    const response = await PATCH(
      createJsonRequest({ payload: { vaccinations: [] } }, "PATCH"),
      { params: Promise.resolve({ id: "507f1f77bcf86cd799439011" }) },
    );

    expect(response.status).toBe(200);
    expect(mockUpdateOne).toHaveBeenCalledOnce();
    const update = mockUpdateOne.mock.calls[0][1];
    expect(update).toEqual({
      $set: {
        "payload.vaccinations": [],
        updated_at: expect.any(String),
      },
    });
    expect(update.$set).not.toHaveProperty("payload");
    expect(update.$set).not.toHaveProperty("payload.profile_pic");
  });

  it("rejects payload field names that could alter MongoDB update paths", async () => {
    mockFindOne.mockResolvedValue({
      _id: "507f1f77bcf86cd799439011",
      module_type: "calculator_profile",
      is_public: false,
      payload: {
        enabledCategories: {},
        enabledCalculators: {},
      },
    });

    const response = await PATCH(
      createJsonRequest(
        { payload: { "enabledCategories.admin": true } },
        "PATCH",
      ),
      { params: Promise.resolve({ id: "507f1f77bcf86cd799439011" }) },
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: "Invalid payload field: enabledCategories.admin",
    });
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });

  it.each([
    ["an array payload", { payload: [] }, "payload must be an object"],
    [
      "an unknown payload key",
      { payload: { unknown: true } },
      "Unknown payload field: unknown",
    ],
    ["an empty patch", {}, "Patch must include is_public or payload"],
    ["an invalid merged payload", { payload: { name: "" } }, undefined],
  ])("rejects %s", async (_label, body, expectedError) => {
    mockFindOne.mockResolvedValue({
      _id: "507f1f77bcf86cd799439011",
      module_type: "health_profile",
      is_public: false,
      payload: {
        name: "Cookie",
        type: "pet",
        blood_group: "unknown",
      },
    });

    const response = await PATCH(createJsonRequest(body, "PATCH"), {
      params: Promise.resolve({ id: "507f1f77bcf86cd799439011" }),
    });

    expect(response.status).toBe(400);
    if (expectedError) {
      await expect(response.json()).resolves.toMatchObject({
        success: false,
        error: expectedError,
      });
    }
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });

  it.each(["expense_space", "expense_space_entry"])(
    "rejects generic updates for domain-managed %s documents",
    async (moduleType) => {
      mockFindOne.mockResolvedValue({ module_type: moduleType });
      const payload =
        moduleType === "expense_space"
          ? {
              space_key: "11111111-1111-4111-8111-111111111111",
              name: "House Renovation",
              currency: "INR",
              number_format: "indian",
              status: "active",
              categories: [
                {
                  id: "22222222-2222-4222-8222-222222222222",
                  name: "Other",
                  is_active: true,
                  subcategories: [],
                },
              ],
            }
          : {
              space_key: "11111111-1111-4111-8111-111111111111",
              amount: 10,
              currency: "INR",
              description: "Valid expense",
              paid_to: "Supplier",
              category_id: "22222222-2222-4222-8222-222222222222",
              date: "2026-08-19",
              tags: [],
            };

      const response = await PUT(createJsonRequest({ payload }), {
        params: Promise.resolve({ id: "507f1f77bcf86cd799439011" }),
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        error: expect.stringMatching(/dedicated expense-spaces API/i),
      });
      expect(mockUpdateOne).not.toHaveBeenCalled();
    },
  );

  it.each(["expense_space", "expense_space_entry"])(
    "rejects generic patches for domain-managed %s documents",
    async (moduleType) => {
      mockFindOne.mockResolvedValue({ module_type: moduleType });

      const response = await PATCH(
        createJsonRequest({ is_public: true }, "PATCH"),
        { params: Promise.resolve({ id: "507f1f77bcf86cd799439011" }) },
      );

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        error: expect.stringMatching(/dedicated expense-spaces API/i),
      });
      expect(mockUpdateOne).not.toHaveBeenCalled();
    },
  );

  it.each(["expense_space", "expense_space_entry"])(
    "rejects generic deletes for domain-managed %s documents",
    async (moduleType) => {
      mockFindOne.mockResolvedValue({ module_type: moduleType });

      const response = await DELETE(
        new Request("http://localhost/api/content/507f1f77bcf86cd799439011", {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: "507f1f77bcf86cd799439011" }) },
      );

      expect(response.status).toBe(400);
      expect(mockDeleteOne).not.toHaveBeenCalled();
    },
  );
});
