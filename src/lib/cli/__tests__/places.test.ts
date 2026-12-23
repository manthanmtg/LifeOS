// @vitest-environment node
import { expect, it } from "vitest";
import type { Db } from "mongodb";
import { getHandlerIndex } from "../dispatch";
import { MockCollection, mockDb } from "./mongo-mock";

it("manages private places through versioned catalog actions", async () => {
  const db = mockDb({ content: new MockCollection() }) as unknown as Db;
  const run = (
    action: string,
    id?: string,
    input?: Record<string, unknown>,
    version?: string,
  ) =>
    getHandlerIndex().get("places:" + action)!({
      db,
      id,
      query: new URLSearchParams(),
      body: { input, version },
    });
  const input = { name: "Lotus", category: "restaurants" };
  await expect(
    run("create", undefined, { ...input, favourite: true }),
  ).rejects.toThrow();
  const { data } = await run("create", undefined, input);
  expect(data).toMatchObject({
    is_public: false,
    payload: { ...input, visits: [] },
  });
  const { id, version } = data as { id: string; version: string };
  expect((await run("list")).data).toHaveLength(1);
  expect((await run("get", id)).data).toMatchObject({ version });
  await expect(
    run("update", id, { is_public: true }, version),
  ).rejects.toThrow();
  const edited = await run("update", id, { city: "Pune" }, version);
  expect(edited.data).toMatchObject({ payload: { ...input, city: "Pune" } });
  await expect(run("delete", id, undefined, version)).rejects.toThrow();
  await run(
    "delete",
    id,
    undefined,
    (edited.data as { version: string }).version,
  );
  expect((await run("list")).data).toHaveLength(0);
});
