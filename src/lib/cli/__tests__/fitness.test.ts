// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Db } from "mongodb";
import scan from "../../../../tests/fixtures/cli-v1/fitness.bca.json";
import { getCliAction, getCliResource } from "../catalog";
import { getHandlerIndex } from "../dispatch";
import { MockCollection, mockDb } from "./mongo-mock";

describe("fitness CLI adapters", () => {
  it("publishes all scan fields and preserves unedited data across versioned updates", async () => {
    const schema = getCliAction("fitness.bca", "create")!.inputSchema!;
    expect(schema.required).toEqual(["date", "weight_kg"]);
    expect(Object.keys(schema.properties as object).sort()).toEqual(
      Object.keys(scan).sort(),
    );
    expect(schema.properties).toMatchObject({
      segments: {
        propertyNames: {
          enum: expect.arrayContaining(Object.keys(scan.segments)),
        },
      },
      impedance: { maxItems: 30, items: { required: ["frequency_khz"] } },
      custom_metrics: { maxItems: 60 },
    });
    const db = mockDb({ content: new MockCollection() }) as unknown as Db;
    const ctx = { db, query: new URLSearchParams() };
    const handlers = getHandlerIndex();
    const create = handlers.get("fitness.bca:create")!;
    const update = handlers.get("fitness.bca:update")!;
    const created = await create({ ...ctx, body: { input: scan } });
    expect(created.data).toMatchObject({ payload: scan, is_public: false });
    const { id, version } = created.data as { id: string; version: string };
    const edited = await update({
      ...ctx,
      id,
      body: { version, input: { fat_control_kg: -3.5 } },
    });
    expect(edited.data).toMatchObject({
      payload: { ...scan, fat_control_kg: -3.5 },
    });
    const clear = (observed: string) =>
      update({
        ...ctx,
        id,
        body: { version: observed, input: { attachment: null } },
      });
    await expect(clear(version)).rejects.toMatchObject({
      failure: { code: "CONFLICT" },
    });
    await expect(
      clear((edited.data as { version: string }).version),
    ).resolves.toMatchObject({
      data: { payload: { ...scan, fat_control_kg: -3.5, attachment: null } },
    });
    for (const invalid of [
      { impedance: [scan.impedance[0], scan.impedance[0]] },
      { segments: { head: { lean_kg: 1 } } },
      { attachment: { ...scan.attachment, data: "invalid!" } },
      { weight_kg: 0 },
    ]) {
      await expect(
        create({ ...ctx, body: { input: { ...scan, ...invalid } } }),
      ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
    }
  });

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

  it("exposes curated tableColumns and filters for all three fitness resources", () => {
    expect(getCliAction("fitness", "list")?.tableColumns).toEqual([
      "id",
      "payload.date",
      "payload.activity",
      "payload.title",
      "payload.duration_minutes",
      "payload.distance_km",
    ]);
    expect(getCliAction("fitness.bca", "list")?.tableColumns).toEqual([
      "id",
      "payload.date",
      "payload.weight_kg",
      "payload.body_fat_percent",
      "payload.skeletal_muscle_mass_kg",
      "payload.device",
    ]);
    expect(getCliAction("fitness.weigh-ins", "list")?.tableColumns).toEqual([
      "id",
      "payload.date",
      "payload.weight_kg",
      "payload.notes",
    ]);
  });

  it("filters workouts by activity, date range, and exercise search and supports partial updates", async () => {
    const content = new MockCollection();
    const db = mockDb({ content }) as unknown as Db;
    const handlers = getHandlerIndex();

    const createWorkout = handlers.get("fitness:create")!;
    const listWorkouts = handlers.get("fitness:list")!;
    const updateWorkout = handlers.get("fitness:update")!;

    const push = await createWorkout({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          date: "2026-12-01",
          activity: "strength",
          title: "Upper Body",
          duration_minutes: 50,
          exercises: [
            { name: "Bench Press", sets: [{ reps: 8, weight_kg: 60 }] },
          ],
        },
      },
    });
    await createWorkout({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          date: "2026-12-10",
          activity: "run",
          title: "Tempo 5K",
          duration_minutes: 25,
          distance_km: 5,
        },
      },
    });

    const byActivity = await listWorkouts({
      db,
      query: new URLSearchParams({ activity: "strength" }),
      body: null,
    });
    expect(byActivity.data).toHaveLength(1);
    expect(
      (byActivity.data as Array<{ payload: { title: string } }>)[0].payload
        .title,
    ).toBe("Upper Body");

    const bySearchAndDate = await listWorkouts({
      db,
      query: new URLSearchParams({
        from: "2026-12-01",
        to: "2026-12-05",
        search: "bench",
      }),
      body: null,
    });
    expect(bySearchAndDate.data).toHaveLength(1);

    const pushRecord = push.data as { id: string; version: string };
    const updated = await updateWorkout({
      db,
      id: pushRecord.id,
      query: new URLSearchParams(),
      body: { version: pushRecord.version, input: { duration_minutes: 55 } },
    });
    expect(
      (updated.data as { payload: { duration_minutes: number } }).payload
        .duration_minutes,
    ).toBe(55);

    await expect(
      listWorkouts({
        db,
        query: new URLSearchParams({ activity: "climbing" }),
        body: null,
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

    await expect(
      listWorkouts({
        db,
        query: new URLSearchParams({ from: "2026-12-10", to: "2026-12-01" }),
        body: null,
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

    await expect(
      listWorkouts({
        db,
        query: new URLSearchParams({ from: "2026-02-30" }),
        body: null,
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });
  });

  it("filters BCA scans by device, date bounds, and custom metrics and weigh-ins by date/notes", async () => {
    const content = new MockCollection();
    const db = mockDb({ content }) as unknown as Db;
    const handlers = getHandlerIndex();

    const createBca = handlers.get("fitness.bca:create")!;
    const listBca = handlers.get("fitness.bca:list")!;
    const createWeighIn = handlers.get("fitness.weigh-ins:create")!;
    const listWeighIns = handlers.get("fitness.weigh-ins:list")!;

    await createBca({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          date: "2026-12-02",
          weight_kg: 76.4,
          device: "InBody 270",
          custom_metrics: [{ label: "Hydration Index", value: 74, unit: "%" }],
        },
      },
    });
    await createBca({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          date: "2026-12-11",
          weight_kg: 75.9,
          device: "Tanita MC-780",
          notes: "Post-run scan",
        },
      },
    });

    const bcaByDevice = await listBca({
      db,
      query: new URLSearchParams({ device: "inbody 270" }),
      body: null,
    });
    expect(bcaByDevice.data).toHaveLength(1);

    const bcaBySearch = await listBca({
      db,
      query: new URLSearchParams({ search: "hydration" }),
      body: null,
    });
    expect(bcaBySearch.data).toHaveLength(1);

    await createWeighIn({
      db,
      query: new URLSearchParams(),
      body: {
        input: { date: "2026-12-03", weight_kg: 76.1, notes: "Morning fasted" },
      },
    });
    await createWeighIn({
      db,
      query: new URLSearchParams(),
      body: {
        input: { date: "2026-12-12", weight_kg: 75.5, notes: "Evening" },
      },
    });

    const weighIns = await listWeighIns({
      db,
      query: new URLSearchParams({
        from: "2026-12-01",
        to: "2026-12-05",
        search: "fasted",
      }),
      body: null,
    });
    expect(weighIns.data).toHaveLength(1);
    expect(
      (weighIns.data as Array<{ payload: { weight_kg: number } }>)[0].payload
        .weight_kg,
    ).toBe(76.1);
  });
});
