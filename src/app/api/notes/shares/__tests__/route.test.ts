// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { verifyToken } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { MockCollection, mockDb } from "@/lib/cli/__tests__/mongo-mock";
import { createNote, changeNote } from "@/modules/notes/store";
import { readSharedNote } from "@/modules/notes/sharing";
import { GET, POST, DELETE } from "../route";

vi.mock("@/lib/auth", () => ({ verifyToken: vi.fn() }));
vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));

let db: Db;
let content: MockCollection;
let note: Awaited<ReturnType<typeof createNote>>;
const future = () => new Date(Date.now() + 3600000).toISOString();
beforeEach(async () => {
  vi.stubEnv("JWT_SECRET", "local-test-key");
  content = new MockCollection();
  db = mockDb({
    content,
    system: new MockCollection([
      { _id: "global", moduleRegistry: { notes: { enabled: true } } },
    ]),
  }) as unknown as Db;
  vi.mocked(getDb).mockResolvedValue(db);
  vi.mocked(verifyToken).mockResolvedValue({ sub: "admin" });
  note = await createNote(db, { name: "Trip", body: "Map", tags: ["private"] });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function request(method: string, body?: unknown, version = note.version) {
  return new NextRequest("http://localhost/api/notes/shares?id=" + note.id, {
    method,
    headers: { cookie: "lifeos_token=test", "If-Match": version },
    body: JSON.stringify(body),
  });
}
async function create() {
  const expiresAt = future();
  const response = await POST(request("POST", { expiresAt }));
  expect(response.status).toBe(201);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const { data } = await response.json();
  const token = data.path.split("/").pop();
  expect(data.expiresAt).toBe(expiresAt);
  expect(JSON.stringify(content.docs)).not.toContain(token);
  return { data, token };
}

it("requires a real admin, a current version and a future expiry", async () => {
  for (const expiresAt of [undefined, "bad", "2001-01-01T00:00:00.000Z"]) {
    expect((await POST(request("POST", { expiresAt }))).status).toBe(400);
  }
  expect(
    (await POST(request("POST", { expiresAt: future() }, "old"))).status,
  ).toBe(409);
  vi.mocked(verifyToken).mockResolvedValue({ sub: "guest" });
  for (const handler of [GET, POST, DELETE]) {
    expect((await handler(request("GET"))).status).toBe(401);
  }
});
it("shares only the live title and body until expiration", async () => {
  vi.useFakeTimers();
  const { data, token } = await create();
  expect((await (await GET(request("GET"))).json()).data).toEqual(data);
  expect(await readSharedNote(db, token + "x")).toBeNull();
  const updated = await changeNote(db, note.id, note.version, {
    action: "update",
    input: { body: "Updated" },
  });
  expect(updated.is_public).toBe(false);
  expect(await readSharedNote(db, token)).toEqual({
    name: "Trip",
    body: "Updated",
    expiresAt: data.expiresAt,
  });
  vi.setSystemTime(new Date(data.expiresAt));
  expect(await readSharedNote(db, token)).toBeNull();
});
it("revokes links immediately and never revives them on restore", async () => {
  const { data, token } = await create();
  const revoke = () => DELETE(request("DELETE", { revision: data.revision }));
  expect((await revoke()).status).toBe(200);
  expect(await readSharedNote(db, token)).toBeNull();
  const other = await create();
  expect((await revoke()).status).toBe(409);
  expect(await readSharedNote(db, other.token)).toBeTruthy();
  const trashed = await changeNote(db, note.id, note.version, {
    action: "trash",
  });
  expect(await readSharedNote(db, other.token)).toBeNull();
  await changeNote(db, note.id, trashed.version, { action: "restore" });
  expect(await readSharedNote(db, other.token)).toBeNull();
});

it("blocks disabled modules, stale changes and duplicate creation", async () => {
  const { token } = await create();
  expect((await POST(request("POST", { expiresAt: future() }))).status).toBe(
    409,
  );
  expect(await readSharedNote(db, token)).toBeTruthy();
  await db
    .collection<{ _id: string }>("system")
    .updateOne(
      { _id: "global" },
      { $set: { "moduleRegistry.notes.enabled": false } },
    );
  expect(await readSharedNote(db, token)).toBeNull();
  expect((await POST(request("POST", { expiresAt: future() }))).status).toBe(
    403,
  );
});
