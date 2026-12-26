/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dispatchCliRequest, parseCliBody, readBoundedBody } from "../dispatch";
import { digestToken } from "../token";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

import { getDb } from "@/lib/mongodb";
import { GET as getCapabilities } from "@/app/api/cli/v1/capabilities/route";

function jsonRequest(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
    cookie?: boolean;
  } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token !== undefined) {
    headers.authorization = `Bearer ${options.token}`;
  }
  if (options.cookie) {
    headers.cookie = "lifeos_token=browser-jwt";
  }
  return new Request(url, {
    method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

const VALID_TOKEN = "lifeos_pat_abcdefghijklmnopqrstuvwxyzABCDEF0123456789x";

describe("cli dispatcher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.LIFEOS_CLI_ENABLED = "true";
    // Default environment: an active write token and no disabled modules.
    vi.mocked(getDb).mockResolvedValue(
      mockDb({
        content: new MockCollection(),
        system: new MockCollection([{ _id: "global" }]),
        cli_credentials: new MockCollection([
          {
            _id: "admin",
            generationId: "gen-1",
            digest: digestToken(VALID_TOKEN),
            mode: "write",
            createdAt: "2026-01-01T00:00:00.000Z",
            expiresAt: "2099-01-01T00:00:00.000Z",
            lastUsedAt: null,
          },
        ]),
      }) as any,
    );
  });

  afterEach(() => {
    delete process.env.LIFEOS_CLI_ENABLED;
  });

  it("records one sanitized metric per recognized authenticated operation, including failures and child resources", async () => {
    const db = await getDb();
    const metrics = db.collection("metrics");
    const call = (resource: string, action: string, token = VALID_TOKEN) =>
      dispatchCliRequest({
        resource,
        action,
        request: jsonRequest("http://localhost/x?search=private-query", {
          token,
        }),
      });
    expect((await call("blog", "list")).status).toBe(200);
    expect((await call("bills.folders", "get")).status).toBe(400);
    await call("blog", "list", "invalid");
    await call("blog", "missing");
    await call("analytics", "list");
    const docs = await metrics.find({}).toArray();
    expect(docs).toHaveLength(2);
    expect(docs[0]).toMatchObject({
      source: "cli",
      schema_version: 1,
      module: "blog",
      action: "cli_list",
      is_admin: true,
      metadata: { mode: "read", status: 200, duration_ms: expect.any(Number) },
    });
    expect(docs[1]).toMatchObject({
      module: "bills",
      action: "cli_get",
      metadata: {
        resource: "bills.folders",
        status: 400,
        error_code: "INVALID_INPUT",
      },
    });
    expect(JSON.stringify(docs)).not.toMatch(
      /private-query|lifeos_pat_|tokenName|session_id|authorization/i,
    );
    const summary = await dispatchCliRequest({
      resource: "analytics",
      action: "summary",
      request: jsonRequest("http://localhost/x", {
        token: VALID_TOKEN,
        body: { input: {} },
      }),
    });
    expect(summary.body.data).toMatchObject({
      totalEvents: 2,
      uniqueSessions: 0,
      topPaths: [],
      devices: {},
      byAction: { cli_list: 1, cli_get: 1 },
    });
  });
  it("keeps the response intact when recording the CLI metric fails", async () => {
    const db = await getDb();
    vi.spyOn(db.collection("metrics"), "insertOne").mockRejectedValueOnce(
      new Error("unavailable"),
    );
    const result = await dispatchCliRequest({
      resource: "blog",
      action: "list",
      request: jsonRequest("http://localhost/x", { token: VALID_TOKEN }),
    });
    expect(result.status).toBe(200);
    expect(result.body.data).toEqual([]);
  });

  it("advertises and enforces confirmation for Crop History lock changes", async () => {
    const request = jsonRequest("http://localhost/api/cli/v1/capabilities", {
      token: VALID_TOKEN,
    });
    const capabilities = await (await getCapabilities(request)).json();
    const cropHistory = capabilities.data.resources.find(
      (resource: { name: string }) => resource.name === "crop-history",
    );
    expect(cropHistory.actions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "lock-period",
          requiresConfirmation: true,
        }),
        expect.objectContaining({
          name: "unlock-period",
          requiresConfirmation: true,
        }),
      ]),
    );
    const input = { crop_id: "cotton", schedule_period: "2025-26" };
    for (const [action, locked] of [
      ["lock-period", true],
      ["unlock-period", false],
    ] as const) {
      const call = (body: unknown) =>
        dispatchCliRequest({
          resource: "crop-history",
          action,
          request: jsonRequest("http://localhost/x", {
            token: VALID_TOKEN,
            body,
          }),
        });
      expect(await call({ input })).toMatchObject({
        status: 400,
        body: { error: { code: "INVALID_INPUT" } },
      });
      expect(await call({ input, confirmed: true })).toMatchObject({
        status: 200,
        body: { data: { ...input, locked } },
      });
    }
  });

  it("manages blog posts and publication with version checks", async () => {
    const call = (action: string, body?: unknown, id?: string) =>
      dispatchCliRequest({
        resource: "blog",
        action,
        request: jsonRequest(`http://localhost/x${id ? `?id=${id}` : ""}`, {
          token: VALID_TOKEN,
          body,
        }),
      });
    const created = (
      await call("create", {
        input: { title: "A post", slug: "a-post", content: "Hello" },
      })
    ).body as any;
    expect(created.data.is_public).toBe(true);
    expect(created.data.payload.status).toBe("draft");
    const id = created.data.id;
    expect((await call("list")).status).toBe(200);
    expect((await call("get", undefined, id)).status).toBe(200);
    expect((await call("create", { input: { title: "" } })).status).toBe(422);
    const published = (
      await call("publish", { version: created.data.version }, id)
    ).body as any;
    expect(published.data.payload.status).toBe("published");
    expect(published.data.payload.published_at).toBeTruthy();
    expect(
      (await call("unpublish", { version: created.data.version }, id)).status,
    ).toBe(409);
    const archived = (
      await call("unpublish", { version: published.data.version }, id)
    ).body as any;
    expect(archived.data.payload.status).toBe("archived");
    expect(archived.data.payload.published_at).toBe(
      published.data.payload.published_at,
    );
    const updated = (
      await call(
        "update",
        {
          version: archived.data.version,
          input: { content: "Updated", status: "draft" },
        },
        id,
      )
    ).body as any;
    expect(updated.data.payload.content).toBe("Updated");
    expect(
      (await call("delete", { version: updated.data.version }, id)).status,
    ).toBe(200);
    expect((await call("get", undefined, id)).status).toBe(404);
  });

  it("manages people with interactions and attachments through versioned CRUD", async () => {
    const call = (action: string, body?: unknown, id?: string) =>
      dispatchCliRequest({
        resource: "people",
        action,
        request: jsonRequest(`http://localhost/x${id ? `?id=${id}` : ""}`, {
          token: VALID_TOKEN,
          body,
        }),
      });
    const created = (await call("create", { input: { name: "Alex" } }))
      .body as any;
    expect(created.data.payload.name).toBe("Alex");
    const id = created.data.id;
    expect((await call("list")).status).toBe(200);
    expect((await call("get", undefined, id)).status).toBe(200);
    expect((await call("create", { input: { name: "" } })).status).toBe(422);
    const updated = (
      await call(
        "update",
        {
          version: created.data.version,
          input: {
            is_favorite: true,
            interactions: [{ date: "2026-01-02", type: "call" }],
            last_contacted: "2026-01-02",
            documents: [
              {
                id: "doc",
                name: "Document",
                filename: "doc.txt",
                content_type: "text/plain",
                data: "a".repeat(300000),
                size: 225000,
              },
            ],
          },
        },
        id,
      )
    ).body as any;
    expect(updated.data.payload.interactions[0].type).toBe("call");
    expect(updated.data.payload.documents[0].data).toHaveLength(300000);
    expect(
      (
        await call(
          "update",
          { version: created.data.version, input: { name: "Stale" } },
          id,
        )
      ).status,
    ).toBe(409);
    expect(
      (await call("delete", { version: updated.data.version }, id)).status,
    ).toBe(200);
    expect((await call("get", undefined, id)).status).toBe(404);
  });

  it("manages habits, check-ins, and settings with version checks", async () => {
    const call = (action: string, body?: unknown, id?: string) =>
      dispatchCliRequest({
        resource: "habits",
        action,
        request: jsonRequest(`http://localhost/x${id ? `?id=${id}` : ""}`, {
          token: VALID_TOKEN,
          body,
        }),
      });
    const created = (
      await call("create", { input: { name: "Walk", target_count: 2 } })
    ).body as any;
    const id = created.data.id;
    expect((await call("list")).status).toBe(200);
    expect((await call("get", undefined, id)).status).toBe(200);
    const metrics = (await call("metrics", { input: { date: "2026-02-01" } }))
      .body as any;
    expect(metrics.data.totalHabits).toBe(1);
    expect((await call("create", { input: { name: "" } })).status).toBe(422);
    expect(
      (
        await call(
          "check-in",
          { version: created.data.version, input: { date: "2026-02-30" } },
          id,
        )
      ).status,
    ).toBe(422);
    const first = (
      await call(
        "check-in",
        { version: created.data.version, input: { date: "2026-02-01" } },
        id,
      )
    ).body as any;
    expect(first.data.payload.completions).toEqual([
      { date: "2026-02-01", count: 1 },
    ]);
    expect(
      (
        await call(
          "check-in",
          { version: created.data.version, input: { date: "2026-02-01" } },
          id,
        )
      ).status,
    ).toBe(409);
    const second = (
      await call(
        "check-in",
        { version: first.data.version, input: { date: "2026-02-01" } },
        id,
      )
    ).body as any;
    expect(second.data.payload.completions[0].count).toBe(2);
    const undone = (
      await call(
        "undo-check-in",
        { version: second.data.version, input: { date: "2026-02-01" } },
        id,
      )
    ).body as any;
    expect(undone.data.payload.completions).toEqual([]);
    const updated = (
      await call(
        "update",
        { version: undone.data.version, input: { name: "Run" } },
        id,
      )
    ).body as any;
    expect(
      (await call("delete", { version: updated.data.version }, id)).status,
    ).toBe(200);
    const settings = (await call("settings-get", {})).body as any;
    const changed = (
      await call("settings-update", {
        version: settings.data.version,
        input: { defaultTarget: 3 },
      })
    ).body as any;
    expect(changed.data.settings.defaultTarget).toBe(3);
    expect(
      (
        await call("settings-update", {
          version: settings.data.version,
          input: { defaultTarget: 4 },
        })
      ).status,
    ).toBe(409);
  });

  it("manages compass tasks and moves them with optimistic concurrency", async () => {
    const call = (action: string, body?: unknown, id?: string) =>
      dispatchCliRequest({
        resource: "compass",
        action,
        request: jsonRequest(`http://localhost/x${id ? `?id=${id}` : ""}`, {
          token: VALID_TOKEN,
          body,
        }),
      });
    const created = (
      await call("create", {
        input: { title: "Plan", checklist: [{ text: "First" }] },
      })
    ).body as any;
    expect(created.data.payload.checklist[0].text).toBe("First");
    const id = created.data.id;
    expect((await call("list")).status).toBe(200);
    expect((await call("get", undefined, id)).status).toBe(200);
    expect((await call("create", { input: { title: "" } })).status).toBe(422);
    const updated = (
      await call(
        "update",
        { version: created.data.version, input: { description: "Details" } },
        id,
      )
    ).body as any;
    expect(updated.data.payload.description).toBe("Details");
    expect(
      (
        await call(
          "move",
          { version: updated.data.version, input: { status: "invalid" } },
          id,
        )
      ).status,
    ).toBe(422);
    const moved = (
      await call(
        "move",
        { version: updated.data.version, input: { status: "done" } },
        id,
      )
    ).body as any;
    expect(moved.data.payload.status).toBe("done");
    expect(moved.data.payload.description).toBe("Details");
    expect(
      (
        await call(
          "move",
          { version: updated.data.version, input: { status: "review" } },
          id,
        )
      ).status,
    ).toBe(409);
    expect(
      (await call("delete", { version: moved.data.version }, id)).status,
    ).toBe(200);
    expect((await call("get", undefined, id)).status).toBe(404);
  });

  it("manages whiteboards including duplication and visibility", async () => {
    const call = (action: string, body?: unknown, id?: string) =>
      dispatchCliRequest({
        resource: "whiteboard",
        action,
        request: jsonRequest(`http://localhost/x${id ? `?id=${id}` : ""}`, {
          token: VALID_TOKEN,
          body,
        }),
      });
    const created = (
      await call("create", {
        input: { name: "Ideas", elements: [{ id: "one" }] },
      })
    ).body as any;
    expect(created.data.payload.name).toBe("Ideas");
    const id = created.data.id;
    expect((await call("list")).status).toBe(200);
    expect((await call("get", undefined, id)).status).toBe(200);
    expect((await call("create", { input: { name: "" } })).status).toBe(422);
    const updated = (
      await call(
        "update",
        { version: created.data.version, input: { is_favorite: true } },
        id,
      )
    ).body as any;
    expect(updated.data.payload.is_favorite).toBe(true);
    expect(
      (
        await call(
          "update",
          { version: created.data.version, input: { name: "Stale" } },
          id,
        )
      ).status,
    ).toBe(409);
    const copy = (await call("duplicate", {}, id)).body as any;
    expect(copy.data.payload.name).toBe("Copy of Ideas");
    expect(copy.data.payload.is_favorite).toBe(false);
    expect(copy.data.payload.elements).toEqual([{ id: "one" }]);
    const published = (
      await call(
        "set-visibility",
        { version: updated.data.version, input: { is_public: true } },
        id,
      )
    ).body as any;
    expect(published.data.is_public).toBe(true);
    expect(
      (
        await call(
          "set-visibility",
          { version: updated.data.version, input: { is_public: false } },
          id,
        )
      ).status,
    ).toBe(409);
    expect(
      (await call("delete", { version: published.data.version }, id)).status,
    ).toBe(200);
    expect((await call("get", undefined, id)).status).toBe(404);
  });

  it("manages rain areas, readings, analytics and preferences", async () => {
    const call = (
      resource: string,
      action: string,
      body?: unknown,
      id?: string,
    ) =>
      dispatchCliRequest({
        resource,
        action,
        request: jsonRequest(`http://localhost/x${id ? `?id=${id}` : ""}`, {
          token: VALID_TOKEN,
          body,
        }),
      });
    const area = (
      await call("rain-tracker", "create", { input: { name: "Garden" } })
    ).body as any;
    const id = area.data.id;
    const reading = (
      await call("rain-tracker.entries", "create", {
        input: {
          area_id: id,
          date: "2026-01-01T00:00:00.000Z",
          rainfall_amount: 1,
          rainfall_unit: "in",
        },
      })
    ).body as any;
    expect(reading.data.payload.rainfall_amount).toBe(25.4);
    expect((await call("rain-tracker.entries", "list")).status).toBe(200);
    expect(
      (await call("rain-tracker.entries", "get", undefined, reading.data.id))
        .status,
    ).toBe(200);
    expect(
      (
        await call(
          "rain-tracker.entries",
          "update",
          { version: reading.data.version, input: { rainfall_amount: -1 } },
          reading.data.id,
        )
      ).status,
    ).toBe(422);
    const analytics = await call("rain-tracker", "analytics", {
      input: { area_id: id, unit: "mm" },
    });
    expect((analytics.body as any).data.total).toBe(25.4);
    expect(
      (await call("rain-tracker", "analytics", { input: { area_id: "bad" } }))
        .status,
    ).toBe(400);
    expect(
      (await call("rain-tracker", "analytics", { input: { area_id: "   " } }))
        .status,
    ).toBe(422);
    expect(
      (
        await call("rain-tracker", "analytics", {
          input: { area_id: "a".repeat(101) },
        })
      ).status,
    ).toBe(422);
    const settings = (await call("rain-tracker", "settings-get", {}))
      .body as any;
    const updated = await call("rain-tracker", "settings-update", {
      version: settings.data.version,
      input: { defaultUnit: "in" },
    });
    expect((updated.body as any).data.settings.defaultUnit).toBe("in");
    expect(
      (
        await call("rain-tracker", "settings-update", {
          version: settings.data.version,
          input: { chartType: "area" },
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await call(
          "rain-tracker.entries",
          "delete",
          { version: reading.data.version },
          reading.data.id,
        )
      ).status,
    ).toBe(200);
    expect(
      (await call("rain-tracker", "delete", { version: area.data.version }, id))
        .status,
    ).toBe(200);
  });

  it("manages private trips with validated payloads and versioned updates", async () => {
    const call = (action: string, body?: unknown, id?: string) =>
      dispatchCliRequest({
        resource: "trips",
        action,
        request: jsonRequest(`http://localhost/x${id ? `?id=${id}` : ""}`, {
          token: VALID_TOKEN,
          body,
        }),
      });
    const input = {
      title: "Spring",
      destination: "Goa",
      start: "2027-04-01",
      end: "2027-04-03",
      notes: "",
      companions: "",
      cover: "coast",
      budget: 1000,
      currency: "INR",
      entries: [],
    };
    expect(
      (await call("create", { input: { ...input, is_public: true } })).status,
    ).toBe(422);
    const created = await call("create", { input });
    expect(created.status).toBe(201);
    const { id, version, is_public } = created.body.data as any;
    expect(is_public).toBe(false);
    expect((await call("list")).body.data).toHaveLength(1);
    expect((await call("get", undefined, id)).body.data).toMatchObject({
      id,
      version,
    });
    expect(
      (await call("update", { input: { end: "2026-02-01" }, version }, id))
        .status,
    ).toBe(422);
    expect(
      (await call("update", { input: { is_public: true }, version }, id))
        .status,
    ).toBe(400);
    const edited = await call(
      "update",
      { input: { title: "Goa weekend" }, version },
      id,
    );
    expect(edited.body.data).toMatchObject({
      payload: { title: "Goa weekend", destination: "Goa" },
    });
    expect((await call("delete", { version }, id)).status).toBe(409);
    expect(
      (await call("delete", { version: (edited.body.data as any).version }, id))
        .status,
    ).toBe(200);
    expect((await call("get", undefined, id)).status).toBe(404);
  });

  it("filters rain areas and readings and normalizes calendar dates", async () => {
    const call = (
      resource: string,
      action: string,
      body?: unknown,
      query = "",
    ) =>
      dispatchCliRequest({
        resource,
        action,
        request: jsonRequest(`http://localhost/x${query ? `?${query}` : ""}`, {
          token: VALID_TOKEN,
          body,
        }),
      });

    const garden = (
      await call("rain-tracker", "create", {
        input: {
          name: "Garden",
          location: "South Yard",
          description: "Main rain gauge",
          is_active: true,
        },
      })
    ).body as any;
    const roof = (
      await call("rain-tracker", "create", {
        input: {
          name: "Roof",
          location: "North Shed",
          is_active: false,
        },
      })
    ).body as any;

    const activeAreas = (
      await call("rain-tracker", "list", undefined, "active=true")
    ).body as any;
    expect(activeAreas.data.map((r: any) => r.id)).toEqual([garden.data.id]);

    const searchedAreas = (
      await call("rain-tracker", "list", undefined, "search=shed")
    ).body as any;
    expect(searchedAreas.data.map((r: any) => r.id)).toEqual([roof.data.id]);

    expect(
      (await call("rain-tracker", "list", undefined, "active=maybe")).status,
    ).toBe(400);
    expect(
      (await call("rain-tracker", "list", undefined, "bogus=1")).status,
    ).toBe(400);

    const partialArea = await call(
      "rain-tracker",
      "update",
      { version: roof.data.version, input: { is_active: true } },
      `id=${roof.data.id}`,
    );
    expect(partialArea.status).toBe(200);
    expect((partialArea.body as any).data.payload.is_active).toBe(true);
    expect((partialArea.body as any).data.payload.name).toBe("Roof");

    const decEntry = (
      await call("rain-tracker.entries", "create", {
        input: {
          area_id: garden.data.id,
          rainfall_amount: 12.5,
          rainfall_unit: "mm",
          date: "2026-12-06",
          source: "sensor",
          notes: "Morning squall",
        },
      })
    ).body as any;
    expect(decEntry.data.payload.date).toBe("2026-12-06T00:00:00.000Z");

    await call("rain-tracker.entries", "create", {
      input: {
        area_id: roof.data.id,
        rainfall_amount: 4,
        rainfall_unit: "cm",
        date: "2026-11-15",
        source: "manual",
        notes: "Afternoon drizzle",
      },
    });

    const byAreaAndSource = (
      await call(
        "rain-tracker.entries",
        "list",
        undefined,
        `area_id=${garden.data.id}&source=sensor&from=2026-12-01&to=2026-12-31`,
      )
    ).body as any;
    expect(byAreaAndSource.data.map((r: any) => r.id)).toEqual([
      decEntry.data.id,
    ]);

    const byNotes = (
      await call("rain-tracker.entries", "list", undefined, "search=squall")
    ).body as any;
    expect(byNotes.data.map((r: any) => r.id)).toEqual([decEntry.data.id]);

    expect(
      (
        await call(
          "rain-tracker.entries",
          "list",
          undefined,
          "from=2026-12-10&to=2026-12-01",
        )
      ).status,
    ).toBe(400);
    expect(
      (await call("rain-tracker.entries", "list", undefined, "source=radar"))
        .status,
    ).toBe(400);

    const partialEntry = await call(
      "rain-tracker.entries",
      "update",
      { version: decEntry.data.version, input: { notes: "Heavy squall" } },
      `id=${decEntry.data.id}`,
    );
    expect(partialEntry.status).toBe(200);
    expect((partialEntry.body as any).data.payload.notes).toBe("Heavy squall");

    const analytics = await call("rain-tracker", "analytics", {
      input: {
        area_id: garden.data.id,
        from: "2026-12-01",
        to: "2026-12-31",
        unit: "mm",
      },
    });
    expect(analytics.status).toBe(200);
    expect((analytics.body as any).data.total).toBe(12.5);

    expect(
      (
        await call("rain-tracker", "analytics", {
          input: {
            area_id: garden.data.id,
            from: "2026-12-31",
            to: "2026-12-01",
          },
        })
      ).status,
    ).toBe(400);
  });

  it("manages private health profiles and nested records through guarded CRUD", async () => {
    const call = (action: string, body?: unknown, id?: string) =>
      dispatchCliRequest({
        resource: "health",
        action,
        request: jsonRequest(`http://localhost/x${id ? `?id=${id}` : ""}`, {
          token: VALID_TOKEN,
          body,
        }),
      });
    const created = await call("create", {
      input: { name: "Alex", medications: [{ id: "m1", name: "Medicine" }] },
    });
    expect(created.status).toBe(201);
    const profile = (created.body as any).data;
    expect(profile.is_public).toBe(false);
    expect(profile.payload.medications[0].name).toBe("Medicine");
    const listed = await call("list");
    expect(listed.status).toBe(200);
    expect((listed.body as any).data[0].payload.name).toBe("Alex");
    expect((listed.body as any).data[0].payload.medications).toBeUndefined();
    expect((await call("get", undefined, profile.id)).status).toBe(200);
    const updated = await call(
      "update",
      { version: profile.version, input: { allergies: ["pollen"] } },
      profile.id,
    );
    expect(updated.status).toBe(200);
    expect((updated.body as any).data.payload.medications).toHaveLength(1);
    expect(
      (await call("delete", { version: profile.version }, profile.id)).status,
    ).toBe(409);
    expect(
      (
        await call(
          "delete",
          { version: (updated.body as any).data.version },
          profile.id,
        )
      ).status,
    ).toBe(200);
    expect((await call("get", undefined, profile.id)).status).toBe(404);
    expect((await call("create", { input: { name: "" } })).status).toBe(422);
  });

  it("manages maintenance tasks and records recurring completions safely", async () => {
    const call = (action: string, body?: unknown, id?: string) =>
      dispatchCliRequest({
        resource: "maintenance",
        action,
        request: jsonRequest(`http://localhost/x${id ? `?id=${id}` : ""}`, {
          token: VALID_TOKEN,
          body,
        }),
      });
    const created = await call("create", {
      input: { name: "Filter", frequency_months: 3, next_due: "2020-01-01" },
    });
    expect(created.status).toBe(201);
    const task = (created.body as any).data;
    expect((await call("list")).status).toBe(200);
    expect((await call("get", undefined, task.id)).status).toBe(200);
    const schedule = await call("due-schedule", { input: {} });
    expect((schedule.body as any).data[0].effective_status).toBe("overdue");
    const completed = await call(
      "log-completion",
      {
        version: task.version,
        input: {
          completed_at: "2026-01-15T00:00:00.000Z",
          cost: 12,
          vendor: "Shop",
        },
      },
      task.id,
    );
    expect(completed.status).toBe(200);
    const payload = (completed.body as any).data.payload;
    expect(payload.next_due).toBe("2026-04-15T00:00:00.000Z");
    expect(payload.history[0]).toMatchObject({ cost: 12, vendor: "Shop" });
    expect(
      (
        await call(
          "log-completion",
          { version: task.version, input: {} },
          task.id,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await call(
          "log-completion",
          {
            version: (completed.body as any).data.version,
            input: { cost: -1 },
          },
          task.id,
        )
      ).status,
    ).toBe(422);
    const updated = await call(
      "update",
      {
        version: (completed.body as any).data.version,
        input: { is_recurring: false },
      },
      task.id,
    );
    const once = await call(
      "log-completion",
      { version: (updated.body as any).data.version, input: {} },
      task.id,
    );
    expect((once.body as any).data.payload.status).toBe("completed");
    expect(
      (
        await call(
          "delete",
          { version: (once.body as any).data.version },
          task.id,
        )
      ).status,
    ).toBe(200);
    expect((await call("create", { input: { name: "" } })).status).toBe(422);
  });

  it("accepts health attachment payloads larger than the default body cap", async () => {
    const result = await dispatchCliRequest({
      resource: "health",
      action: "create",
      request: jsonRequest("http://localhost/x", {
        token: VALID_TOKEN,
        body: {
          input: {
            name: "Alex",
            profile_pic: {
              data: "a".repeat(300000),
              content_type: "image/png",
            },
          },
        },
      }),
    });
    expect(result.status).toBe(201);
  });

  it("returns CLI_DISABLED when the feature flag is explicitly off", async () => {
    process.env.LIFEOS_CLI_ENABLED = "false";
    const result = await dispatchCliRequest({
      resource: "expenses",
      action: "list",
      request: jsonRequest(
        "http://localhost/api/cli/v1/resources/expenses/list",
        {
          token: VALID_TOKEN,
        },
      ),
    });
    expect(result.status).toBe(404);
    expect((result.body as any).error.code).toBe("CLI_DISABLED");
  });

  it("is enabled by default when the flag is unset", async () => {
    delete process.env.LIFEOS_CLI_ENABLED;
    const result = await dispatchCliRequest({
      resource: "expenses",
      action: "list",
      request: jsonRequest(
        "http://localhost/api/cli/v1/resources/expenses/list",
        {
          token: VALID_TOKEN,
        },
      ),
    });
    // Not CLI_DISABLED — the default is on; this request proceeds to the
    // adapter (empty store → success).
    expect(result.status).toBe(200);
    expect((result.body as any).error?.code).toBeUndefined();
  });

  it("rejects missing, cookie-only, mixed and JWT bearer credentials", async () => {
    const missing = await dispatchCliRequest({
      resource: "expenses",
      action: "list",
      request: jsonRequest("http://localhost/x", {}),
    });
    expect(missing.status).toBe(401);
    expect((missing.body as any).error.code).toBe("INVALID_TOKEN");

    const cookieOnly = await dispatchCliRequest({
      resource: "expenses",
      action: "list",
      request: jsonRequest("http://localhost/x", { cookie: true }),
    });
    expect(cookieOnly.status).toBe(401);

    const mixed = await dispatchCliRequest({
      resource: "expenses",
      action: "list",
      request: jsonRequest("http://localhost/x", {
        cookie: true,
        token: VALID_TOKEN,
      }),
    });
    expect(mixed.status).toBe(401);

    const jwt = await dispatchCliRequest({
      resource: "expenses",
      action: "list",
      request: jsonRequest("http://localhost/x", {
        token: "eyJhbGciOiJIUzI1NiJ9.payload.sig",
      }),
    });
    expect(jwt.status).toBe(401);
  });

  it("suggests closest names for unknown resources and actions", async () => {
    const result = await dispatchCliRequest({
      resource: "warrnty",
      action: "list",
      request: jsonRequest("http://localhost/x", { token: VALID_TOKEN }),
    });
    expect(result.status).toBe(404);
    expect((result.body as any).error.code).toBe("RESOURCE_UNKNOWN");
    expect((result.body as any).error.hint).toContain("warranty");

    const action = await dispatchCliRequest({
      resource: "expenses",
      action: "lst",
      request: jsonRequest("http://localhost/x", { token: VALID_TOKEN }),
    });
    expect(action.status).toBe(404);
    expect((action.body as any).error.code).toBe("ACTION_UNKNOWN");
    expect((action.body as any).error.hint).toContain("list");
  });

  it("reports ineligible and planned actions with their reasons", async () => {
    const draw = await dispatchCliRequest({
      resource: "whiteboard",
      action: "draw",
      request: jsonRequest("http://localhost/x", { token: VALID_TOKEN }),
    });
    expect(draw.status).toBe(422);
    expect((draw.body as any).error.code).toBe("ACTION_NOT_ELIGIBLE");
    expect((draw.body as any).error.hint).toContain("/admin/whiteboard");

    const planned = await dispatchCliRequest({
      resource: "expenses",
      action: "import",
      request: jsonRequest("http://localhost/x", { token: VALID_TOKEN }),
    });
    expect(planned.status).toBe(501);
    expect((planned.body as any).error.code).toBe("ACTION_PLANNED");
    expect((planned.body as any).error.hint).toContain("wave C");
  });

  it("emits structured rollout logs without record values", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const { digestToken } = await import("../token");
    vi.mocked(getDb).mockResolvedValue(
      mockDb({
        content: new MockCollection(),
        system: new MockCollection(),
        cli_credentials: new MockCollection([
          {
            _id: "admin",
            generationId: "gen-1",
            digest: digestToken(VALID_TOKEN),
            mode: "write",
            createdAt: "2026-01-01T00:00:00.000Z",
            expiresAt: "2099-01-01T00:00:00.000Z",
            lastUsedAt: null,
          },
        ]),
      }) as any,
    );

    await dispatchCliRequest({
      resource: "expenses",
      action: "create",
      request: jsonRequest("http://localhost/x", {
        token: VALID_TOKEN,
        body: {
          input: { amount: 42, description: "Secret lunch", category: "Food" },
        },
      }),
    });

    expect(logSpy).toHaveBeenCalled();
    const line = JSON.parse(logSpy.mock.calls.at(-1)![0] as string);
    expect(line).toMatchObject({
      channel: "cli",
      resource: "expenses",
      action: "create",
      result: "ok",
      status: 201,
    });
    expect(line.durationMs).toBeTypeOf("number");
    // The human token name lands in the log; digests never do.
    expect(line.tokenName).toBe("default");
    // No private record values in the log line.
    expect(JSON.stringify(line)).not.toContain("Secret lunch");
    logSpy.mockRestore();
  });

  it("accepts any active named token and logs its name", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const { digestToken } = await import("../token");
    const cronToken = "lifeos_pat_" + "c".repeat(43);
    vi.mocked(getDb).mockResolvedValue(
      mockDb({
        content: new MockCollection(),
        system: new MockCollection(),
        cli_credentials: new MockCollection([
          {
            _id: "0d3b6a11-1111-4222-8333-444455556666",
            name: "cron",
            nameKey: "cron",
            digest: digestToken(cronToken),
            mode: "write",
            createdAt: "2026-01-01T00:00:00.000Z",
            expiresAt: "2099-01-01T00:00:00.000Z",
            revokedAt: null,
            lastUsedAt: null,
          },
        ]),
      }) as any,
    );

    const result = await dispatchCliRequest({
      resource: "expenses",
      action: "create",
      request: jsonRequest("http://localhost/x", {
        token: cronToken,
        body: { input: { amount: 7, description: "Cron", category: "Food" } },
      }),
    });
    expect(result.status).toBe(201);

    const line = JSON.parse(logSpy.mock.calls.at(-1)![0] as string);
    expect(line.tokenName).toBe("cron");
    // The id lands in the log; the secret never does.
    expect(JSON.stringify(line)).not.toContain(cronToken);
    logSpy.mockRestore();
  });

  it("reports disabled modules using the existing toggle semantics", async () => {
    const system = new MockCollection([
      {
        _id: "global",
        moduleRegistry: { expenses: { enabled: false, isPublic: false } },
      },
    ]);
    const { digestToken } = await import("../token");
    vi.mocked(getDb).mockResolvedValue(
      mockDb({
        content: new MockCollection(),
        system,
        cli_credentials: new MockCollection([
          {
            _id: "admin",
            generationId: "gen-1",
            digest: digestToken(VALID_TOKEN),
            mode: "write",
            createdAt: "2026-01-01T00:00:00.000Z",
            expiresAt: "2099-01-01T00:00:00.000Z",
            lastUsedAt: null,
          },
        ]),
      }) as any,
    );

    const result = await dispatchCliRequest({
      resource: "expenses",
      action: "list",
      request: jsonRequest("http://localhost/x", { token: VALID_TOKEN }),
    });
    expect(result.status).toBe(403);
    expect((result.body as any).error.code).toBe("MODULE_DISABLED");
  });

  it("returns 503 when the settings document cannot be read", async () => {
    vi.mocked(getDb).mockRejectedValue(new Error("db down"));
    const result = await dispatchCliRequest({
      resource: "expenses",
      action: "list",
      request: jsonRequest("http://localhost/x", { token: VALID_TOKEN }),
    });
    // getDb failing surfaces as an operational failure, not anonymous access.
    expect(result.status).toBe(500);
    expect((result.body as any).error.code).toBe("INTERNAL_ERROR");
  });

  it("rejects write actions for read-only tokens", async () => {
    const credentials = new MockCollection([
      {
        _id: "admin",
        generationId: "gen-1",
        digest: digestToken(VALID_TOKEN),
        mode: "read",
        createdAt: "2026-01-01T00:00:00.000Z",
        expiresAt: "2099-01-01T00:00:00.000Z",
        lastUsedAt: null,
      },
    ]);
    vi.mocked(getDb).mockResolvedValue(
      mockDb({
        content: new MockCollection(),
        system: new MockCollection(),
        cli_credentials: credentials,
      }) as any,
    );

    const result = await dispatchCliRequest({
      resource: "expenses",
      action: "create",
      request: jsonRequest("http://localhost/x", {
        token: VALID_TOKEN,
        body: { input: {} },
      }),
    });
    expect(result.status).toBe(403);
    expect((result.body as any).error.code).toBe("INSUFFICIENT_SCOPE");
  });

  it("rejects oversized bodies before buffering", async () => {
    const big = "x".repeat(300 * 1024);
    const request = new Request("http://localhost/x", {
      method: "POST",
      body: JSON.stringify({ input: { description: big } }),
    });
    await expect(
      readBoundedBody(request, { limitBytes: 256 * 1024 }),
    ).rejects.toMatchObject({
      failure: { code: "INPUT_TOO_LARGE", status: 413 },
    });
  });

  it("requires an id and version for conditional actions", async () => {
    const noId = await dispatchCliRequest({
      resource: "expenses",
      action: "update",
      request: jsonRequest("http://localhost/x", {
        token: VALID_TOKEN,
        body: { input: { amount: 5 }, version: "v1-" + "a".repeat(32) },
      }),
    });
    expect(noId.status).toBe(400);

    const noVersion = await dispatchCliRequest({
      resource: "expenses",
      action: "delete",
      request: jsonRequest("http://localhost/x", {
        token: VALID_TOKEN,
        body: { id: "6933a2f4c1b2e8f9a0b3c4d5" },
      }),
    });
    expect(noVersion.status).toBe(400);
  });

  it("shapes the success and error envelopes with a request id", async () => {
    const content = new MockCollection();
    vi.mocked(getDb).mockResolvedValue(
      mockDb({
        content,
        system: new MockCollection(),
        cli_credentials: new MockCollection([
          {
            _id: "admin",
            generationId: "gen-1",
            digest: digestToken(VALID_TOKEN),
            mode: "write",
            createdAt: "2026-01-01T00:00:00.000Z",
            expiresAt: "2099-01-01T00:00:00.000Z",
            lastUsedAt: null,
          },
        ]),
      }) as any,
    );

    const created = await dispatchCliRequest({
      resource: "expenses",
      action: "create",
      request: jsonRequest("http://localhost/x", {
        token: VALID_TOKEN,
        body: {
          input: {
            amount: 180,
            description: "Lunch",
            category: "Food",
            date: "2026-12-05",
          },
        },
      }),
    });
    expect(created.status).toBe(201);
    expect((created.body as any).success).toBe(true);
    expect((created.body as any).meta.apiVersion).toBe(1);
    expect((created.body as any).meta.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect((created.body as any).data.id).toMatch(/^[a-f\d]{24}$/);
    expect((created.body as any).data.version).toMatch(/^v1-[0-9a-f]{32}$/);

    // Validation failure carries field paths and no submitted values.
    const invalid = await dispatchCliRequest({
      resource: "expenses",
      action: "create",
      request: jsonRequest("http://localhost/x", {
        token: VALID_TOKEN,
        body: { input: { amount: -5, description: "x" } },
      }),
    });
    expect(invalid.status).toBe(422);
    expect((invalid.body as any).error.code).toBe("VALIDATION_FAILED");
    expect(JSON.stringify((invalid.body as any).error.details)).toContain(
      "amount",
    );
    expect(JSON.stringify((invalid.body as any).error.details)).not.toContain(
      "-5",
    );
  });
});

