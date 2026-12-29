/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { GET } from "../route";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/auth", () => ({ verifyToken: vi.fn() }));

const spaceId = "507f1f77bcf86cd799439011";
const spaceKey = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const subcategoryId = "33333333-3333-4333-8333-333333333333";

const baseSpace = {
  _id: new ObjectId(spaceId),
  module_type: "expense_space",
  is_public: false,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-18T00:00:00.000Z",
  payload: {
    space_key: spaceKey,
    name: "House Renovation",
    currency: "INR",
    number_format: "indian",
    budget: 500000,
    status: "active",
    categories: [
      {
        id: categoryId,
        name: "Materials",
        is_active: true,
        subcategories: [
          {
            id: subcategoryId,
            name: "Tiles",
            is_active: true,
          },
        ],
      },
    ],
  },
};

const sampleEntries = [
  {
    _id: new ObjectId("507f1f77bcf86cd799439022"),
    module_type: "expense_space_entry",
    payload: {
      space_key: spaceKey,
      amount: 12500,
      currency: "INR",
      description: "Floor tiles",
      paid_to: "Tile Studio",
      category_id: categoryId,
      subcategory_id: subcategoryId,
      payment_method: "bank_transfer",
      date: "2026-12-20",
    },
  },
  {
    _id: new ObjectId("507f1f77bcf86cd799439021"),
    module_type: "expense_space_entry",
    payload: {
      space_key: spaceKey,
      amount: 4200,
      currency: "INR",
      description: "Adhesive bags",
      paid_to: "Hardware Mart",
      category_id: categoryId,
      payment_method: "upi",
      date: "2026-12-15",
    },
  },
];

function authenticateAdmin() {
  vi.mocked(cookies).mockResolvedValue({
    get: vi.fn().mockReturnValue({ value: "valid-token" }),
  } as any);
  vi.mocked(verifyToken).mockResolvedValue({ sub: "admin" } as any);
}

function makeParams(id = spaceId) {
  return { params: Promise.resolve({ spaceId: id }) };
}

function makeRequest(id = spaceId) {
  return new Request(`http://localhost/api/expense-spaces/${id}/report`);
}

describe("GET /api/expense-spaces/[spaceId]/report", () => {
  let sort: ReturnType<typeof vi.fn>;
  let toArray: ReturnType<typeof vi.fn>;
  let collection: {
    findOne: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-29T12:00:00.000Z"));
    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn().mockReturnValue(undefined),
    } as any);
    vi.mocked(verifyToken).mockResolvedValue(null);

    toArray = vi.fn().mockResolvedValue(sampleEntries);
    sort = vi.fn().mockReturnValue({ toArray });
    collection = {
      findOne: vi.fn().mockResolvedValue(baseSpace),
      find: vi.fn().mockReturnValue({ sort }),
    };
    vi.mocked(getDb).mockResolvedValue({
      collection: vi.fn().mockReturnValue(collection),
    } as any);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("returns 401 without touching the database when the session cookie is missing", async () => {
    const response = await GET(makeRequest(), makeParams());

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "Unauthorized" });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("returns 401 when the session token fails verification", async () => {
    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn().mockReturnValue({ value: "expired-token" }),
    } as any);
    vi.mocked(verifyToken).mockResolvedValue(null);

    const response = await GET(makeRequest(), makeParams());

    expect(response.status).toBe(401);
    expect(verifyToken).toHaveBeenCalledWith("expired-token");
    expect(getDb).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid spaceId without querying MongoDB", async () => {
    authenticateAdmin();

    const response = await GET(
      makeRequest("not-an-id"),
      makeParams("not-an-id"),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "Invalid space ID" });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("returns 404 when the expense space does not exist", async () => {
    authenticateAdmin();
    collection.findOne.mockResolvedValueOnce(null);

    const response = await GET(makeRequest(), makeParams());

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      error: "Expense space not found",
    });
    expect(collection.findOne).toHaveBeenCalledWith({
      _id: new ObjectId(spaceId),
      module_type: "expense_space",
    });
    expect(collection.find).not.toHaveBeenCalled();
  });

  it("returns a downloadable PDF with expected headers and queries entries by space_key", async () => {
    authenticateAdmin();

    const response = await GET(makeRequest(), makeParams());
    const bytes = new Uint8Array(await response.arrayBuffer());
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    const bodyText = new TextDecoder().decode(bytes);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Length")).toBe(
      String(bytes.byteLength),
    );
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="expense-space-house-renovation-2026-12-29.pdf"',
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(header).toBe("%PDF-");
    expect(bodyText).toContain("House Renovation");
    expect(bodyText).toContain("Floor tiles");

    expect(collection.find).toHaveBeenCalledWith({
      module_type: "expense_space_entry",
      "payload.space_key": spaceKey,
    });
    expect(sort).toHaveBeenCalledWith({ "payload.date": -1, _id: -1 });
  });

  it("generates a valid PDF when the expense space has no entries", async () => {
    authenticateAdmin();
    toArray.mockResolvedValueOnce([]);

    const response = await GET(makeRequest(), makeParams());
    const bytes = new Uint8Array(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Length")).toBe(
      String(bytes.byteLength),
    );
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });

  it("sanitizes special characters in the attachment filename", async () => {
    authenticateAdmin();
    collection.findOne.mockResolvedValueOnce({
      ...baseSpace,
      payload: {
        ...baseSpace.payload,
        name: "Q4 / Home & Garden!",
      },
    });

    const response = await GET(makeRequest(), makeParams());

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="expense-space-q4-home-garden-2026-12-29.pdf"',
    );
  });

  it("logs a structured error and returns 500 when the database fails", async () => {
    authenticateAdmin();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    collection.findOne.mockRejectedValueOnce(new Error("connection lost"));

    const response = await GET(makeRequest(), makeParams());

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      error: "Failed to create expense space report",
    });
    expect(errorSpy).toHaveBeenCalledWith(
      "[Expense Spaces] /api/expense-spaces/[spaceId]/report GET failed",
      { error_type: "Error" },
    );
  });
});
