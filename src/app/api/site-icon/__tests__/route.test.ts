import { beforeEach, describe, expect, it, vi } from "vitest";

const { findOne } = vi.hoisted(() => ({ findOne: vi.fn() }));
vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(async () => ({ collection: () => ({ findOne }) })),
}));
import { GET } from "../route";

beforeEach(() => findOne.mockReset());

describe("site icon", () => {
  it("serves the decoded image with a safe content type", async () => {
    findOne.mockResolvedValue({ site_icon: "data:image/png;base64,YWJj" });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(await response.text()).toBe("abc");
  });
  it("does not serve unsupported content", async () => {
    findOne.mockResolvedValue({ site_icon: "data:text/html;base64,PGgxPg==" });
    expect((await GET()).status).toBe(404);
  });
});
