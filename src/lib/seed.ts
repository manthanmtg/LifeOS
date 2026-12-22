import { blogSlugIndexOptions } from "@/lib/blog-publication";
import "server-only";

import { getDb } from "./mongodb";
import { SystemConfig } from "./types";
import { moduleRegistry as appModules } from "../registry";
import { ensureNotificationIndexes } from "./notifications/repositories";

let initialization: Promise<void> | undefined;

export function ensureSystemConfig(): Promise<void> {
  if (!initialization) {
    initialization = initializeSystemConfig().catch((error) => {
      initialization = undefined;
      console.error("[Seed] Could not initialize system config:", error);
    });
  }
  return initialization;
}

async function initializeSystemConfig() {
  const db = await getDb();
  const systemColl = db.collection<SystemConfig>("system");

  const exists = await systemColl.findOne({ _id: "global" });

  if (!exists) {
    const defaultModuleRegistry: Record<
      string,
      { enabled: boolean; isPublic: boolean }
    > = {};

    if (appModules) {
      Object.entries(appModules).forEach(([key, mod]) => {
        defaultModuleRegistry[key] = {
          enabled: true,
          isPublic: (mod as { defaultPublic: boolean }).defaultPublic,
        };
      });
    }

    await systemColl.insertOne({
      _id: "global",
      site_title: "Life OS",
      active_theme: "one-dark",
      bio: "Welcome to my Life OS instance.",
      moduleRegistry: defaultModuleRegistry,
    });
    console.log("[Seed] Initialized global system configuration.");
  } else if (appModules) {
    // Backfill: add any new modules not yet in the DB
    const existingRegistry = exists.moduleRegistry || {};
    const updates: Record<string, { enabled: boolean; isPublic: boolean }> = {};
    Object.entries(appModules).forEach(([key, mod]) => {
      if (!existingRegistry[key]) {
        updates[key] = {
          enabled: true,
          isPublic: (mod as { defaultPublic: boolean }).defaultPublic,
        };
      }
    });
    if (Object.keys(updates).length > 0) {
      const merged = { ...existingRegistry, ...updates };
      await systemColl.updateOne(
        { _id: "global" },
        { $set: { moduleRegistry: merged } },
      );
      console.log(
        `[Seed] Backfilled ${Object.keys(updates).length} new module(s).`,
      );
    }
  }

  // Ensure indexes for query performance
  const contentColl = db.collection("content");
  const metricsColl = db.collection("metrics");
  await Promise.all([
    contentColl.createIndex({ module_type: 1 }),
    contentColl.createIndex({ created_at: -1 }),
    contentColl.createIndex({ module_type: 1, is_public: 1 }),
    contentColl.createIndex({
      module_type: 1,
      "payload.space_key": 1,
      "payload.date": -1,
    }),
    contentColl.createIndex({
      module_type: 1,
      "payload.space_key": 1,
      created_at: -1,
    }),
    contentColl.createIndex(
      { "payload.warranty_key": 1 },
      {
        unique: true,
        partialFilterExpression: { module_type: "warranty_item" },
      },
    ),
    contentColl.createIndex({
      module_type: 1,
      "payload.warranty_key": 1,
      created_at: -1,
    }),

    metricsColl.createIndex({ timestamp: -1, _id: -1 }),
    metricsColl.createIndex({ path: 1, timestamp: -1 }),

    contentColl.createIndex({
      module_type: 1,
      "payload.crop_id": 1,
      "payload.schedule_period": 1,
    }),
    ensureNotificationIndexes(db),
    contentColl.createIndex({ "payload.slug": 1 }, blogSlugIndexOptions),
    contentColl.createIndex({ "noteShare.tokenHash": 1 }, { sparse: true }),
  ]);
}
