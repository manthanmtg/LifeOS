import { siteIconUrl } from "@/lib/site-icon";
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
    const response = await GET(new Request("http://localhost/api/site-icon"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(await response.text()).toBe("abc");
  });
  it("caches only URLs matching the current embedded image", async () => {
    const icon = "data:image/png;base64,YWJj";
    findOne.mockResolvedValue({ site_icon: icon });
    const request = new Request("http://localhost" + siteIconUrl(icon));
    expect((await GET(request)).headers.get("cache-control")).toContain(
      "immutable",
    );
    findOne.mockResolvedValue({ site_icon: "data:image/png;base64,ZA==" });
    expect((await GET(request)).headers.get("cache-control")).toContain(
      "must-revalidate",
    );
  });
  it("does not serve unsupported content", async () => {
    findOne.mockResolvedValue({ site_icon: "data:text/html;base64,PGgxPg==" });
    expect(
      (await GET(new Request("http://localhost/api/site-icon"))).status,
    ).toBe(404);
  });
});
