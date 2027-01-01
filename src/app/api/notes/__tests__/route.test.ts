// @vitest-environment node
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { recordMutation } from "@/lib/metrics/server";
import { MockCollection, mockDb } from "@/lib/cli/__tests__/mongo-mock";
import { MAX_FILES_BYTES } from "@/modules/notes/model";
import { createNote, changeNote } from "@/modules/notes/store";
import { GET, POST } from "../route";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/metrics/server", () => ({ recordMutation: vi.fn() }));

let content: MockCollection;
let db: Db;

beforeEach(() => {
  vi.clearAllMocks();
  content = new MockCollection();
  db = mockDb({ content }) as unknown as Db;
  vi.mocked(getDb).mockResolvedValue(db);
});

afterEach(() => {
  vi.useRealTimers();
});

function jsonPost(url: string, body: unknown, headers: HeadersInit = {}) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("GET /api/notes", () => {
  it("lists only active notes sorted by pinned then updated_at descending", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T10:00:00.000Z"));
    const older = await createNote(db, { name: "Older" });

    vi.setSystemTime(new Date("2026-01-01T11:00:00.000Z"));
    const pinned = await createNote(db, { name: "Pinned", pinned: true });

    vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
    const newer = await createNote(db, { name: "Newer" });

    vi.setSystemTime(new Date("2026-01-01T13:00:00.000Z"));
    const trashed = await createNote(db, { name: "Trashed" });
    await changeNote(db, trashed.id, trashed.version, { action: "trash" });

    await content.insertOne({
      module_type: "expense",
      is_public: false,
      created_at: "2026-01-01T14:00:00.000Z",
      updated_at: "2026-01-01T14:00:00.000Z",
      payload: { name: "Not a note", trashed: false },
    });

    const origFind = content.find.bind(content);
    let sortSpec: unknown;
    let projectionSpec: unknown;
    vi.spyOn(
      content as unknown as {
        find: (
          query?: Record<string, unknown>,
          options?: unknown,
        ) => ReturnType<typeof origFind>;
      },
      "find",
    ).mockImplementationOnce((query, options) => {
      projectionSpec = options;
      const cursor = origFind(query);
      const origSort = cursor.sort.bind(cursor);
      cursor.sort = (spec) => {
        sortSpec = spec;
        return origSort(spec);
      };
      return cursor;
    });

    const response = await GET(new Request("http://localhost/api/notes"));
    expect(response.status).toBe(200);
    expect(projectionSpec).toEqual({ projection: { "payload.name": 1 } });
    expect(sortSpec).toEqual({ "payload.pinned": -1, updated_at: -1 });
    const { data } = await response.json();
    expect(data).toHaveLength(3);
    expect(data).toEqual(
      expect.arrayContaining([
        { id: pinned.id, name: "Pinned" },
        { id: newer.id, name: "Newer" },
        { id: older.id, name: "Older" },
      ]),
    );
  });

  it("returns an empty list when no active notes exist", async () => {
    const response = await GET(new Request("http://localhost/api/notes"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: [] });
  });

  it("returns revisions in reverse chronological order", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T10:00:00.000Z"));
    const note = await createNote(db, { name: "Log", body: "v1" });

    const emptyRes = await GET(
      new Request(`http://localhost/api/notes?id=${note.id}`),
    );
    expect(emptyRes.status).toBe(200);
    expect((await emptyRes.json()).data).toEqual([]);

    const stored = content.docs.find((d) => String(d._id) === note.id);
    if (!stored) throw new Error("expected seeded note");
    stored.revisions = [
      {
        date: "2026-01-01T10:00:00.000Z",
        name: "Log",
        body: "v1",
        tags: [],
      },
      {
        date: "2026-01-01T11:00:00.000Z",
        name: "Log",
        body: "v2",
        tags: [],
      },
    ];

    const res = await GET(
      new Request(`http://localhost/api/notes?id=${note.id}`),
    );
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.map((r: { body: string }) => r.body)).toEqual(["v2", "v1"]);
  });

  it("downloads an attachment with safe response headers", async () => {
    const note = await createNote(db, { name: "Docs" });
    const file = new File(["hello note"], "O'Brien report.txt", {
      type: "text/plain",
    });
    const updated = await changeNote(db, note.id, note.version, {
      action: "attach",
      file,
    });
    const fileId = updated.payload.files[0].id;

    const res = await GET(
      new Request(`http://localhost/api/notes?id=${note.id}&file=${fileId}`),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/octet-stream");
    expect(res.headers.get("content-disposition")).toBe(
      "attachment; filename*=UTF-8''O%27Brien%20report.txt",
    );
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.text()).toBe("hello note");
  });

  it("returns 400 for invalid file/note ids and 404 for missing file or note", async () => {
    const note = await createNote(db, { name: "Docs" });
    const missingUuid = crypto.randomUUID();

    expect(
      (
        await GET(
          new Request(`http://localhost/api/notes?id=${note.id}&file=not-uuid`),
        )
      ).status,
    ).toBe(400);

    const missingFileRes = await GET(
      new Request(
        `http://localhost/api/notes?id=${note.id}&file=${missingUuid}`,
      ),
    );
    expect(missingFileRes.status).toBe(404);
    expect((await missingFileRes.json()).error).toBe("File not found.");

    expect(
      (await GET(new Request("http://localhost/api/notes?id=bad-id"))).status,
    ).toBe(400);

    expect(
      (
        await GET(
          new Request("http://localhost/api/notes?id=507f1f77bcf86cd799439011"),
        )
      ).status,
    ).toBe(404);
  });

  it("returns a generic 500 error when database access fails", async () => {
    vi.mocked(getDb).mockRejectedValueOnce(new Error("db offline"));

    const res = await GET(new Request("http://localhost/api/notes"));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      success: false,
      error: "Could not complete the note request.",
    });
  });
});

