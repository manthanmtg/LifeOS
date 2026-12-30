// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/mongodb";
import {
  createExpenseSchedule,
  deleteExpenseSchedule,
  listExpenseSchedules,
  updateExpenseSchedule,
  type ExpenseScheduleRecord,
} from "@/lib/expenses/schedules";
import { DELETE, GET, POST, PUT } from "../route";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/metrics/server", () => ({
  withModuleAnalytics: (
    _module: string,
    _action: string,
    handler: (...args: unknown[]) => unknown,
  ) => handler,
}));
vi.mock("@/lib/expenses/schedules", () => ({
  listExpenseSchedules: vi.fn(),
  createExpenseSchedule: vi.fn(),
  updateExpenseSchedule: vi.fn(),
  deleteExpenseSchedule: vi.fn(),
}));

const mockDb = { name: "mock-db" } as unknown as Awaited<
  ReturnType<typeof getDb>
>;

const VALID_ID = "507f1f77bcf86cd799439011";
const VALID_VERSION = "2026-12-30T10:00:00.000Z";

const baseInput = {
  description: "Fiber internet",
  amount: 49.99,
  category: "Utilities",
  billing_cycle: "monthly" as const,
  next_date: "2027-01-05",
};

const sampleRecord: ExpenseScheduleRecord = {
  id: VALID_ID,
  version: VALID_VERSION,
  description: "Fiber internet",
  amount: 49.99,
  currency: "USD",
  account: "UPI",
  category: "Utilities",
  billing_cycle: "monthly",
  next_date: "2027-01-05",
  active: true,
  billing_day: 5,
  posting_pending: false,
};

function makeRequest(method: "POST" | "PUT" | "DELETE", body: unknown) {
  return new Request("http://localhost/api/expenses/schedules", {
    method,
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("GET /api/expenses/schedules", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getDb).mockResolvedValue(mockDb);
  });

  it("returns the list of scheduled expenses", async () => {
    vi.mocked(listExpenseSchedules).mockResolvedValue([sampleRecord]);

    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: [sampleRecord],
    });
    expect(listExpenseSchedules).toHaveBeenCalledExactlyOnceWith(mockDb);
  });

  it("returns an empty array when no schedules exist", async () => {
    vi.mocked(listExpenseSchedules).mockResolvedValue([]);

    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: [],
    });
  });

  it("returns 500 when loading schedules fails", async () => {
    vi.mocked(listExpenseSchedules).mockRejectedValue(new Error("db down"));

    const response = await GET();

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "Could not load schedules",
    });
  });
});

describe("POST /api/expenses/schedules", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getDb).mockResolvedValue(mockDb);
  });

  it("creates a schedule with schema defaults applied", async () => {
    vi.mocked(createExpenseSchedule).mockResolvedValue(sampleRecord);

    const response = await POST(makeRequest("POST", baseInput));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: sampleRecord,
    });
    expect(createExpenseSchedule).toHaveBeenCalledExactlyOnceWith(mockDb, {
      ...baseInput,
      currency: "USD",
      account: "UPI",
      active: true,
    });
  });

  it("preserves explicit optional fields when creating a schedule", async () => {
    const explicitInput = {
      ...baseInput,
      currency: "INR",
      merchant: "Acme Fiber",
      account: "Credit Card" as const,
      subcategory: "Internet",
      active: false,
    };
    const created: ExpenseScheduleRecord = {
      ...sampleRecord,
      ...explicitInput,
    };
    vi.mocked(createExpenseSchedule).mockResolvedValue(created);

    const response = await POST(makeRequest("POST", explicitInput));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: created,
    });
    expect(createExpenseSchedule).toHaveBeenCalledExactlyOnceWith(
      mockDb,
      explicitInput,
    );
  });

  it("rejects malformed JSON with 400", async () => {
    const response = await POST(makeRequest("POST", "{broken"));

    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.success).toBe(false);
    expect(json.error).toBe("Validation failed");
    expect(createExpenseSchedule).not.toHaveBeenCalled();
  });

  it("rejects invalid schedule payloads and unknown fields with 400", async () => {
    const badAmount = await POST(
      makeRequest("POST", { ...baseInput, amount: 0 }),
    );
    const badCycle = await POST(
      makeRequest("POST", { ...baseInput, billing_cycle: "hourly" }),
    );
    const badDate = await POST(
      makeRequest("POST", { ...baseInput, next_date: "05-01-2027" }),
    );
    const extraKey = await POST(
      makeRequest("POST", { ...baseInput, unexpected: true }),
    );

    expect(badAmount.status).toBe(400);
    expect(badCycle.status).toBe(400);
    expect(badDate.status).toBe(400);
    expect(extraKey.status).toBe(400);
    expect(createExpenseSchedule).not.toHaveBeenCalled();
  });

  it("returns 500 when creating a schedule fails", async () => {
    vi.mocked(createExpenseSchedule).mockRejectedValue(new Error("insert err"));

    const response = await POST(makeRequest("POST", baseInput));

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "Could not create schedule",
    });
  });
});

