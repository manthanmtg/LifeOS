import {
  stripSharing,
  withRestoreGuard,
  ShareError,
} from "@/lib/crop-history-sharing/state";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { MAX_ARCHIVE_JSON } from "@/lib/backups/export";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/mongodb";
import { ApiSuccess, ApiError } from "@/lib/api-response";

import { prepareRestore } from "@/lib/backups/prepare";
import type { SystemConfig } from "@/lib/types";
export async function POST(req: NextRequest) {
  try {
    let body: unknown;
    if (req.headers.get("content-type")?.split(";")[0] === "application/gzip") {
      try {
        const archive = await req.arrayBuffer();
        const json = await promisify(gunzip)(new Uint8Array(archive), {
          maxOutputLength: MAX_ARCHIVE_JSON,
        });
        body = JSON.parse(json.toString("utf8"));
      } catch {
        return ApiError(
          "Invalid gzip backup or expanded JSON exceeds 128 MiB.",
          400,
        );
      }
    } else body = await req.json().catch(() => null);
    const prepared = prepareRestore(body);
    if (prepared instanceof Response) return prepared;
    const { contentDocs, system, metrics } = prepared;
    const db = await getDb();
    const results: Record<string, number> = {};

    if (system || contentDocs)
      await withRestoreGuard(db, async () => {
        // Restore system collection
        if (system && Array.isArray(system)) {
          const local = await db.collection<SystemConfig>("system").findOne(
            { _id: "global" },
            {
              projection: {
                notificationEncryptionKey: 1,
                "bingeSettings.tmdb_api_key": 1,
              },
            },
          );
          const tmdb = (
            local?.bingeSettings as { tmdb_api_key?: string } | undefined
          )?.tmdb_api_key;
          await db.collection("system").deleteMany({});
          if (system.length > 0) {
            const docs = system.map((d: Record<string, unknown>) => {
              const { _id, ...rest } = stripSharing(d);
              // Credentials belong to this installation, even for legacy JSON imports.
              delete rest.notificationEncryptionKey;
              const binge = {
                ...(rest.bingeSettings as Record<string, unknown> | undefined),
              };
              delete binge.tmdb_api_key;
              if (!_id || _id === "global") {
                if (local?.notificationEncryptionKey)
                  rest.notificationEncryptionKey =
                    local.notificationEncryptionKey;
                if (tmdb) binge.tmdb_api_key = tmdb;
              }
              if (rest.bingeSettings || Object.keys(binge).length)
                rest.bingeSettings = binge;
              return { _id: String(_id || "global"), ...rest };
            });
            await db.collection<{ _id: string }>("system").insertMany(docs);
          }
          results.system = system.length;
        }

        // Restore content collection
        if (contentDocs) {
          await db.collection("content").deleteMany({});
          if (contentDocs.length > 0) {
            await db.collection("content").insertMany(contentDocs);
          }
          results.content = contentDocs.length;
        }
      });
    // Restore metrics collection
    if (metrics && Array.isArray(metrics)) {
      await db.collection("metrics").deleteMany({});
      if (metrics.length > 0) {
        await db.collection("metrics").insertMany(metrics);
      }
      results.metrics = metrics.length;
    }

    return ApiSuccess({ success: true, restored: results });
  } catch (e: unknown) {
    if (e instanceof ShareError) return ApiError(e.message, e.status);
    console.error("POST /api/import failed");
    return ApiError("Import failed", 500);
  }
}
