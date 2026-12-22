/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET, PUT } from "../route";

vi.mock("@/lib/metrics-cache", () => ({ getTieredVisits: async () => ({}) }));
vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

import { getDb } from "@/lib/mongodb";

function createRequest(body: unknown) {
  return new Request("http://localhost/api/system", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

describe("PUT /api/system", () => {
  let mockUpdateOne: any;
  let mockCollection: any;
  let mockDb: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateOne = vi.fn().mockResolvedValue({ acknowledged: true });
    mockCollection = vi.fn().mockReturnValue({ updateOne: mockUpdateOne });
    mockDb = { collection: mockCollection };
    vi.mocked(getDb).mockResolvedValue(mockDb as any);
  });

  it("preserves module links and rejects duplicate crop IDs", async () => {
    const crops = [{ id: "a.b" }];
    expect(
      (await PUT(createRequest({ cropHistorySettings: { crops } }))).status,
    ).toBe(200);
    expect(mockUpdateOne).toHaveBeenCalledWith(
      { _id: "global" },
      {
        $set: { cropHistorySettings: { crops } },
      },
    );
    expect(
      (
        await PUT(
          createRequest({
            cropHistorySettings: { crops: [...crops, ...crops] },
          }),
        )
      ).status,
    ).toBe(400);
    expect(mockUpdateOne).toHaveBeenCalledTimes(1);
  });
  it("returns a small versioned URL without losing the stored upload on round trip", async () => {
    const original =
      "data:image/png;base64," + Buffer.alloc(500 * 1024).toString("base64");
    const stored = { site_icon: original };
    mockCollection.mockReturnValue({
      updateOne: mockUpdateOne,
      findOne: async () => stored,
    });
    const write = await PUT(createRequest(stored));
    expect(write.status).toBe(200);
    expect(mockUpdateOne).toHaveBeenCalledWith(
      { _id: "global" },
      { $set: stored },
    );
    const { data } = await (await GET()).json();
    expect(data.site_icon).toMatch(/^\/api\/site-icon\?v=[0-9a-f]{24}$/);
    expect((await write.json()).data.site_icon).toBe(data.site_icon);
    expect(stored.site_icon).toBe(original);
    await PUT(createRequest({ site_icon: data.site_icon, color_mode: "dark" }));
    expect(mockUpdateOne).toHaveBeenLastCalledWith(
      { _id: "global" },
      { $set: { color_mode: "dark" } },
    );
    expect(
      (
        await PUT(
          createRequest({
            site_icon:
              "data:image/png;base64," +
              Buffer.alloc(500 * 1024 + 1).toString("base64"),
          }),
        )
      ).status,
    ).toBe(400);
  });
  it("omits the notification key and keeps routing writes on the validated endpoint", async () => {
    mockCollection.mockReturnValue({
      findOne: async () => ({ notificationEncryptionKey: "private" }),
      updateOne: mockUpdateOne,
    });
    expect((await (await GET()).json()).data).not.toHaveProperty(
      "notificationEncryptionKey",
    );
    expect(
      (await PUT(createRequest({ notificationSettings: { enabled: true } })))
        .status,
    ).toBe(400);
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });
  it("updates allowed fields", async () => {
    const request = createRequest({
      site_title: "New Title",
      color_mode: "dark",
    });

    const response = await PUT(request);

    expect(response.status).toBe(200);
    expect(mockUpdateOne).toHaveBeenCalledWith(
      { _id: "global" },
      { $set: { site_title: "New Title", color_mode: "dark" } },
    );
  });

  it("updates *Settings fields", async () => {
    const request = createRequest({
      expenseSettings: { currency: "EUR" },
    });

    const response = await PUT(request);

    expect(response.status).toBe(200);
    expect(mockUpdateOne).toHaveBeenCalledWith(
      { _id: "global" },
      { $set: { expenseSettings: { currency: "EUR" } } },
    );
  });

  it("ignores unallowed fields", async () => {
    const request = createRequest({
      site_title: "New Title",
      dangerouslyChangeInternalState: true,
    });

    const response = await PUT(request);

    expect(response.status).toBe(200);
    expect(mockUpdateOne).toHaveBeenCalledWith(
      { _id: "global" },
      { $set: { site_title: "New Title" } },
    );
  });

  it("returns 400 if no valid fields are provided", async () => {
    const request = createRequest({
      invalidField: "value",
    });

    const response = await PUT(request);

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("No valid fields to update");
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });

  it("returns 400 if *Settings is not an object", async () => {
    const request = createRequest({
      maliciousSettings: "not-an-object",
    });

    const response = await PUT(request);

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("No valid fields to update");
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });

  it("partially updates and ignores invalid *Settings", async () => {
    const request = createRequest({
      site_title: "New Title",
      maliciousSettings: "not-an-object",
    });

    const response = await PUT(request);

    expect(response.status).toBe(200);
    expect(mockUpdateOne).toHaveBeenCalledWith(
      { _id: "global" },
      { $set: { site_title: "New Title" } },
    );
  });
});
