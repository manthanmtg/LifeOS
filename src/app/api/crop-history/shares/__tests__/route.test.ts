// @vitest-environment node
import { expect, it, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST, PATCH } from "../route";
import { verifyToken } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
vi.mock("@/lib/auth", () => ({ verifyToken: vi.fn() }));
vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
afterEach(() => vi.unstubAllEnvs());
it("requires admin auth, strict input and no-store on every outcome", async () => {
  vi.stubEnv("CROP_HISTORY_SHARING_ENABLED", "true");
  const url = "http://localhost/api/crop-history/shares?cropId=coffee";
  const headers = { cookie: "lifeos_token=test" };
  const request = (method: string, data: unknown) =>
    new NextRequest(url, { headers, method, body: JSON.stringify(data) });
  async function check(response: Response, status: number) {
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  }
  await check(await GET(new NextRequest(url)), 401);
  vi.mocked(verifyToken).mockResolvedValue(null);
  await check(await GET(new NextRequest(url, { headers })), 401);
  vi.mocked(verifyToken).mockResolvedValue({ sub: "admin" });
  await check(
    await POST(
      request("POST", { cropId: "coffee", includeNotes: false, nonce: "x" }),
    ),
    400,
  );
  await check(
    await PATCH(request("PATCH", { cropId: "coffee", revision: "x" })),
    400,
  );
  const system = { cropHistorySettings: { crops: [{ id: "coffee" }] } };
  vi.mocked(getDb).mockResolvedValue({
    collection: (key: string) => ({
      findOne: async () => (key === "system" ? system : null),
    }),
  } as unknown as Awaited<ReturnType<typeof getDb>>);
  await check(await GET(new NextRequest(url, { headers })), 200);
  await check(
    await POST(request("POST", { cropId: "coffee", includeNotes: false })),
    422,
  );
  vi.stubEnv("CROP_HISTORY_SHARING_ENABLED", "false");
  await check(await GET(new NextRequest(url, { headers })), 503);
});
