// @vitest-environment node
import { expect, it } from "vitest";
import type { Db } from "mongodb";
import { getCliResource } from "../catalog";
import { getHandlerIndex } from "../dispatch";
import { MockCollection, mockDb } from "./mongo-mock";

it("lets agents discover and save a private BCA report without touching any weigh-in records", async () => {
  const resource = getCliResource("fitness.bca");
  expect(resource).toMatchObject({
    owner: "fitness",
    contentType: "fitness_bca",
  });
  const content = new MockCollection();
  const db = mockDb({ content }) as unknown as Db;
  const handlers = getHandlerIndex();
  const create = handlers.get("fitness.bca:create")!;
  const report = {
    date: "2024-07-25",
    weight_kg: 76.2,
    ecw_ratio_recheck: 0.381,
    weight_control_kg: -4.5,
    impedance: [{ frequency_khz: 250, right_arm: 299 }],
  };
  const ctx = { db, query: new URLSearchParams(), body: { input: report } };
  const created = await create(ctx);
  expect(created.status).toBe(201);
  expect(created.data).toMatchObject({ is_public: false, payload: report });
  expect(content.docs.map(({ module_type }) => module_type)).toEqual([
    "fitness_bca",
  ]);
  await expect(
    create({
      ...ctx,
      body: { input: { ...report, is_public: true } },
    }),
  ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
  const weighIns = handlers.get("fitness.weigh-ins:list")!;
  await expect(weighIns({ ...ctx, body: null })).resolves.toMatchObject({
    data: [],
    nextCursor: null,
  });
});
