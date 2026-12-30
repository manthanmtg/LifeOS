// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/mongodb";
import {
  CropPeriodConflict,
  listLockedCropPeriods,
  setCropPeriodLock,
} from "@/lib/crop-history-locks";
import { GET, PUT } from "../route";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/crop-history-locks", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/crop-history-locks")>();
  return {
    ...actual,
    listLockedCropPeriods: vi.fn(),
    setCropPeriodLock: vi.fn(),
  };
});

const mockDb = { name: "mock-db" } as unknown as Awaited<
  ReturnType<typeof getDb>
>;

function getRequest(query = "") {
  return new Request(`http://localhost/api/crop-history/period-locks${query}`, {
    method: "GET",
  });
}

function putRequest(body: unknown) {
  return new Request("http://localhost/api/crop-history/period-locks", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("GET /api/crop-history/period-locks", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getDb).mockResolvedValue(mockDb);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns locked periods for a trimmed crop_id", async () => {
    vi.mocked(listLockedCropPeriods).mockResolvedValue(["2026-01", "2026-02"]);

    const response = await GET(getRequest("?crop_id=%20coffee%20"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: ["2026-01", "2026-02"],
    });
    expect(listLockedCropPeriods).toHaveBeenCalledExactlyOnceWith(
      mockDb,
      "coffee",
    );
  });

  it("returns an empty array when no periods are locked", async () => {
    vi.mocked(listLockedCropPeriods).mockResolvedValue([]);

    const response = await GET(getRequest("?crop_id=pepper"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: [],
    });
  });

  it("rejects a missing crop_id with 400", async () => {
    const response = await GET(getRequest());

    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.success).toBe(false);
    expect(json.error).toBe("Validation failed");
    expect(listLockedCropPeriods).not.toHaveBeenCalled();
  });

  it("rejects blank or overlong crop_id values with 400", async () => {
    const blank = await GET(getRequest("?crop_id=%20%20"));
    const overlong = await GET(getRequest(`?crop_id=${"a".repeat(101)}`));

    expect(blank.status).toBe(400);
    expect(overlong.status).toBe(400);
    expect(listLockedCropPeriods).not.toHaveBeenCalled();
  });

  it("returns 500 when reading locks fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(listLockedCropPeriods).mockRejectedValue(new Error("db down"));

    const response = await GET(getRequest("?crop_id=coffee"));

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "Failed to read Crop History locks",
    });
    errorSpy.mockRestore();
  });
});

describe("PUT /api/crop-history/period-locks", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getDb).mockResolvedValue(mockDb);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("locks a period with trimmed identifiers", async () => {
    vi.mocked(setCropPeriodLock).mockResolvedValue({
      crop_id: "coffee",
      schedule_period: "2026-01",
      locked: true,
    });

    const response = await PUT(
      putRequest({
        crop_id: " coffee ",
        schedule_period: " 2026-01 ",
        locked: true,
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: {
        crop_id: "coffee",
        schedule_period: "2026-01",
        locked: true,
      },
    });
    expect(setCropPeriodLock).toHaveBeenCalledExactlyOnceWith(
      mockDb,
      { crop_id: "coffee", schedule_period: "2026-01" },
      true,
    );
  });

  it("unlocks a period", async () => {
    vi.mocked(setCropPeriodLock).mockResolvedValue({
      crop_id: "coffee",
      schedule_period: "2026-01",
      locked: false,
    });

    const response = await PUT(
      putRequest({
        crop_id: "coffee",
        schedule_period: "2026-01",
        locked: false,
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: {
        crop_id: "coffee",
        schedule_period: "2026-01",
        locked: false,
      },
    });
    expect(setCropPeriodLock).toHaveBeenCalledExactlyOnceWith(
      mockDb,
      { crop_id: "coffee", schedule_period: "2026-01" },
      false,
    );
  });

  it("rejects malformed JSON with 400", async () => {
    const response = await PUT(putRequest("{not-json"));

    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.success).toBe(false);
    expect(json.error).toBe("Validation failed");
    expect(setCropPeriodLock).not.toHaveBeenCalled();
  });

  it("rejects non-boolean locked values and unknown fields with 400", async () => {
    const badLocked = await PUT(
      putRequest({
        crop_id: "coffee",
        schedule_period: "2026-01",
        locked: "yes",
      }),
    );
    const extraKey = await PUT(
      putRequest({
        crop_id: "coffee",
        schedule_period: "2026-01",
        locked: true,
        extra: "nope",
      }),
    );
    const missingPeriod = await PUT(
      putRequest({ crop_id: "coffee", locked: true }),
    );

    expect(badLocked.status).toBe(400);
    expect(extraKey.status).toBe(400);
    expect(missingPeriod.status).toBe(400);
    expect(setCropPeriodLock).not.toHaveBeenCalled();
  });

  it("returns 409 on CropPeriodConflict", async () => {
    vi.mocked(setCropPeriodLock).mockRejectedValue(
      new CropPeriodConflict("This crop period is being changed. Try again."),
    );

    const response = await PUT(
      putRequest({
        crop_id: "coffee",
        schedule_period: "2026-01",
        locked: true,
      }),
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "This crop period is being changed. Try again.",
    });
  });

  it("returns 500 on unexpected errors", async () => {
    vi.mocked(setCropPeriodLock).mockRejectedValue(new Error("write failed"));

    const response = await PUT(
      putRequest({
        crop_id: "coffee",
        schedule_period: "2026-01",
        locked: true,
      }),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "Failed to change Crop History lock",
    });
  });
});
