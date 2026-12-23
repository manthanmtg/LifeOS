// @vitest-environment node
import { expect, it } from "vitest";
import type { Db } from "mongodb";
import { getHandlerIndex } from "../dispatch";
import { getCliAction } from "../catalog";
import { mockDb, MockCollection } from "./mongo-mock";

it("exposes private, versioned calendar CRUD with validated input", async () => {
  const context = {
    db: mockDb({ content: new MockCollection() }) as unknown as Db,
    query: new URLSearchParams(),
    body: null,
  };
  const action = (name: string) => getHandlerIndex().get("calendar:" + name)!;
  const input = {
    title: "Call home",
    date: "2026-12-23",
    end_date: "2026-12-23",
    start: "10:00",
    end: "11:00",
  };
  expect(getCliAction("calendar", "create")?.inputSchema?.required).toEqual([
    "title",
    "date",
    "end_date",
    "start",
    "end",
  ]);
  await expect(
    action("create")({
      ...context,
      body: { input: { ...input, end: "09:00" } },
    }),
  ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
  const created = await action("create")({ ...context, body: { input } });
  expect(created.data).toMatchObject({
    is_public: false,
    payload: input,
  });
  const { id, version } = created.data as { id: string; version: string };
  expect((await action("list")(context)).data).toHaveLength(1);
  expect((await action("get")({ ...context, id })).data).toMatchObject({ id });
  const updated = await action("update")({
    ...context,
    id,
    body: { version, input: { location: "Home" } },
  });
  expect(updated.data).toMatchObject({
    payload: { ...input, location: "Home" },
  });
  await expect(
    action("delete")({ ...context, id, body: { version } }),
  ).rejects.toMatchObject({ failure: { status: 409 } });
  const current = (updated.data as { version: string }).version;
  expect(
    (await action("delete")({ ...context, id, body: { version: current } }))
      .data,
  ).toMatchObject({ deleted: true });
});
