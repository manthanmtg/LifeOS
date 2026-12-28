import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { hashShareToken } from "../share-token";
import { resolveShare, unavailable } from "../public-share";

const { getDb, findShare, findContent, collection } = vi.hoisted(() => {
  const findShare = vi.fn();
  const findContent = vi.fn();
  const collection = vi.fn((name: string) => ({
    findOne: name === "expense_space_shares" ? findShare : findContent,
  }));
  return { getDb: vi.fn(), findShare, findContent, collection };
});
vi.mock("@/lib/mongodb", () => ({ getDb }));

describe("public expense space shares", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getDb.mockResolvedValue({ collection });
  });

  it("rejects malformed tokens before accessing the database", async () => {
    expect(await resolveShare("invalid token")).toBeNull();
    expect(getDb).not.toHaveBeenCalled();
  });

  it("queries only an active share by its token digest", async () => {
    findShare.mockResolvedValue(null);
    expect(await resolveShare("abc_12")).toBeNull();
    expect(findShare).toHaveBeenCalledWith({
      tokenHash: hashShareToken("abc_12"),
      paused: false,
    });
    expect(findContent).not.toHaveBeenCalled();
  });

  it("returns null when the shared space no longer exists", async () => {
    const id = new ObjectId();
    findShare.mockResolvedValue({ _id: id });
    findContent.mockResolvedValue(null);
    expect(await resolveShare("abc_12")).toBeNull();
    expect(findContent).toHaveBeenCalledWith({
      _id: id,
      module_type: "expense_space",
    });
  });

  it("returns the space payload and database for an active share", async () => {
    const payload = { name: "Trip" };
    findShare.mockResolvedValue({ _id: new ObjectId() });
    findContent.mockResolvedValue({ payload });
    expect(await resolveShare("a".repeat(43))).toEqual({
      db: { collection },
      space: payload,
    });
  });

  it("returns a private, non-indexable unavailable response", async () => {
    const response = unavailable();
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "This share is unavailable",
    });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });
});
