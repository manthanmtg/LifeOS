import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { ApiError, ApiSuccess } from "@/lib/api-response";
import { FITNESS_BCA, FITNESS_WEIGH_IN } from "@/modules/fitness/model";
import {
  sortWeightHistory,
  type WeightReading,
} from "@/modules/fitness/history";

type ReadingFields = {
  id?: string;
  date?: string;
  weight_kg?: number;
  height_cm?: number;
  notes?: string;
};

export async function GET() {
  try {
    const token = (await cookies()).get("lifeos_token")?.value;
    if (!token || !(await verifyToken(token))) {
      return ApiError("Unauthorized", 401);
    }

    const content = (await getDb()).collection("content");
    const [profile, fitness] = await Promise.all([
      content.findOne(
        { module_type: "health_profile", "payload.type": "self" },
        {
          sort: { created_at: 1, _id: 1 },
          projection: { "payload.measurements": 1 },
        },
      ),
      content
        .find(
          { module_type: { $in: [FITNESS_WEIGH_IN, FITNESS_BCA] } },
          {
            projection: {
              module_type: 1,
              created_at: 1,
              "payload.date": 1,
              "payload.weight_kg": 1,
              "payload.height_cm": 1,
              "payload.notes": 1,
            },
          },
        )
        .toArray(),
    ]);
    const readings: WeightReading[] = [];
    function add(
      value: ReadingFields | null | undefined,
      id: string,
      source: WeightReading["source"],
      recordedAt?: string,
    ) {
      if (
        typeof value?.date !== "string" ||
        typeof value.weight_kg !== "number" ||
        !Number.isFinite(value.weight_kg) ||
        value.weight_kg <= 0
      )
        return;
      readings.push({
        id,
        date: value.date.slice(0, 10),
        weight_kg: value.weight_kg,
        height_cm: value.height_cm,
        notes: value.notes,
        source,
        recorded_at: recordedAt,
      });
    }

    const existing = profile?.payload?.measurements;
    if (Array.isArray(existing)) {
      for (const reading of existing as ReadingFields[]) {
        if (reading?.id) add(reading, reading.id, "health", reading.date);
      }
    }
    for (const record of fitness) {
      add(
        record.payload,
        String(record._id),
        record.module_type === FITNESS_BCA ? "bca" : "weigh_in",
        record.created_at,
      );
    }

    return ApiSuccess({
      profile_id: profile ? String(profile._id) : null,
      readings: sortWeightHistory(readings),
    });
  } catch {
    return ApiError("Unable to load weight history", 500);
  }
}
