// @vitest-environment node
import { describe, expect, it } from "vitest";
import { moduleRegistry } from "@/registry";
import {
  cliResources,
  cliModuleDescriptors,
  excludedSurfaces,
  getCliAction,
  listCliResourceNames,
} from "../catalog";
import { getHandlerIndex } from "../dispatch";

describe("cli catalog", () => {
  it("covers every registry module in both directions", () => {
    const owners = new Set(cliResources.map((resource) => resource.owner));
    const slugs = new Set(Object.keys(moduleRegistry));

    expect([...owners].sort()).toEqual([...slugs].sort());
    // Every resource belongs to a registered module.
    for (const resource of cliResources) {
      expect(slugs.has(resource.owner)).toBe(true);
    }
  });

  it("keeps resource names and action keys unique", () => {
    const names = cliResources.map((resource) => resource.name);
    expect(new Set(names).size).toBe(names.length);

    const keys = cliResources.flatMap((resource) =>
      resource.actions.map((action) => `${resource.name}:${action.name}`),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("gives every planned and ineligible action a concrete reason", () => {
    for (const resource of cliResources) {
      for (const action of resource.actions) {
        if (action.state === "planned" || action.state === "ineligible") {
          expect(
            action.reason,
            `${resource.name}:${action.name} lacks a reason`,
          ).toBeTruthy();
        }
        if (action.state === "planned") {
          expect(
            action.wave,
            `${resource.name}:${action.name} lacks a wave`,
          ).toBeTruthy();
        }
      }
    }
  });

  it("resolves every available action to exactly one handler", () => {
    const handlers = getHandlerIndex();
    for (const resource of cliResources) {
      for (const action of resource.actions) {
        if (action.state === "available") {
          expect(
            handlers.has(`${resource.name}:${action.name}`),
            `missing handler for ${resource.name}:${action.name}`,
          ).toBe(true);
        }
      }
    }
  });

  it("has no handler without an available descriptor", () => {
    const handlers = getHandlerIndex();
    for (const key of handlers.keys()) {
      const [resourceName, actionName] = key.split(":");
      const action = getCliAction(resourceName, actionName);
      expect(action, `orphan handler ${key}`).toBeTruthy();
      expect(action?.state).toBe("available");
    }
  });

  it("classifies known exclusions as ineligible with reasons", () => {
    const draw = getCliAction("whiteboard", "draw");
    expect(draw?.state).toBe("ineligible");
    expect(draw?.uiHint).toContain("/admin/whiteboard");

    const warrantyDelete = getCliAction("warranty", "delete");
    expect(warrantyDelete?.state).toBe("ineligible");

    const calculatorsCreate = getCliAction("calculators", "create");
    expect(calculatorsCreate?.state).toBe("ineligible");
  });

  it("keeps the expenses alpha surface complete", () => {
    const available = new Set(
      cliResources
        .find((resource) => resource.name === "expenses")
        ?.actions.filter((action) => action.state === "available")
        .map((action) => action.name),
    );
    expect(available).toEqual(
      new Set([
        "list",
        "get",
        "create",
        "update",
        "delete",
        "defaults",
        "summary",
        "export",
        "settings-get",
        "settings-update",
        "list-schedules",
        "create-schedule",
        "update-schedule",
        "delete-schedule",
        "post-recurring",
      ]),
    );

    // The remaining wave C actions stay planned with their wave recorded.
    const importAction = getCliAction("expenses", "import");
    expect(importAction?.state).toBe("planned");
    expect(importAction?.wave).toBe("C");
  });

  it("marks wave-B resources as available CRUD", () => {
    for (const name of [
      "reading",
      "bookshelf",
      "ideas",
      "todo",
      "binge",
      "crop-history",
    ]) {
      const resource = cliResources.find((entry) => entry.name === name);
      expect(resource, name).toBeTruthy();
      for (const action of resource!.actions) {
        expect(action.state).toBe("available");
      }
    }
  });

  it("binds child resources to their owning module", () => {
    const entries = cliResources.find(
      (resource) => resource.name === "rain-tracker.entries",
    );
    expect(entries?.owner).toBe("rain-tracker");

    const spaceEntries = cliResources.find(
      (resource) => resource.name === "expense-spaces.entries",
    );
    expect(spaceEntries?.owner).toBe("expense-spaces");
  });

  it("renders list columns from nested payload paths", () => {
    const list = getCliAction("expenses", "list");
    const columns = (list?.tableColumns ?? []) as string[];
    expect(columns).toContain("id");
    for (const name of [
      "date",
      "type",
      "category",
      "description",
      "amount",
      "currency",
    ]) {
      expect(columns).toContain(`payload.${name}`);
    }
    expect(list?.filters?.map((f) => f.name)).toEqual([
      "category",
      "type",
      "currency",
      "account",
      "from",
      "to",
      "search",
    ]);
    expect(list?.examples?.[0]?.command).toContain("--filter from");
    expect(list?.examples?.[0]?.command).not.toContain(" --from ");
    expect(
      getCliAction("expenses", "export")?.filters?.map((f) => f.name),
    ).toEqual([
      "category",
      "type",
      "currency",
      "account",
      "from",
      "to",
      "search",
    ]);
    const settings = getCliAction("expenses", "settings-get");
    expect(settings?.tableColumns).toContain("settings.monthlyBudget");

    const rainAreasList = getCliAction("rain-tracker", "list");
    expect(rainAreasList?.tableColumns).toEqual([
      "id",
      "payload.name",
      "payload.location",
      "payload.is_active",
      "payload.description",
    ]);
    expect(rainAreasList?.filters?.map((f) => f.name)).toEqual([
      "active",
      "search",
    ]);
    expect(getCliAction("rain-tracker", "settings-get")?.tableColumns).toEqual([
      "settings.defaultUnit",
      "settings.chartType",
    ]);

    const rainEntriesList = getCliAction("rain-tracker.entries", "list");
    expect(rainEntriesList?.tableColumns).toEqual([
      "id",
      "payload.date",
      "payload.area_id",
      "payload.rainfall_amount",
      "payload.rainfall_unit",
      "payload.source",
      "payload.notes",
    ]);
    expect(rainEntriesList?.filters?.map((f) => f.name)).toEqual([
      "area_id",
      "source",
      "from",
      "to",
      "search",
    ]);

    const bookshelfList = getCliAction("bookshelf", "list");
    expect(bookshelfList?.tableColumns).toEqual([
      "id",
      "payload.title",
      "payload.author",
      "payload.status",
      "payload.current_page",
      "payload.total_pages",
      "payload.rating",
    ]);
    expect(bookshelfList?.filters?.map((f) => f.name)).toEqual([
      "status",
      "tag",
      "rating",
      "search",
    ]);
    expect(getCliAction("bookshelf", "settings-get")?.tableColumns).toEqual([
      "settings.defaultStatus",
      "settings.yearlyGoal",
    ]);

    const healthList = getCliAction("health", "list");
    expect(healthList?.tableColumns).toEqual([
      "id",
      "payload.name",
      "payload.type",
      "updated_at",
    ]);
    expect(healthList?.filters?.map((f) => f.name)).toEqual(["type", "search"]);

    const whiteboardList = getCliAction("whiteboard", "list");
    expect(whiteboardList?.tableColumns).toEqual([
      "id",
      "payload.name",
      "payload.color_label",
      "payload.is_favorite",
      "is_public",
      "updated_at",
    ]);
    expect(whiteboardList?.filters?.map((f) => f.name)).toEqual([
      "favorite",
      "color",
      "tag",
      "public",
      "search",
    ]);

    const compassList = getCliAction("compass", "list");
    expect(compassList?.tableColumns).toEqual([
      "id",
      "payload.title",
      "payload.status",
      "payload.priority",
      "payload.target_date",
      "updated_at",
    ]);
    expect(compassList?.filters?.map((f) => f.name)).toEqual([
      "status",
      "priority",
      "tag",
      "search",
    ]);

    const ideasList = getCliAction("ideas", "list");
    expect(ideasList?.tableColumns).toEqual([
      "id",
      "payload.title",
      "payload.status",
      "payload.priority",
      "payload.category",
      "payload.promoted_to_portfolio",
      "updated_at",
    ]);
    expect(ideasList?.filters?.map((f) => f.name)).toEqual([
      "status",
      "priority",
      "category",
      "tag",
      "promoted",
      "search",
    ]);

    const readingList = getCliAction("reading", "list");
    expect(readingList?.tableColumns).toEqual([
      "id",
      "payload.title",
      "payload.type",
      "payload.priority",
      "payload.is_read",
      "payload.source_domain",
      "updated_at",
    ]);
    expect(readingList?.filters?.map((f) => f.name)).toEqual([
      "read",
      "priority",
      "type",
      "tag",
      "search",
    ]);

    const todoList = getCliAction("todo", "list");
    expect(todoList?.tableColumns).toEqual([
      "id",
      "payload.title",
      "payload.priority",
      "payload.completed",
      "payload.due_date",
      "payload.completed_at",
      "updated_at",
    ]);
    expect(todoList?.filters?.map((f) => f.name)).toEqual([
      "completed",
      "priority",
      "from",
      "to",
      "search",
    ]);

    const peopleList = getCliAction("people", "list");
    expect(peopleList?.tableColumns).toEqual([
      "id",
      "payload.name",
      "payload.relationship",
      "payload.company",
      "payload.last_contacted",
      "payload.is_favorite",
      "updated_at",
    ]);
    expect(peopleList?.filters?.map((f) => f.name)).toEqual([
      "relationship",
      "favorite",
      "tag",
      "search",
    ]);

    const blogList = getCliAction("blog", "list");
    expect(blogList?.tableColumns).toEqual([
      "id",
      "payload.title",
      "payload.slug",
      "payload.status",
      "payload.published_at",
      "payload.estimated_reading_time",
      "updated_at",
    ]);
    expect(blogList?.filters?.map((f) => f.name)).toEqual([
      "slug",
      "status",
      "tag",
      "search",
    ]);

    const maintenanceList = getCliAction("maintenance", "list");
    expect(maintenanceList?.tableColumns).toEqual([
      "id",
      "payload.name",
      "payload.category",
      "payload.status",
      "payload.priority",
      "payload.next_due",
      "payload.is_recurring",
      "updated_at",
    ]);
    expect(maintenanceList?.filters?.map((f) => f.name)).toEqual([
      "status",
      "category",
      "priority",
      "service_type",
      "recurring",
      "tag",
      "search",
    ]);

    const cropList = getCliAction("crop-history", "list");
    expect(cropList?.tableColumns).toEqual([
      "id",
      "payload.crop_id",
      "payload.schedule_period",
      "payload.notes",
      "updated_at",
    ]);
    expect(cropList?.filters?.map((f) => f.name)).toEqual([
      "crop_id",
      "schedule_period",
      "search",
    ]);

    const warrantyList = getCliAction("warranty", "list");
    expect(warrantyList?.tableColumns).toEqual([
      "id",
      "payload.name",
      "payload.brand",
      "payload.category",
      "payload.ownership_status",
      "payload.archived",
      "updated_at",
    ]);
    expect(warrantyList?.filters?.map((f) => f.name)).toEqual([
      "archived",
      "category",
      "ownership",
      "search",
    ]);
    expect(
      warrantyList?.filters?.find((f) => f.name === "search")?.description,
    ).toContain("notes");
    const warrantyCreateProps = (
      getCliAction("warranty", "create")?.inputSchema as
        | { properties?: Record<string, unknown> }
        | undefined
    )?.properties;
    expect(warrantyCreateProps?.name).toBeTruthy();
    expect(warrantyCreateProps?.ownership_status).toBeTruthy();
    const warrantyUpdateProps = (
      getCliAction("warranty", "update")?.inputSchema as
        | { properties?: Record<string, { default?: unknown }> }
        | undefined
    )?.properties;
    expect(warrantyUpdateProps?.category?.default).toBeUndefined();
    expect(warrantyUpdateProps?.ownership_status?.default).toBeUndefined();
    expect(warrantyUpdateProps?.coverages?.default).toBeUndefined();
    expect(warrantyUpdateProps?.service_history?.default).toBeUndefined();
    expect(
      getCliAction("warranty", "archive")?.examples?.[0]?.command,
    ).toContain("lifeos run warranty archive");
    expect(
      getCliAction("warranty", "unarchive")?.examples?.[0]?.command,
    ).toContain("lifeos run warranty unarchive");

    const bingeList = getCliAction("binge", "list");
    expect(bingeList?.tableColumns).toEqual([
      "id",
      "payload.title",
      "payload.type",
      "payload.status",
      "payload.rating",
      "payload.platform",
      "updated_at",
    ]);
    expect(bingeList?.filters?.map((f) => f.name)).toEqual([
      "status",
      "type",
      "platform",
      "rewatched",
      "search",
    ]);
    const bingeCreateSchema = getCliAction("binge", "create")?.inputSchema as
      | { required?: string[]; properties?: Record<string, unknown> }
      | undefined;
    expect(bingeCreateSchema?.required).toContain("title");
    expect(bingeCreateSchema?.properties?.rating).toBeTruthy();
    const bingeUpdateSchema = getCliAction("binge", "update")?.inputSchema as
      | { required?: string[] }
      | undefined;
    expect(bingeUpdateSchema?.required ?? []).toEqual([]);
    expect(getCliAction("binge", "summary")?.examples?.[0]?.command).toContain(
      "lifeos run binge summary",
    );
  });

  it("publishes input schemas for typed create/update actions", () => {
    const create = getCliAction("expenses", "create");
    expect(create?.inputSchema).toBeTruthy();
    expect((create?.inputSchema as Record<string, unknown>).type).toBe(
      "object",
    );

    const update = getCliAction("expenses", "update");
    expect(update?.inputSchema).toBeTruthy();
  });

  it("declares version requirements on mutating actions", () => {
    expect(getCliAction("expenses", "update")?.requiresVersion).toBe(true);
    expect(getCliAction("expenses", "delete")?.requiresVersion).toBe(true);
    expect(getCliAction("todo", "update")?.requiresVersion).toBe(true);
    expect(getCliAction("expenses", "list")?.requiresVersion).toBeFalsy();
  });

  it("lists recognizable non-registry exclusions", () => {
    const names = excludedSurfaces.map((surface) => surface.name);
    expect(names).toContain("browser-login");
    expect(names).toContain("backup-restore");
    expect(names).toContain("system-settings");
    for (const surface of excludedSurfaces) {
      expect(surface.reason).toBeTruthy();
      expect(surface.uiHint).toBeTruthy();
    }
  });

  it("keeps module classification aligned with resource availability", () => {
    const modules = cliModuleDescriptors();
    const slugs = modules.map((module) => module.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const entry of modules) {
      expect(entry.status).toBe("available");
    }
    const expenses = modules.find((entry) => entry.slug === "expenses");
    expect(expenses?.status).toBe("available");

    const billsFolders = cliResources.find(
      (resource) => resource.name === "bills.folders",
    );
    expect(billsFolders?.owner).toBe("bills");
  });

  it("publishes curated table columns and examples for habits", () => {
    const list = getCliAction("habits", "list");
    expect(list?.tableColumns).toEqual([
      "id",
      "payload.name",
      "payload.frequency",
      "payload.target_count",
      "updated_at",
    ]);
    expect(list?.filters?.map((f) => f.name)).toEqual(["frequency", "search"]);
    expect(list?.filters?.find((f) => f.name === "frequency")?.values).toEqual([
      "daily",
      "weekly",
    ]);
    expect(list?.examples?.length).toBeGreaterThanOrEqual(2);

    for (const name of [
      "get",
      "create",
      "update",
      "delete",
      "metrics",
      "check-in",
      "undo-check-in",
      "settings-get",
      "settings-update",
    ]) {
      const action = getCliAction("habits", name);
      expect(action?.state).toBe("available");
      expect(action?.examples?.length).toBeGreaterThan(0);
    }
  });

  it("publishes human-readable table columns and examples for calculators", () => {
    const list = getCliAction("calculators", "list");
    expect(list?.tableColumns).toEqual([
      "id",
      "name",
      "categoryName",
      "enabled",
      "description",
    ]);
    expect(list?.filters?.map((f) => f.name)).toEqual([
      "category",
      "enabled",
      "search",
    ]);
    const searchFilter = list?.filters?.find((f) => f.name === "search");
    expect(searchFilter?.description).toContain("category");
    expect(list?.examples?.length).toBeGreaterThanOrEqual(2);
  });

  it("resolves unknown resources without throwing", () => {
    expect(listCliResourceNames()).toContain("expenses");
    expect(getCliAction("expenses", "nonexistent")).toBeUndefined();
    expect(getCliAction("no-such-resource", "list")).toBeUndefined();
  });
});
