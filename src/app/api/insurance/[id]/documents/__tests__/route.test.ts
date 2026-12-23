// @vitest-environment node
import { it, expect, vi } from "vitest";
import type { Db } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { verifyToken } from "@/lib/auth";
import { createInsuranceAdapter } from "@/lib/cli/adapters/insurance";
import { mockDb } from "@/lib/cli/__tests__/mongo-mock";
import { GET, POST } from "../route";
vi.mock("@/lib/auth", () => ({ verifyToken: vi.fn() }));
vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/metrics/server", () => ({ recordMutation: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "session" }) }),
}));
const base = "http://localhost/api/insurance/policy/documents";
it("rejects access without an admin session before touching storage", async () => {
  vi.mocked(verifyToken).mockResolvedValue(null);
  const args = { params: Promise.resolve({ id: "policy" }) };
  expect((await GET(new Request(base), args)).status).toBe(401);
  expect((await POST(new Request(base, { method: "POST" }), args)).status).toBe(
    401,
  );
  expect(getDb).not.toHaveBeenCalled();
});
it("requires a version, returns only metadata on write and serves private attachments", async () => {
  const db = mockDb({}) as unknown as Db;
  vi.mocked(getDb).mockResolvedValue(db);
  vi.mocked(verifyToken).mockResolvedValue({ sub: "admin" });
  const { data } = await createInsuranceAdapter().create({
    db,
    body: { input: { name: "Family", insurer: "Example", category: "Life" } },
    query: new URLSearchParams(),
  });
  const args = { params: Promise.resolve({ id: data.id }) };
  const upload = (version: string) =>
    POST(
      new Request(base, {
        method: "POST",
        headers: { "If-Match": version },
        body: JSON.stringify({
          action: "upload-document",
          input: {
            filename: "April's receipt.pdf",
            data: "dGVzdA==",
            content_type: "application/pdf",
          },
        }),
      }),
      args,
    );
  expect((await upload("")).status).toBe(400);
  const result = await upload(data.version);
  expect(result.status).toBe(200);
  const json = await result.json();
  expect(JSON.stringify(json)).not.toContain("dGVzdA==");
  expect((await upload(data.version)).status).toBe(409);
  const attachment = await GET(
    new Request(base + "?documentId=" + json.data.payload.documents[0].id),
    args,
  );
  expect(attachment.headers.get("Content-Type")).toBe(
    "application/octet-stream",
  );
  expect(attachment.headers.get("Content-Disposition")).toContain(
    "April%27s%20receipt.pdf",
  );
  expect(attachment.headers.get("Cache-Control")).toBe("private, no-store");
  expect(attachment.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(await attachment.text()).toBe("test");
});
