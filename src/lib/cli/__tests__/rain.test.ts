// @vitest-environment node
import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import {
  RainAnalyticsInputSchema,
  RainAreaCreateInputSchema,
  RainAreaUpdateInputSchema,
  RainEntryCreateInputSchema,
  RainEntryUpdateInputSchema,
  RainSettingsInputSchema,
  createRainAdapter,
  createRainEntryAdapter,
} from "../adapters/rain";
import { MockCollection, mockDb } from "./mongo-mock";

function setup(options?: {
  content?: Record<string, unknown>[];
  system?: Record<string, unknown>[];
}) {
  const content = new MockCollection(options?.content ?? []);
  const system = new MockCollection(options?.system ?? []);
  const db = mockDb({ content, system }) as unknown as Db;
  const ctx = { db, query: new URLSearchParams(), body: null };
  const areaAdapter = createRainAdapter();
  const entryAdapter = createRainEntryAdapter();
  return { content, system, db, ctx, areaAdapter, entryAdapter };
}

async function seedArea(
  adapter: ReturnType<typeof createRainAdapter>,
  ctx: { db: Db; query: URLSearchParams; body: null },
  input: {
    name: string;
    location?: string;
    description?: string;
    is_active?: boolean;
  },
) {
  return (await adapter.create({ ...ctx, body: { input } })).data;
}

describe("rain CLI input schemas", () => {
  it("validates area create and update schemas strictly", () => {
    expect(
      RainAreaCreateInputSchema.safeParse({ name: "North Field" }).success,
    ).toBe(true);
    expect(
      RainAreaCreateInputSchema.safeParse({ name: "North", extra: true })
        .success,
    ).toBe(false);
    expect(RainAreaUpdateInputSchema.safeParse({}).success).toBe(false);
    expect(RainAreaUpdateInputSchema.safeParse({ extra: true }).success).toBe(
      false,
    );
    expect(RainAreaUpdateInputSchema.parse({ name: "Renamed" })).toEqual({
      name: "Renamed",
    });
    expect(
      RainAreaUpdateInputSchema.safeParse({ is_active: false }).success,
    ).toBe(true);
  });

  it("accepts real calendar dates and offset ISO timestamps while rejecting invalid dates", () => {
    expect(
      RainEntryCreateInputSchema.safeParse({
        area_id: "area-1",
        rainfall_amount: 12.5,
        rainfall_unit: "mm",
        date: "2026-06-15",
      }).success,
    ).toBe(true);
    expect(
      RainEntryCreateInputSchema.safeParse({
        area_id: "area-1",
        rainfall_amount: 1.2,
        rainfall_unit: "cm",
        date: "2026-06-15T08:30:00+05:30",
      }).success,
    ).toBe(true);
    expect(
      RainEntryCreateInputSchema.safeParse({
        area_id: "area-1",
        rainfall_amount: 5,
        date: "2026-02-30",
      }).success,
    ).toBe(false);
    expect(
      RainEntryCreateInputSchema.safeParse({
        area_id: "area-1",
        rainfall_amount: 5,
        date: "2026-06-15T08:30:00",
      }).success,
    ).toBe(false);
    expect(RainEntryUpdateInputSchema.safeParse({}).success).toBe(false);
    expect(RainEntryUpdateInputSchema.safeParse({ unknown: 1 }).success).toBe(
      false,
    );
    expect(RainEntryUpdateInputSchema.parse({ notes: "Updated" })).toEqual({
      notes: "Updated",
    });
    expect(
      RainEntryUpdateInputSchema.safeParse({ rainfall_amount: 3.5 }).success,
    ).toBe(true);
    expect(RainEntryUpdateInputSchema.parse({ source: "sensor" })).toEqual({
      source: "sensor",
    });
  });

  it("defaults analytics unit to mm and rejects empty settings updates", () => {
    const parsed = RainAnalyticsInputSchema.parse({ area_id: "area-1" });
    expect(parsed.unit).toBe("mm");
    expect(RainSettingsInputSchema.safeParse({}).success).toBe(false);
    expect(
      RainSettingsInputSchema.safeParse({ defaultUnit: "in-cents" }).success,
    ).toBe(true);
  });
});