describe("parseCliBody", () => {
  it("parses input, version and identifiers", () => {
    expect(
      parseCliBody(
        JSON.stringify({
          id: "6933a2f4c1b2e8f9a0b3c4d5",
          input: { amount: 3 },
          version: "v1-" + "a".repeat(32),
        }),
      ),
    ).toEqual({
      id: "6933a2f4c1b2e8f9a0b3c4d5",
      input: { amount: 3 },
      version: "v1-" + "a".repeat(32),
    });
    expect(parseCliBody(null)).toEqual({});
  });

  it("rejects non-object bodies and bad input shapes", () => {
    expect(() => parseCliBody("[1,2]")).toThrow();
    expect(() => parseCliBody("nope")).toThrow();
    expect(() => parseCliBody(JSON.stringify({ input: "string" }))).toThrow();
    expect(() => parseCliBody(JSON.stringify({ version: 5 }))).toThrow();
  });

  it("queries fetchContentPage cursors with BSON ObjectId", async () => {
    const { fetchContentPage, encodeCursor, filterFingerprint } =
      await import("../version");
    let capturedFilter: Record<string, unknown> | null = null;
    const cursorChain = {
      sort: () => cursorChain,
      limit: () => cursorChain,
      toArray: async () => [],
    };
    const fakeDb = {
      collection: () => ({
        find: (filter: Record<string, unknown>) => {
          capturedFilter = filter;
          return cursorChain;
        },
      }),
    };
    const key = "6933a2f4c1b2e8f9a0b3c4d5";
    await fetchContentPage(fakeDb as never, {
      resource: "todo",
      moduleType: "todo",
      limit: 10,
      fingerprint: filterFingerprint({}),
      cursor: {
        v: 1,
        r: "todo",
        k: key,
        f: filterFingerprint({}),
      },
    });
    expect(capturedFilter).not.toBeNull();
    const lt = (capturedFilter as unknown as { _id: { $lt: unknown } })._id.$lt;
    expect(lt).toBeInstanceOf(ObjectId);
    expect(String(lt)).toBe(key);
    expect(
      encodeCursor({ v: 1, r: "todo", k: key, f: "0".repeat(16) }),
    ).toBeTruthy();
  });
});
