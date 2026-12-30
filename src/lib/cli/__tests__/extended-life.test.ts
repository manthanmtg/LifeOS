/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment node
import { createInsuranceAdapter } from "../adapters/insurance";
import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAiUsageAdapter } from "../adapters/ai-usage";
import { createAnalyticsAdapter } from "../adapters/analytics";
import {
  createBillFoldersAdapter,
  createBillsAdapter,
} from "../adapters/bills";
import { createPortfolioAdapter } from "../adapters/portfolio";
import { createShoppingListAdapter } from "../adapters/shopping-list";
import {
  createSlidesAdapter,
  SlidesUploadInputSchema,
} from "../adapters/slides";
import { DeckUrlMaxLength } from "@/lib/schemas";
import { createVehicleAdapter } from "../adapters/vehicle";
import { createWarrantyAdapter } from "../adapters/warranty";
import { MockCollection, mockDb } from "./mongo-mock";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
  default: vi.fn(),
}));

describe("extended CLI life & media adapters", () => {
  let content: MockCollection;
  let metrics: MockCollection;
  let aiProviders: MockCollection;
  let db: any;

  beforeEach(() => {
    vi.clearAllMocks();
    content = new MockCollection();
    metrics = new MockCollection();
    aiProviders = new MockCollection();
    db = mockDb({ content, metrics, ai_providers: aiProviders }) as any;
  });

  it("validates and versions private insurance policy CRUD", async () => {
    const adapter = createInsuranceAdapter();
    const ctx = { db, query: new URLSearchParams(), body: null };
    const input = { name: "Family", insurer: "Example", category: "Health" };
    await expect(
      adapter.create({
        ...ctx,
        body: { input: { ...input, nominees: [{ name: "A", share: 50 }] } },
      }),
    ).rejects.toThrow();
    const { data } = await adapter.create({ ...ctx, body: { input } });
    expect(data.is_public).toBe(false);
    const record = { ...ctx, id: data.id };
    expect((await adapter.list(ctx)).data).toHaveLength(1);
    expect((await adapter.get(record)).data.version).toBe(data.version);
    const updated = await adapter.update({
      ...record,
      body: { version: data.version, input: { cover: 50000 } },
    });
    await expect(
      adapter.delete({ ...record, body: { version: data.version } }),
    ).rejects.toThrow();
    expect(
      (
        await adapter.delete({
          ...record,
          body: { version: updated.data.version },
        })
      ).data.deleted,
    ).toBe(true);
    await expect(adapter.get(record)).rejects.toThrow();
  });

  it("initializes and updates portfolio singleton profiles", async () => {
    const adapter = createPortfolioAdapter();
    const init = await adapter.initialize({
      db,
      query: new URLSearchParams(),
      body: { input: { hero_title: "Systems Builder" } },
    });
    expect(init.status).toBe(201);
    expect(init.data.is_public).toBe(true);

    const secondInit = await adapter.initialize({
      db,
      query: new URLSearchParams(),
      body: { input: { hero_title: "Ignored" } },
    });
    expect(secondInit.status).toBeUndefined();
    expect((secondInit.data.payload as any).hero_title).toBe("Systems Builder");
  });

  it("finds portfolio profiles by sub-headline", async () => {
    const adapter = createPortfolioAdapter();
    await adapter.initialize({
      db,
      query: new URLSearchParams(),
      body: { input: { sub_headline: "Accessible design advocate" } },
    });

    const result = await adapter.list({
      db,
      query: new URLSearchParams({ search: "accessible design" }),
      body: null,
    });
    expect(result.data).toHaveLength(1);
    expect(result.data).toMatchObject([
      { payload: { sub_headline: "Accessible design advocate" } },
    ]);
  });

  it("finds portfolio profiles by social links, projects, experience, and highlights", async () => {
    const adapter = createPortfolioAdapter();
    await adapter.initialize({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          social_links: [
            { platform: "GitHub", url: "https://github.com/lifeos-demo" },
          ],
          projects: [
            {
              title: "Solar Telemetry",
              summary: "Offline-first rooftop energy monitor.",
            },
          ],
          experience: [
            {
              title: "Staff Engineer",
              period: "2023–Present",
              summary: "Led distributed observability tooling.",
            },
          ],
          highlights: [
            {
              title: "Open Source Maintainer",
              summary: "Maintained high-reliability TypeScript CLIs.",
            },
          ],
        },
      },
    });

    for (const term of [
      "github",
      "lifeos-demo",
      "solar telemetry",
      "rooftop energy",
      "staff engineer",
      "2023–present",
      "observability",
      "open source maintainer",
      "typescript clis",
    ]) {
      const result = await adapter.list({
        db,
        query: new URLSearchParams({ search: term }),
        body: null,
      });
      expect(result.data, `expected match for "${term}"`).toHaveLength(1);
    }

    const unmatched = await adapter.list({
      db,
      query: new URLSearchParams({ search: "quantum toaster" }),
      body: null,
    });
    expect(unmatched.data).toHaveLength(0);
  });

  it("tracks analytics events in metrics collection and builds summaries", async () => {
    const adapter = createAnalyticsAdapter();
    const created = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          path: "/blog",
          module: "blog",
          action: "page_view",
          device_type: "desktop",
          is_admin: false,
        },
      },
    });
    expect(created.status).toBe(201);

    const summary = await adapter.summary({
      db,
      query: new URLSearchParams(),
      body: { input: { days: 7 } },
    });
    expect((summary.data as any).totalEvents).toBe(1);
    expect((summary.data as any).todayCount).toBe(1);

    const updated = await adapter.update({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: created.data.version, input: { label: "hero" } },
    });
    expect((updated.data.payload as any).label).toBe("hero");

    const del = await adapter.delete({
      db,
      id: created.data.id,
      query: new URLSearchParams(),
      body: { version: updated.data.version },
    });
    expect((del.data as any).deleted).toBe(true);
  });

  it("manages shopping lists, smart item additions, checks, removals, and duplicates", async () => {
    const adapter = createShoppingListAdapter();
    const list = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: { input: { title: "Weekly Groceries" } },
    });
    expect(list.status).toBe(201);

    const added = await adapter["add-item"]({
      db,
      id: list.data.id,
      query: new URLSearchParams(),
      body: { version: list.data.version, input: { smart: "2kg Apples" } },
    });
    const itemId = (added.data.payload as any).items[0].id;

    const checked = await adapter["check-item"]({
      db,
      id: list.data.id,
      query: new URLSearchParams(),
      body: { version: added.data.version, input: { item_id: itemId } },
    });
    expect((checked.data.payload as any).items[0].purchased).toBe(true);

    const copy = await adapter.duplicate({
      db,
      id: list.data.id,
      query: new URLSearchParams(),
      body: {},
    });
    expect((copy.data.payload as any).title).toBe("Weekly Groceries (Copy)");
    expect((copy.data.payload as any).items[0].purchased).toBe(false);

    const removed = await adapter["remove-item"]({
      db,
      id: list.data.id,
      query: new URLSearchParams(),
      body: { version: checked.data.version, input: { item_id: itemId } },
    });
    expect((removed.data.payload as any).items).toHaveLength(0);
  });

  it("projects safe ai-usage provider summaries without exposing raw secrets", async () => {
    const providerId = new ObjectId();
    await aiProviders.insertOne({
      _id: providerId,
      name: "Work OpenAI",
      provider: "openai",
      admin_api_key: "sk-admin-super-secret-value-1234",
      is_active: true,
    });
    const adapter = createAiUsageAdapter();
    const entry = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          provider: "openai",
          provider_config_id: providerId.toHexString(),
          model: "gpt-4o",
          input_tokens: 1000,
          output_tokens: 500,
          cost: 0.02,
          date: "2026-12-05",
        },
      },
    });
    expect(entry.status).toBe(201);

    const summary = await adapter["provider-summaries"]({
      db,
      query: new URLSearchParams(),
      body: { input: {} },
    });
    const serialized = JSON.stringify(summary.data);
    expect(serialized).not.toContain("super-secret-value");
    expect((summary.data as any).providers[0].masked_api_key).toContain("...");
    expect((summary.data as any).providers[0].usage.tokens).toBe(1500);
  });

  it("manages vehicle records and embedded service/fuel/document entries", async () => {
    const adapter = createVehicleAdapter();
    const vehicle = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: { name: "Civic", fuel_type: "petrol", odometer_reading: 24000 },
      },
    });
    const added = await adapter["add-entry"]({
      db,
      id: vehicle.data.id,
      query: new URLSearchParams(),
      body: {
        version: vehicle.data.version,
        input: {
          kind: "fuel",
          entry: { date: "2026-12-05", quantity: 35, cost: 3600 },
        },
      },
    });
    const fuelId = (added.data.payload as any).fuel_logs[0].id;
    const updated = await adapter["update-entry"]({
      db,
      id: vehicle.data.id,
      query: new URLSearchParams(),
      body: {
        version: added.data.version,
        input: { kind: "fuel", entry_id: fuelId, patch: { station: "Shell" } },
      },
    });
    expect((updated.data.payload as any).fuel_logs[0].station).toBe("Shell");

    const removed = await adapter["remove-entry"]({
      db,
      id: vehicle.data.id,
      query: new URLSearchParams(),
      body: {
        version: updated.data.version,
        input: { kind: "fuel", entry_id: fuelId },
      },
    });
    expect((removed.data.payload as any).fuel_logs).toHaveLength(0);
  });

  it("manages slides link, upload, download, and public visibility syncing", async () => {
    const adapter = createSlidesAdapter();
    const deck = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: { input: { title: "Architecture Talk" } },
    });
    const uploaded = await adapter.upload({
      db,
      id: deck.data.id,
      query: new URLSearchParams(),
      body: {
        version: deck.data.version,
        input: {
          file_name: "talk.pdf",
          deck_url: "data:application/pdf;base64,JVBERi0xLjQ=",
        },
      },
    });
    expect((uploaded.data.payload as any).format).toBe("pdf");

    for (const badFileName of [
      ".",
      "..",
      "../talk.pdf",
      "dir\\talk.pdf",
      "talk\n.pdf",
    ]) {
      expect(
        SlidesUploadInputSchema.safeParse({
          file_name: badFileName,
          deck_url: "data:application/pdf;base64,JVBERi0xLjQ=",
        }).success,
      ).toBe(false);
    }

    const oversizedDataUrl =
      "data:application/pdf;base64," + "A".repeat(DeckUrlMaxLength);
    expect(
      SlidesUploadInputSchema.safeParse({
        file_name: "talk.pdf",
        deck_url: oversizedDataUrl,
      }).success,
    ).toBe(false);

    const dl = await adapter.download({
      db,
      id: deck.data.id,
      query: new URLSearchParams(),
      body: {},
    });
    expect((dl.data as any).kind).toBe("inline");

    for (const badUrl of [
      "javascript:alert(1)",
      "data:text/html;base64,SGk=",
      "ftp://example.com/deck.pdf",
    ]) {
      await expect(
        adapter.link({
          db,
          id: deck.data.id,
          query: new URLSearchParams(),
          body: {
            version: uploaded.data.version,
            input: { deck_url: badUrl, format: "url" },
          },
        }),
      ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
    }

    const linked = await adapter.link({
      db,
      id: deck.data.id,
      query: new URLSearchParams(),
      body: {
        version: uploaded.data.version,
        input: { deck_url: "https://example.com/deck", format: "url" },
      },
    });
    expect((linked.data.payload as any).deck_url).toBe(
      "https://example.com/deck",
    );

    const pub = await adapter["set-visibility"]({
      db,
      id: deck.data.id,
      query: new URLSearchParams(),
      body: { version: linked.data.version, input: { visibility: "public" } },
    });
    expect(pub.data.is_public).toBe(true);
  });

  it("infers Marp, filters metadata and returns the original source", async () => {
    const adapter = createSlidesAdapter();
    const ctx = { db, query: new URLSearchParams(), body: {} };
    const { data } = await adapter.create({
      ...ctx,
      body: { input: { title: "Talk" } },
    });
    const source = Buffer.from("# Hello 🌍");
    const input = {
      file_name: "Talk.marp.md",
      deck_url: "data:text/markdown;base64," + source.toString("base64"),
    };
    await expect(
      adapter.upload({
        ...ctx,
        id: data.id,
        body: {
          version: data.version,
          input: { ...input, deck_url: "data:text/markdown;base64,IA==" },
        },
      }),
    ).rejects.toMatchObject({ failure: { code: "VALIDATION_FAILED" } });
    const uploaded = await adapter.upload({
      ...ctx,
      id: data.id,
      body: { version: data.version, input },
    });
    expect(uploaded.data.payload).toMatchObject({
      format: "marp",
      file_size: source.length,
    });
    const list = await adapter.list({
      ...ctx,
      query: new URLSearchParams("format=marp"),
    });
    expect(list.data[0].payload).toMatchObject({ deck_url: "[inline upload]" });
    const downloaded = await adapter.download({ ...ctx, id: data.id });
    expect(downloaded.data).toMatchObject({
      content_type: "text/markdown",
      data: source.toString("base64"),
    });
  });

  it("manages bills, hierarchical folders, cycle prevention, and cascade unfiling", async () => {
    const bills = createBillsAdapter();
    const folders = createBillFoldersAdapter();

    const root = await folders.create({
      db,
      query: new URLSearchParams(),
      body: { input: { name: "Utilities" } },
    });
    const child = await folders.create({
      db,
      query: new URLSearchParams(),
      body: { input: { name: "Power", parent_id: root.data.id } },
    });

    await expect(
      folders.move({
        db,
        id: root.data.id,
        query: new URLSearchParams(),
        body: {
          version: root.data.version,
          input: { parent_id: child.data.id },
        },
      }),
    ).rejects.toThrow(/cycle/i);

    const bill = await bills.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "December Power Bill",
          bill_date: "2026-12-01",
          amount: 1450,
          folder_id: child.data.id,
        },
      },
    });
    expect((bill.data.payload as any).folder_id).toBe(child.data.id);

    await folders.delete({
      db,
      id: root.data.id,
      query: new URLSearchParams(),
      body: { version: root.data.version },
    });
    const refreshed = await bills.get({
      db,
      id: bill.data.id,
      query: new URLSearchParams(),
      body: null,
    });
    expect((refreshed.data.payload as any).folder_id).toBeUndefined();
  });

  it("manages warranty items, linked bill resolution, edit locks when archived, and archive/unarchive", async () => {
    const bills = createBillsAdapter();
    const bill = await bills.create({
      db,
      query: new URLSearchParams(),
      body: { input: { name: "MacBook Invoice", bill_date: "2026-11-01" } },
    });

    const adapter = createWarrantyAdapter();
    const coverageId = "11111111-1111-4111-8111-111111111111";
    const serviceId = "22222222-2222-4222-8222-222222222222";
    const item = await adapter.create({
      db,
      query: new URLSearchParams(),
      body: {
        input: {
          name: "MacBook Pro",
          brand: "Apple",
          category: "computer",
          currency: "USD",
          ownership_status: "sold",
          notes: "AppleCare+ coverage transfer receipt",
          coverages: [{ id: coverageId, label: "AppleCare+" }],
          service_history: [
            { id: serviceId, date: "2026-10-01", description: "Battery check" },
          ],
          linked_bill_ids: [bill.data.id],
        },
      },
    });
    expect((item.data.payload as any).revision).toBe(1);
    expect((item.data.payload as any).linked_bills[0].name_snapshot).toBe(
      "MacBook Invoice",
    );

    await expect(
      adapter.update({
        db,
        id: item.data.id,
        query: new URLSearchParams(),
        body: { version: item.data.version, input: {} },
      }),
    ).rejects.toThrow(/validation/i);

    const updated = await adapter.update({
      db,
      id: item.data.id,
      query: new URLSearchParams(),
      body: { version: item.data.version, input: { location: "Office" } },
    });
    expect((updated.data.payload as any).location).toBe("Office");
    expect((updated.data.payload as any).category).toBe("computer");
    expect((updated.data.payload as any).currency).toBe("USD");
    expect((updated.data.payload as any).ownership_status).toBe("sold");
    expect((updated.data.payload as any).coverages).toHaveLength(1);
    expect((updated.data.payload as any).service_history).toHaveLength(1);
    expect((updated.data.payload as any).linked_bills).toHaveLength(1);
    expect((updated.data.payload as any).revision).toBe(2);

    const activeByNote = await adapter.list({
      db,
      query: new URLSearchParams({
        archived: "false",
        category: "computer",
        ownership: "sold",
        search: "transfer receipt",
      }),
    });
    expect(activeByNote.data).toHaveLength(1);
    expect(activeByNote.data[0]?.id).toBe(item.data.id);

    const archived = await adapter.archive({
      db,
      id: item.data.id,
      query: new URLSearchParams(),
      body: { version: updated.data.version },
    });
    expect((archived.data.payload as any).archived).toBe(true);
    expect((archived.data.payload as any).revision).toBe(3);

    const excludedActive = await adapter.list({
      db,
      query: new URLSearchParams({ archived: "false" }),
    });
    expect(excludedActive.data).toHaveLength(0);

    const includedArchived = await adapter.list({
      db,
      query: new URLSearchParams({
        archived: "true",
        search: "applecare+",
      }),
    });
    expect(includedArchived.data).toHaveLength(1);
    expect(includedArchived.data[0]?.id).toBe(item.data.id);

    await expect(
      adapter.update({
        db,
        id: item.data.id,
        query: new URLSearchParams(),
        body: { version: archived.data.version, input: { location: "Home" } },
      }),
    ).rejects.toThrow(/Restore/i);

    const restored = await adapter.unarchive({
      db,
      id: item.data.id,
      query: new URLSearchParams(),
      body: { version: archived.data.version },
    });
    expect((restored.data.payload as any).archived).toBe(false);
    expect((restored.data.payload as any).revision).toBe(4);
  });
});
