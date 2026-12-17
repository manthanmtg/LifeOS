import { beforeEach, describe, expect, it, vi } from "vitest";

const { getDb, collection, findOne } = vi.hoisted(() => ({
  getDb: vi.fn(),
  collection: vi.fn(),
  findOne: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({ getDb }));

import { getBranding } from "../branding";

describe("getBranding", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getDb.mockResolvedValue({ collection });
    collection.mockReturnValue({ findOne });
  });

  it("queries only the global system document and branding fields", async () => {
    findOne.mockResolvedValue(null);
    await getBranding();
    expect(collection).toHaveBeenCalledWith("system");
    expect(findOne).toHaveBeenCalledWith(
      { _id: "global" },
      {
        projection: {
          site_title: 1,
          site_icon: 1,
          active_theme: 1,
          color_mode: 1,
        },
      },
    );
  });

  it("returns the stored branding", async () => {
    const branding = {
      _id: "global",
      site_title: "Life",
      site_icon: "/icon.png",
      active_theme: "default",
      color_mode: "dark",
    };
    findOne.mockResolvedValue(branding);
    await expect(getBranding()).resolves.toEqual(branding);
  });

  it("returns null when the global document does not exist", async () => {
    findOne.mockResolvedValue(null);
    await expect(getBranding()).resolves.toBeNull();
  });

  it("propagates database connection failures", async () => {
    const error = new Error("connection failed");
    getDb.mockRejectedValue(error);
    await expect(getBranding()).rejects.toBe(error);
    expect(collection).not.toHaveBeenCalled();
  });

  it("propagates query failures", async () => {
    const error = new Error("query failed");
    findOne.mockRejectedValue(error);
    await expect(getBranding()).rejects.toBe(error);
  });
});
