// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import sharp from "sharp";
import { GET } from "../route";

const { findOne, verifyToken } = vi.hoisted(() => ({
  findOne: vi.fn(),
  verifyToken: vi.fn(),
}));
vi.mock("@/lib/mongodb", () => ({
  getDb: async () => ({ collection: () => ({ findOne }) }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "session" }) }),
}));
vi.mock("@/lib/auth", () => ({ verifyToken }));

const id = "507f1f77bcf86cd799439011";
function request(size: string, etag?: string) {
  return GET(
    new Request(`http://localhost/api/health/${id}/photo?size=${size}`, {
      headers: etag ? { "If-None-Match": etag } : {},
    }),
    { params: Promise.resolve({ id }) },
  );
}

describe("private Health photos", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    verifyToken.mockResolvedValue({ sub: "admin" });
  });

  it("checks authentication before even revalidating cached photos", async () => {
    verifyToken.mockResolvedValue(null);
    expect((await request("avatar", '"cached"')).status).toBe(401);
    expect(findOne).not.toHaveBeenCalled();
  });

  it("keeps originals intact, limits WebP thumbnail sizes and revalidates bytes", async () => {
    const original = await sharp({
      create: { width: 1000, height: 500, channels: 3, background: "#123456" },
    })
      .png()
      .toBuffer();
    findOne.mockResolvedValue({
      payload: {
        profile_pic: {
          data: original.toString("base64"),
          content_type: "image/png",
        },
      },
    });
    const full = await request("original");
    expect(findOne).toHaveBeenCalledWith(
      { _id: new ObjectId(id), module_type: "health_profile" },
      { projection: { "payload.profile_pic": 1 } },
    );
    expect(Buffer.from(await full.arrayBuffer())).toEqual(original);
    for (const [size, width] of [
      ["avatar", 192],
      ["cover", 768],
    ] as const) {
      const response = await request(size);
      expect(response.headers.get("cache-control")).toBe("private, no-cache");
      expect(response.headers.get("content-type")).toBe("image/webp");
      const image = await sharp(
        Buffer.from(await response.arrayBuffer()),
      ).metadata();
      expect(image).toMatchObject({ format: "webp", width, height: width / 2 });
      const etag = response.headers.get("etag")!;
      expect((await request(size, etag)).status).toBe(304);
      expect((await request("original", etag)).status).toBe(200);
    }
  });

  it("rejects unsupported sizes, missing and unsafe images", async () => {
    expect((await request("999999")).status).toBe(400);
    expect(findOne).not.toHaveBeenCalled();
    expect((await request("avatar")).status).toBe(404);
    findOne.mockResolvedValue({
      payload: { profile_pic: { data: "YWJj", content_type: "image/svg+xml" } },
    });
    expect((await request("original")).status).toBe(404);
  });
});