describe("POST /api/notes", () => {
  it("creates a note with 201 and records analytics", async () => {
    const res = await POST(
      jsonPost("http://localhost/api/notes", {
        name: "Reading list",
        body: "Start here",
        tags: ["books"],
      }),
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.payload).toMatchObject({
      name: "Reading list",
      body: "Start here",
      tags: ["books"],
      pinned: false,
      trashed: false,
    });
    expect(recordMutation).toHaveBeenCalledWith("notes", "create");
  });

  it("rejects invalid JSON with 400 and duplicate names with 409", async () => {
    const badJsonRes = await POST(
      new Request("http://localhost/api/notes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not-json",
      }),
    );
    expect(badJsonRes.status).toBe(400);

    await createNote(db, { name: "Unique Note" });
    vi.spyOn(content, "insertOne").mockRejectedValueOnce(
      Object.assign(new Error("duplicate key"), { code: 11000 }),
    );
    const dupRes = await POST(
      jsonPost("http://localhost/api/notes", { name: "unique note" }),
    );
    expect(dupRes.status).toBe(409);
    expect(recordMutation).not.toHaveBeenCalled();
  });

  it("updates a note with matching If-Match version and rejects stale edits", async () => {
    const note = await createNote(db, { name: "Draft", body: "Initial" });

    const staleRes = await POST(
      jsonPost(
        `http://localhost/api/notes?id=${note.id}`,
        { action: "update", input: { body: "Changed" } },
        { "if-match": "v1_stale" },
      ),
    );
    expect(staleRes.status).toBe(400);

    const wrongVersionRes = await POST(
      jsonPost(
        `http://localhost/api/notes?id=${note.id}`,
        { action: "update", input: { body: "Changed" } },
        { "if-match": `v1-${"0".repeat(32)}` },
      ),
    );
    expect(wrongVersionRes.status).toBe(409);

    const okRes = await POST(
      jsonPost(
        `http://localhost/api/notes?id=${note.id}`,
        { action: "update", input: { body: "Updated" } },
        { "if-match": note.version },
      ),
    );
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).data.payload.body).toBe("Updated");
    expect(recordMutation).toHaveBeenCalledWith("notes", "update");
  });

  it("handles append, trash, and restore actions and records each mutation", async () => {
    const note = await createNote(db, { name: "Journal", body: "Day 1" });

    const appendRes = await POST(
      jsonPost(
        `http://localhost/api/notes?id=${note.id}`,
        { action: "append", input: { text: "Day 2" } },
        { "if-match": note.version },
      ),
    );
    expect(appendRes.status).toBe(200);
    const appended = (await appendRes.json()).data;
    expect(appended.payload.body).toBe("Day 1\n\nDay 2");

    const trashRes = await POST(
      jsonPost(
        `http://localhost/api/notes?id=${note.id}`,
        { action: "trash" },
        { "if-match": appended.version },
      ),
    );
    expect(trashRes.status).toBe(200);
    const trashed = (await trashRes.json()).data;
    expect(trashed.payload.trashed).toBe(true);

    const restoreRes = await POST(
      jsonPost(
        `http://localhost/api/notes?id=${note.id}`,
        { action: "restore" },
        { "if-match": trashed.version },
      ),
    );
    expect(restoreRes.status).toBe(200);
    expect((await restoreRes.json()).data.payload.trashed).toBe(false);

    expect(vi.mocked(recordMutation).mock.calls).toEqual([
      ["notes", "append"],
      ["notes", "trash"],
      ["notes", "restore"],
    ]);
  });

  it("attaches a multipart file and serves the uploaded bytes back", async () => {
    const note = await createNote(db, { name: "Files" });
    const form = new FormData();
    form.set("file", new File(["binary-payload"], "data.bin"));

    const uploadRes = await POST(
      new Request(`http://localhost/api/notes?id=${note.id}`, {
        method: "POST",
        headers: { "if-match": note.version },
        body: form,
      }),
    );
    expect(uploadRes.status).toBe(200);
    const updated = (await uploadRes.json()).data;
    expect(updated.payload.files).toHaveLength(1);
    expect(recordMutation).toHaveBeenCalledWith("notes", "attach");

    const fileId = updated.payload.files[0].id;
    const downloadRes = await GET(
      new Request(`http://localhost/api/notes?id=${note.id}&file=${fileId}`),
    );
    expect(downloadRes.status).toBe(200);
    expect(await downloadRes.text()).toBe("binary-payload");
  });

  it("rejects oversized multipart payloads with 413 and missing files with 400", async () => {
    const note = await createNote(db, { name: "Files" });

    const tooLargeRes = await POST(
      new Request(`http://localhost/api/notes?id=${note.id}`, {
        method: "POST",
        headers: {
          "content-type": "multipart/form-data; boundary=test",
          "content-length": String(MAX_FILES_BYTES + 4097),
          "if-match": note.version,
        },
        body: "--test--",
      }),
    );
    expect(tooLargeRes.status).toBe(413);
    expect((await tooLargeRes.json()).error).toBe(
      "Attachments are limited to 8 MiB per note.",
    );

    const form = new FormData();
    form.set("note", "not-a-file");
    const missingFileRes = await POST(
      new Request(`http://localhost/api/notes?id=${note.id}`, {
        method: "POST",
        headers: { "if-match": note.version },
        body: form,
      }),
    );
    expect(missingFileRes.status).toBe(400);
    expect((await missingFileRes.json()).error).toBe("Choose a file.");
    expect(recordMutation).not.toHaveBeenCalled();
  });
});