describe("PUT /api/expenses/schedules", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getDb).mockResolvedValue(mockDb);
  });

  it("updates a schedule with valid id, version, and input", async () => {
    const updated: ExpenseScheduleRecord = {
      ...sampleRecord,
      amount: 55,
      version: "2026-12-30T10:05:00.000Z",
    };
    vi.mocked(updateExpenseSchedule).mockResolvedValue(updated);

    const response = await PUT(
      makeRequest("PUT", {
        id: VALID_ID,
        version: VALID_VERSION,
        input: { ...baseInput, amount: 55 },
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: updated,
    });
    expect(updateExpenseSchedule).toHaveBeenCalledExactlyOnceWith(
      mockDb,
      VALID_ID,
      VALID_VERSION,
      {
        ...baseInput,
        amount: 55,
        currency: "USD",
        account: "UPI",
        active: true,
      },
    );
  });

  it("rejects malformed JSON, invalid ids, bad versions, and extra keys with 400", async () => {
    const badJson = await PUT(makeRequest("PUT", "not-json"));
    const badId = await PUT(
      makeRequest("PUT", {
        id: "not-an-object-id",
        version: VALID_VERSION,
        input: baseInput,
      }),
    );
    const badVersion = await PUT(
      makeRequest("PUT", {
        id: VALID_ID,
        version: "2026-12-30",
        input: baseInput,
      }),
    );
    const extraKey = await PUT(
      makeRequest("PUT", {
        id: VALID_ID,
        version: VALID_VERSION,
        input: baseInput,
        extra: "nope",
      }),
    );

    expect(badJson.status).toBe(400);
    expect(badId.status).toBe(400);
    expect(badVersion.status).toBe(400);
    expect(extraKey.status).toBe(400);
    expect(updateExpenseSchedule).not.toHaveBeenCalled();
  });

  it("returns 409 when the schedule changed concurrently", async () => {
    vi.mocked(updateExpenseSchedule).mockResolvedValue(null);

    const response = await PUT(
      makeRequest("PUT", {
        id: VALID_ID,
        version: VALID_VERSION,
        input: baseInput,
      }),
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "Schedule changed. Reload it and try again.",
    });
  });

  it("returns 500 when updating a schedule fails", async () => {
    vi.mocked(updateExpenseSchedule).mockRejectedValue(new Error("write err"));

    const response = await PUT(
      makeRequest("PUT", {
        id: VALID_ID,
        version: VALID_VERSION,
        input: baseInput,
      }),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "Could not update schedule",
    });
  });
});

describe("DELETE /api/expenses/schedules", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getDb).mockResolvedValue(mockDb);
  });

  it("deletes a schedule and returns its id", async () => {
    vi.mocked(deleteExpenseSchedule).mockResolvedValue(sampleRecord);

    const response = await DELETE(
      makeRequest("DELETE", { id: VALID_ID, version: VALID_VERSION }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: { id: VALID_ID, deleted: true },
    });
    expect(deleteExpenseSchedule).toHaveBeenCalledExactlyOnceWith(
      mockDb,
      VALID_ID,
      VALID_VERSION,
    );
  });

  it("rejects invalid delete payloads with 400", async () => {
    const badJson = await DELETE(makeRequest("DELETE", "{"));
    const badId = await DELETE(
      makeRequest("DELETE", { id: "123", version: VALID_VERSION }),
    );
    const missingVersion = await DELETE(
      makeRequest("DELETE", { id: VALID_ID }),
    );
    const extraKey = await DELETE(
      makeRequest("DELETE", {
        id: VALID_ID,
        version: VALID_VERSION,
        force: true,
      }),
    );

    expect(badJson.status).toBe(400);
    expect(badId.status).toBe(400);
    expect(missingVersion.status).toBe(400);
    expect(extraKey.status).toBe(400);
    expect(deleteExpenseSchedule).not.toHaveBeenCalled();
  });

  it("returns 409 when the schedule changed before deletion", async () => {
    vi.mocked(deleteExpenseSchedule).mockResolvedValue(null);

    const response = await DELETE(
      makeRequest("DELETE", { id: VALID_ID, version: VALID_VERSION }),
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "Schedule changed. Reload it and try again.",
    });
  });

  it("returns 500 when deleting a schedule fails", async () => {
    vi.mocked(deleteExpenseSchedule).mockRejectedValue(new Error("delete err"));

    const response = await DELETE(
      makeRequest("DELETE", { id: VALID_ID, version: VALID_VERSION }),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "Could not delete schedule",
    });
  });
});
