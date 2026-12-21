import { stripSharing } from "@/lib/crop-history-sharing/state";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { ApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const db = await getDb();
    const [system, content, metrics] = await Promise.all([
      db.collection("system").find({}).toArray(),
      db
        .collection("content")
        .find({}, { projection: { noteShare: 0 } })
        .toArray(),
      db.collection("metrics").find({}).toArray(),
    ]);

    const exportedAt = new Date().toISOString();
    const backup = {
      version: "1.0",
      exported_at: exportedAt,
      data: { system: system.map(stripSharing), content, metrics },
    };

    return new NextResponse(JSON.stringify(backup, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="lifeos-backup-${exportedAt.split("T")[0]}.json"`,
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/export failed:", err);
    return ApiError("Export failed", 500);
  }
}
