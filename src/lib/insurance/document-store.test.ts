import { describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";

vi.mock("server-only", () => ({}));

import { removePolicyFiles } from "./document-store";

function database() {
  const deleteMany = vi.fn().mockResolvedValue({ deletedCount: 1 });
  const collection = vi.fn().mockReturnValue({ deleteMany });
  return { db: { collection } as unknown as Db, collection, deleteMany };
}

describe("removePolicyFiles", () => {
  it("deletes only file keys from the insurance file collection", async () => {
    const { db, collection, deleteMany } = database();
    await removePolicyFiles(db, {
      documents: [
        { kind: "file", id: "file-1" },
        { kind: "link", id: "link-1" },
        { kind: "file", id: "file-2" },
      ],
    });
    expect(collection).toHaveBeenCalledWith("content");
    expect(deleteMany).toHaveBeenCalledWith({
      module_type: "insurance_file",
      "payload.key": { $in: ["file-1", "file-2"] },
    });
  });

  it.each([
    {},
    { documents: [] },
    { documents: [{ kind: "link", id: "link" }] },
  ])(
    "does not access the database when there are no files: %j",
    async (payload) => {
      const { db, collection } = database();
      await removePolicyFiles(db, payload);
      expect(collection).not.toHaveBeenCalled();
    },
  );

  it("propagates database deletion failures", async () => {
    const { db, deleteMany } = database();
    const failure = new Error("database unavailable");
    deleteMany.mockRejectedValue(failure);
    await expect(
      removePolicyFiles(db, { documents: [{ kind: "file", id: "file-1" }] }),
    ).rejects.toBe(failure);
  });
});
