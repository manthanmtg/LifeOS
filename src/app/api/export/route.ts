import { serializeBackup } from "@/lib/backups/export";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { ApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const db = await getDb();
    const { json, exported_at: exportedAt } = await serializeBackup(db, true);
    return new NextResponse(json, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="lifeos-backup-${exportedAt.split("T")[0]}.json"`,
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/export failed:", err);
    return ApiError("Export failed", 500);
  }
}
