// @vitest-environment node
import { type Db } from "mongodb";
import { describe, it, expect, vi } from "vitest";
import { changeNote } from "@/modules/notes/store";
import { noteKey, references } from "@/modules/notes/model";
import { createNotesAdapter } from "../adapters/notes";
import { getCliAction } from "../catalog";
import { MockCollection, mockDb } from "./mongo-mock";

function setup() {
  const collection = new MockCollection();
  const db = mockDb({ content: collection }) as unknown as Db;
  const ctx = { db, query: new URLSearchParams(), body: null };
  const adapter = createNotesAdapter();
  const create = async (name: string, body = "", tags: string[] = []) =>
    (await adapter.create({ ...ctx, body: { input: { name, body, tags } } }))
      .data;
  return { collection, ctx, adapter, create };
}

describe("Notes", () => {
  it("describes the write contract and protects internal fields", async () => {
    const { adapter, ctx, create } = setup();
    expect(getCliAction("notes", "create")?.inputSchema?.required).toEqual([
      "name",
    ]);
    expect(getCliAction("notes", "append")).toMatchObject({
      requiresId: true,
      requiresVersion: true,
      mode: "write",
      inputSchema: { required: ["text"] },
    });
    for (const invalid of ["   ", "[[nested]]", "a\nb"]) {
      await expect(create(invalid)).rejects.toMatchObject({
        failure: { code: "VALIDATION_FAILED" },
      });
    }
    const note = await create("  Work  ");
    expect(note.is_public).toBe(false);
    expect(note.payload.name).toBe("Work");
    for (const input of [
      {},
      { trashed: true },
      { files: [] },
      { is_public: true },
    ]) {
      await expect(
        adapter.update({
          ...ctx,
          id: note.id,
          body: { input, version: note.version },
        }),
      ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
    }
    await expect(adapter.get({ ...ctx, id: "invalid" })).rejects.toMatchObject({
      failure: { code: "INVALID_INPUT" },
    });
    await expect(
      adapter.get({ ...ctx, id: "0".repeat(24) }),
    ).rejects.toMatchObject({ failure: { code: "RECORD_NOT_FOUND" } });
  });
  it("normalizes unique names, maps duplicate index errors and resolves references", async () => {
    const { collection, create } = setup();
    expect(noteKey(" CAFÉ ")).toBe(noteKey("cafe\u0301"));
    expect(references("see [[Plan]] and [[Road map]] [[Plan]]")).toEqual([
      "Plan",
      "Road map",
    ]);
    const index = vi.spyOn(collection, "createIndex");
    await create("Plan");
    expect(index).toHaveBeenCalledWith(
      { noteKey: 1 },
      { unique: true, partialFilterExpression: { module_type: "note" } },
    );
    vi.spyOn(collection, "insertOne").mockRejectedValueOnce({ code: 11000 });
    await expect(create("PLAN")).rejects.toMatchObject({
      failure: { code: "CONFLICT" },
    });
  });
  it("updates, appends, detects stale versions and atomically records the previous text", async () => {
    const { adapter, ctx, create, collection } = setup();
    const note = await create("Today", "One");
    const { data } = await adapter.update({
      ...ctx,
      id: note.id,
      body: { input: { name: "New", pinned: true }, version: note.version },
    });
    const spy = vi.spyOn(collection, "findOneAndUpdate");
    const args = {
      ...ctx,
      id: note.id,
      body: { input: { text: "Two" }, version: data.version },
    };
    const { data: appended } = await adapter.append(args);
    expect(spy.mock.calls[0][1]).toMatchObject({
      $push: {
        revisions: { $each: [{ name: "New", body: "One" }], $slice: -20 },
      },
    });
    expect(appended.payload.body).toBe("One\n\nTwo");
    expect((await adapter.get({ ...ctx, id: note.id })).data).toEqual(appended);
    await expect(adapter.append(args)).rejects.toMatchObject({
      failure: { code: "CONFLICT" },
    });
    await expect(
      adapter.append({
        ...args,
        body: { input: { text: " " }, version: appended.version },
      }),
    ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
    spy.mockResolvedValueOnce(null);
    await expect(
      adapter.append({
        ...args,
        body: { ...args.body, version: appended.version },
      }),
    ).rejects.toMatchObject({ failure: { code: "CONFLICT" } });
  });
  it("paginates name and body matches and excludes trash until restoration", async () => {
    const { ctx, adapter, create } = setup();
    const note = await create("Trip", "the PLAN", ["work"]);
    await create("Plan A", "", ["work"]);
    await create("Other", "Plan", ["home"]);
    const query = new URLSearchParams("search=plan&tag=WORK&limit=1");
    const first = await adapter.list({ ...ctx, query });
    expect(first.data).toHaveLength(1);
    query.set("cursor", first.nextCursor!);
    const second = await adapter.list({ ...ctx, query });
    expect(second.data[0].id).not.toBe(first.data[0].id);
    expect(second.nextCursor).toBeNull();
    query.set("search", "Trip");
    await expect(adapter.list({ ...ctx, query })).rejects.toMatchObject({
      failure: { code: "INVALID_INPUT" },
    });
    query.delete("cursor");
    const trash = await changeNote(ctx.db, note.id, note.version, {
      action: "trash",
    });
    expect((await adapter.list({ ...ctx, query })).data).toEqual([]);
    await expect(adapter.get({ ...ctx, id: note.id })).rejects.toMatchObject({
      failure: { code: "RECORD_NOT_FOUND" },
    });
    await expect(
      changeNote(ctx.db, note.id, trash.version, {
        action: "append",
        input: { text: "x" },
      }),
    ).rejects.toMatchObject({ failure: { code: "CONFLICT" } });
    await changeNote(ctx.db, note.id, trash.version, { action: "restore" });
    expect((await adapter.list({ ...ctx, query })).data).toHaveLength(1);
  });
  it("limits uploads and keeps file data out of normal reads", async () => {
    const { ctx, create, collection, adapter } = setup();
    const note = await create("Files");
    await expect(
      changeNote(ctx.db, note.id, note.version, {
        action: "attach",
        file: new File([], "empty"),
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });
    const saved = await changeNote(ctx.db, note.id, note.version, {
      action: "attach",
      file: new File(["hello"], "file.txt"),
    });
    expect(saved.payload.files[0]).toMatchObject({ name: "file.txt", size: 5 });
    expect(collection.docs[0].blobs[saved.payload.files[0].id]).toBe(
      "aGVsbG8=",
    );
    expect(
      (await adapter.get({ ...ctx, id: note.id })).data,
    ).not.toHaveProperty("blobs");
    const removed = await changeNote(ctx.db, note.id, saved.version, {
      action: "remove",
      file: saved.payload.files[0].id,
    });
    expect(removed.payload.files).toEqual([]);
  });
});