describe("createRainAdapter", () => {
  it("filters areas by active status and rejects invalid active values", async () => {
    const { areaAdapter, ctx } = setup();
    await seedArea(areaAdapter, ctx, { name: "Active Plot", is_active: true });
    await seedArea(areaAdapter, ctx, {
      name: "Paused Plot",
      is_active: false,
    });

    const active = await areaAdapter.list({
      ...ctx,
      query: new URLSearchParams({ active: "true" }),
    });
    expect(active.data.map((row) => row.payload.name)).toEqual(["Active Plot"]);

    const inactive = await areaAdapter.list({
      ...ctx,
      query: new URLSearchParams({ active: "false" }),
    });
    expect(inactive.data.map((row) => row.payload.name)).toEqual([
      "Paused Plot",
    ]);

    await expect(
      areaAdapter.list({
        ...ctx,
        query: new URLSearchParams({ active: "yes" }),
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });
  });

  it("searches areas across name, location, and description with cursor pagination", async () => {
    const { areaAdapter, ctx } = setup();
    await seedArea(areaAdapter, ctx, {
      name: "Hilltop",
      location: "East Valley",
    });
    await seedArea(areaAdapter, ctx, {
      name: "Orchard",
      description: "east terrace gauge",
    });
    await seedArea(areaAdapter, ctx, {
      name: "Greenhouse",
      location: "North",
    });

    const page1 = await areaAdapter.list({
      ...ctx,
      query: new URLSearchParams({ search: "EAST", limit: "1" }),
    });
    expect(page1.data).toHaveLength(1);
    expect(page1.nextCursor).toBeTruthy();

    const page2 = await areaAdapter.list({
      ...ctx,
      query: new URLSearchParams({
        search: "EAST",
        limit: "1",
        cursor: page1.nextCursor as string,
      }),
    });
    expect(page2.data).toHaveLength(1);
    expect(page2.nextCursor).toBeNull();
    const names = [
      page1.data[0].payload.name,
      page2.data[0].payload.name,
    ].sort();
    expect(names).toEqual(["Hilltop", "Orchard"]);
  });

  it("computes analytics for an area with date bounds and unit conversion", async () => {
    const { areaAdapter, entryAdapter, ctx } = setup();
    const area = await seedArea(areaAdapter, ctx, { name: "Terrace" });

    for (const [date, amount, unit] of [
      ["2026-05-01", 10, "mm"],
      ["2026-05-10", 2, "cm"],
      ["2026-05-20", 1, "in"],
    ] as const) {
      await entryAdapter.create({
        ...ctx,
        body: {
          input: {
            area_id: area.id,
            date,
            rainfall_amount: amount,
            rainfall_unit: unit,
          },
        },
      });
    }

    const result = await areaAdapter.analytics({
      ...ctx,
      body: {
        input: {
          area_id: area.id,
          from: "2026-05-05",
          to: "2026-05-20",
          unit: "mm",
        },
      },
    });
    expect(result.data.area_id).toBe(area.id);
    expect(result.data.unit).toBe("mm");
    expect(result.data.rainyDays).toBe(2);
    expect(result.data.total).toBeCloseTo(45.4, 2);
    expect(result.data.maxSingle).toBeCloseTo(25.4, 2);
    expect(result.data.avgPerEntry).toBeCloseTo(22.7, 2);
  });

  it("validates analytics inputs, date order, and area existence", async () => {
    const { areaAdapter, ctx } = setup();
    await expect(
      areaAdapter.analytics({ ...ctx, body: { input: {} } }),
    ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });

    await expect(
      areaAdapter.analytics({
        ...ctx,
        body: {
          input: {
            area_id: new ObjectId().toHexString(),
            from: "2026-06-10",
            to: "2026-06-01",
          },
        },
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

    await expect(
      areaAdapter.analytics({
        ...ctx,
        body: { input: { area_id: new ObjectId().toHexString() } },
      }),
    ).rejects.toMatchObject({ failure: { code: "RECORD_NOT_FOUND" } });
  });

  it("reads default settings and enforces optimistic concurrency on updates", async () => {
    const { areaAdapter, system, ctx } = setup({
      system: [{ _id: "global" }],
    });

    const initial = await areaAdapter["settings-get"](ctx);
    expect(initial.data.settings).toEqual({
      defaultUnit: "mm",
      chartType: "bar",
    });

    await expect(
      areaAdapter["settings-update"]({
        ...ctx,
        body: { input: { defaultUnit: "cm" } },
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

    await expect(
      areaAdapter["settings-update"]({
        ...ctx,
        body: { version: initial.data.version, input: {} },
      }),
    ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });

    const updated = await areaAdapter["settings-update"]({
      ...ctx,
      body: {
        version: initial.data.version,
        input: { defaultUnit: "cm", chartType: "area" },
      },
    });
    expect(updated.data.settings).toEqual({
      defaultUnit: "cm",
      chartType: "area",
    });
    expect(updated.data.version).not.toBe(initial.data.version);

    // Stale version fails before DB update.
    await expect(
      areaAdapter["settings-update"]({
        ...ctx,
        body: {
          version: initial.data.version,
          input: { defaultUnit: "in" },
        },
      }),
    ).rejects.toMatchObject({ failure: { code: "CONFLICT" } });

    // Concurrent race where findOneAndUpdate returns null maps to CONFLICT.
    vi.spyOn(system, "findOneAndUpdate").mockResolvedValueOnce(null);
    await expect(
      areaAdapter["settings-update"]({
        ...ctx,
        body: {
          version: updated.data.version,
          input: { defaultUnit: "in" },
        },
      }),
    ).rejects.toMatchObject({ failure: { code: "CONFLICT" } });
  });
});

describe("createRainEntryAdapter", () => {
  it("normalizes dates to UTC ISO and converts cm/in amounts to mm on create", async () => {
    const { areaAdapter, entryAdapter, ctx } = setup();
    const area = await seedArea(areaAdapter, ctx, { name: "Backyard" });

    const cmEntry = await entryAdapter.create({
      ...ctx,
      body: {
        input: {
          area_id: area.id,
          rainfall_amount: 2.5,
          rainfall_unit: "cm",
          date: "2026-07-04",
          source: "sensor",
        },
      },
    });
    expect(cmEntry.data.payload.rainfall_amount).toBeCloseTo(25, 4);
    expect(cmEntry.data.payload.rainfall_unit).toBe("mm");
    expect(cmEntry.data.payload.date).toBe("2026-07-04T00:00:00.000Z");

    const inEntry = await entryAdapter.create({
      ...ctx,
      body: {
        input: {
          area_id: area.id,
          rainfall_amount: 1,
          rainfall_unit: "in",
          date: "2026-07-05T12:00:00+02:00",
        },
      },
    });
    expect(inEntry.data.payload.rainfall_amount).toBeCloseTo(25.4, 4);
    expect(inEntry.data.payload.rainfall_unit).toBe("mm");
    expect(inEntry.data.payload.date).toBe("2026-07-05T10:00:00.000Z");
  });

  it("filters entries by area_id, source, inclusive date range, and notes search", async () => {
    const { areaAdapter, entryAdapter, ctx } = setup();
    const areaA = await seedArea(areaAdapter, ctx, { name: "Area A" });
    const areaB = await seedArea(areaAdapter, ctx, { name: "Area B" });

    await entryAdapter.create({
      ...ctx,
      body: {
        input: {
          area_id: areaA.id,
          rainfall_amount: 5,
          date: "2026-08-01",
          source: "sensor",
          notes: "Light morning drizzle",
        },
      },
    });
    await entryAdapter.create({
      ...ctx,
      body: {
        input: {
          area_id: areaA.id,
          rainfall_amount: 20,
          date: "2026-08-02T23:59:59.000Z",
          source: "sensor",
          notes: "Evening drizzle",
        },
      },
    });
    await entryAdapter.create({
      ...ctx,
      body: {
        input: {
          area_id: areaA.id,
          rainfall_amount: 9,
          date: "2026-08-03",
          source: "manual",
          notes: "Manual drizzle",
        },
      },
    });
    await entryAdapter.create({
      ...ctx,
      body: {
        input: {
          area_id: areaB.id,
          rainfall_amount: 12,
          date: "2026-08-02",
          source: "sensor",
          notes: "Other drizzle",
        },
      },
    });

    const filtered = await entryAdapter.list({
      ...ctx,
      query: new URLSearchParams({
        area_id: areaA.id,
        source: "sensor",
        from: "2026-08-01",
        to: "2026-08-02",
        search: "DRIZZLE",
      }),
    });
    expect(filtered.data).toHaveLength(2);
    expect(
      filtered.data.every(
        (item) =>
          item.payload.area_id === areaA.id && item.payload.source === "sensor",
      ),
    ).toBe(true);
  });

  it("rejects invalid source filters, impossible calendar dates, and inverted ranges", async () => {
    const { entryAdapter, ctx } = setup();

    await expect(
      entryAdapter.list({
        ...ctx,
        query: new URLSearchParams({ source: "radar" }),
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

    await expect(
      entryAdapter.list({
        ...ctx,
        query: new URLSearchParams({ from: "2026-02-30" }),
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

    await expect(
      entryAdapter.list({
        ...ctx,
        query: new URLSearchParams({ from: "2026-08-05T10:00:00" }),
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

    await expect(
      entryAdapter.list({
        ...ctx,
        query: new URLSearchParams({ from: "2026-08-10", to: "2026-08-01" }),
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });
  });

  it("requires rainfall_amount when changing unit on update and converts values when provided", async () => {
    const { areaAdapter, entryAdapter, ctx } = setup();
    const area = await seedArea(areaAdapter, ctx, { name: "Plot" });
    const created = (
      await entryAdapter.create({
        ...ctx,
        body: {
          input: {
            area_id: area.id,
            rainfall_amount: 10,
            rainfall_unit: "mm",
            date: "2026-09-01",
          },
        },
      })
    ).data;

    await expect(
      entryAdapter.update({
        ...ctx,
        id: created.id,
        body: {
          version: created.version,
          input: { rainfall_unit: "in" },
        },
      }),
    ).rejects.toMatchObject({ failure: { code: "INVALID_INPUT" } });

    const updated = await entryAdapter.update({
      ...ctx,
      id: created.id,
      body: {
        version: created.version,
        input: { rainfall_amount: 2, rainfall_unit: "in", date: "2026-09-02" },
      },
    });
    expect(updated.data.payload.rainfall_amount).toBeCloseTo(50.8, 4);
    expect(updated.data.payload.rainfall_unit).toBe("mm");
    expect(updated.data.payload.date).toBe("2026-09-02T00:00:00.000Z");
  });

  it("normalizes string hex _id documents returned by search queries", async () => {
    const hexId = new ObjectId().toHexString();
    const { areaAdapter, ctx } = setup({
      content: [
        {
          _id: hexId,
          module_type: "rain_area",
          is_public: false,
          created_at: "2026-09-01T00:00:00.000Z",
          updated_at: "2026-09-01T00:00:00.000Z",
          payload: { name: "String ID Area", is_active: true },
        },
      ],
    });

    const result = await areaAdapter.list({
      ...ctx,
      query: new URLSearchParams({ search: "string id" }),
    });
    expect(result.data).toHaveLength(1);
    expect(result.data[0].id).toBe(hexId);
  });
});
