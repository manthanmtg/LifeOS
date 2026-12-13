// @vitest-environment node
import { it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import proxy from "@/proxy";
import { themes } from "@/modules/portfolio/engine/registry";
import { initial, readStudio } from "@/modules/portfolio/engine/state";
import { GET, PUT } from "../route";
const db = vi.hoisted(() => ({
  findOne: vi.fn(),
  updateOne: vi.fn(),
  insertOne: vi.fn(),
}));
vi.mock("@/modules/portfolio/engine/store", () => ({
  key: "portfolio-themes",
  collection: async () => db,
}));
beforeEach(() => {
  vi.resetAllMocks();
});
const endpoint = "http://localhost:3091/api/portfolio/themes";
const put = (body: unknown) =>
  PUT(new Request(endpoint, { method: "PUT", body: JSON.stringify(body) }));
it("protects previews and theme state", async () => {
  expect((await proxy(new NextRequest(endpoint))).status).toBe(401);
  expect(
    (
      await proxy(new NextRequest("http://localhost:3091/portfolio-preview"))
    ).headers.get("location"),
  ).toContain("/admin/login");
});
it("discovers all installed manifests without exposing render functions", async () => {
  const data = await (await GET()).json();
  expect(data.themes.map((t: { id: string }) => t.id)).toEqual(
    themes.map((t) => t.id),
  );
  expect(data.themes[0]).not.toHaveProperty("load");
  expect(data.state.published).toEqual(initial());
});
it("rejects untrusted selections and preview data before any database call", async () => {
  for (const selection of [
    { ...initial(), id: "not-installed" },
    { ...initial(), content: { bio: "test" } },
  ]) {
    expect((await put({ action: "save", revision: 0, selection })).status).toBe(
      400,
    );
  }
  expect(db.findOne).not.toHaveBeenCalled();
});
it("creates a draft then conditionally publishes the stored snapshot in one write", async () => {
  const selection = initial(themes[1]);
  const { state } = await (
    await put({ action: "save", revision: 0, selection })
  ).json();
  expect(db.insertOne).toHaveBeenCalledWith({
    _id: "portfolio-themes",
    ...state,
  });
  expect(state.published).toEqual(initial());
  db.findOne.mockResolvedValue(state);
  db.updateOne.mockResolvedValue({ matchedCount: 1 });
  expect((await put({ action: "publish", revision: 0 })).status).toBe(409);
  const result = await (await put({ action: "publish", revision: 1 })).json();
  expect(result.state.published).toEqual(selection);
  expect(db.updateOne).toHaveBeenCalledTimes(1);
  expect(db.updateOne).toHaveBeenCalledWith(
    { _id: "portfolio-themes", revision: 1 },
    {
      $set: {
        revision: 2,
        published: selection,
        history: [{ at: expect.any(String), selection }],
      },
    },
  );
});
it("does not overwrite a concurrent edit", async () => {
  db.findOne.mockResolvedValue(readStudio(null));
  db.updateOne.mockResolvedValue({ matchedCount: 0 });
  expect(
    (await put({ action: "save", selection: initial(), revision: 0 })).status,
  ).toBe(409);
});
