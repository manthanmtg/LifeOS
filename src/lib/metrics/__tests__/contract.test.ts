// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { moduleRegistry } from "@/registry";
import { SchemaRegistry } from "@/lib/schemas";
import { cliResources } from "@/lib/cli/catalog";
import { getDb } from "@/lib/mongodb";
import {
  contentOwner,
  recordOperation,
  recordContentMutation,
  withModuleAnalytics,
} from "../server";
import { contentAction } from "../content-action";
import { browserModule, browserPath } from "../contract";
import { mockDb, MockCollection } from "@/lib/cli/__tests__/mongo-mock";

const { queue } = vi.hoisted(() => ({
  queue: [] as Array<() => Promise<void>>,
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (fn: () => Promise<void>) => queue.push(fn),
}));
vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));

describe("module analytics contract", () => {
  let metrics: MockCollection;
  beforeEach(() => {
    queue.length = 0;
    metrics = new MockCollection();
    vi.mocked(getDb).mockResolvedValue(mockDb({ metrics }) as unknown as Db);
  });
  it("maps every content schema and admin path to a registry owner", () => {
    for (const [slug, config] of Object.entries(moduleRegistry)) {
      expect(contentOwner(config.contentType)).toBe(slug);
      expect(browserModule("/admin/" + slug)).toBe(slug);
    }
    for (const type of Object.keys(SchemaRegistry)) {
      expect(
        Object.hasOwn(moduleRegistry, contentOwner(type) ?? ""),
        type,
      ).toBe(true);
    }
    expect(browserModule("/")).toBe("portfolio");
    expect(browserModule("/resume")).toBe("portfolio");
    expect(browserModule("/admin/login")).toBe("core");
    expect(browserPath("/shared/future/secret")).toBeNull();
    expect(browserPath("/admin/cli/device?code=secret")).toBeNull();
  });
  it("requires each module write route to opt into analytics or document its exclusion", () => {
    const root = join(process.cwd(), "src/app/api");
    const missed: string[] = [];
    for (const path of readdirSync(root, {
      recursive: true,
      encoding: "utf8",
    })) {
      if (!path.endsWith("/route.ts")) continue;
      const owner = path.split("/")[0];
      if (!Object.hasOwn(moduleRegistry, owner) && owner !== "content")
        continue;
      if (path === "ai-usage/debug/route.ts") continue; // diagnostic probe only
      const code = readFileSync(join(root, path), "utf8");
      for (const match of code.matchAll(
        /export (?:async function |const )(POST|PUT|PATCH|DELETE)\b|as (POST|PUT|PATCH|DELETE)\b/g,
      )) {
        const method = match[1] ?? match[2];
        const body = code.slice(match.index).split(/\nexport /)[0];
        if (
          !/\b(?:withModuleAnalytics|recordMutation|recordContentMutation)\(/.test(
            body,
          )
        )
          missed.push(path + " " + method);
        const declared = body.match(/withModuleAnalytics\(\s*"([^"]+)"/)?.[1];
        if (declared && declared !== owner) missed.push(path + " " + declared);
      }
    }
    expect(missed).toEqual([]);
  });
  it("keeps action names for finance and coalesced Compass edits without storing their payloads", () => {
    expect(
      contentAction("expense", "create", { type: "income", amount: 123 }),
    ).toBe("create_income");
    const old = {
      status: "review",
      checklist: [{ id: "private", completed: false }],
    };
    const next = { ...old, checklist: [{ id: "private", completed: true }] };
    expect(contentAction("compass_task", "update", next, old)).toBe(
      "toggle_checklist",
    );
    expect(
      contentAction("compass_task", "update", { ...next, status: "done" }, old),
    ).toBe("update_status");
    expect(contentAction("compass_task", "update", old, old)).toBe("update");
  });
  it("schedules writes only after success and never copies record values", async () => {
    const request = new Request("http://localhost/api/bills?secret=value");
    const handler = withModuleAnalytics(
      "bills",
      "create",
      async (_req: Request, status: number) =>
        Response.json({ secret: "private" }, { status }),
    );
    expect((await handler(request, 409)).status).toBe(409);
    expect(queue).toHaveLength(0);
    expect((await handler(request, 201)).status).toBe(201);
    recordContentMutation("rain_entry", "update");
    expect(queue).toHaveLength(2);
    for (const flush of queue) await flush();
    expect(metrics.docs).toMatchObject([
      { source: "api", module: "bills", action: "create" },
      { source: "api", module: "rain-tracker", action: "update" },
    ]);
    expect(JSON.stringify(metrics.docs)).not.toMatch(
      /secret|private|session_id/,
    );
  });
  it("validates all available CLI operations against the metric schema", async () => {
    for (const resource of cliResources) {
      if (resource.owner === "analytics") continue;
      for (const action of resource.actions) {
        if (action.state !== "available") continue;
        const before = metrics.docs.length;
        await recordOperation({
          source: "cli",
          module: resource.owner,
          resource: resource.name,
          action: action.name,
          mode: action.mode,
          status: 200,
          durationMs: 1,
        });
        expect(metrics.docs.length, resource.name + " " + action.name).toBe(
          before + 1,
        );
      }
    }
  });
});
