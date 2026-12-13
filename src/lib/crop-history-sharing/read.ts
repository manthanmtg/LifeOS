import "server-only";
import { createHash } from "node:crypto";
import { AsyncResource } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import { getDb } from "@/lib/mongodb";
import {
  selectPeriods,
  type ReaderQuery,
  type ReportMode,
} from "@/modules/crop-history/lib/saved-periods";
import {
  sharedPeriod,
  type Report,
} from "@/modules/crop-history/lib/shared-view";
import type { PeriodData } from "@/modules/crop-history/lib/period-data";
import { authorize, restoring, sharingEnabled } from "./state";

type Row = {
  payload: PeriodData & { crop_id: string; schedule_period: string };
};
type Scope = NonNullable<Awaited<ReturnType<typeof authorize>>>;

// Construct only the configured cells. Treat even dotted IDs as literal keys.
function projection(
  { areas, includeNotes }: Scope,
  crop: Scope["crops"][number],
) {
  const pick = (input: unknown, id: string) => ({
    $getField: { field: { $literal: id }, input },
  });
  const cells = (input: unknown, fields: { id: string }[]) => ({
    $arrayToObject: [
      fields.map(({ id }) => ({
        k: { $literal: id },
        v: { $ifNull: [pick(input, id), null] },
      })),
    ],
  });
  return {
    _id: 0,
    "payload.crop_id": 1,
    "payload.schedule_period": 1,
    "payload.source_data": {
      $arrayToObject: [
        areas.map(({ id }) => ({
          k: { $literal: id },
          v: cells(pick("$payload.source_data", id), crop.sourceFields),
        })),
      ],
    },
    "payload.summary_data": cells("$payload.summary_data", crop.summaryFields),
    ...(includeNotes ? { "payload.notes": 1 } : {}),
  };
}

// Development RSC traces can serialize intermediate awaited Mongo results.
// Give React just the final, allowlisted report promise.
export function readReport(
  token: string,
  mode: ReportMode,
  query: ReaderQuery,
) {
  if (process.env.NODE_ENV !== "development")
    return loadReport(token, mode, query);
  return new Promise<Report | null | "error">((resolve, reject) => {
    loadReport(token, mode, query).then(
      AsyncResource.bind(resolve),
      AsyncResource.bind(reject),
    );
  });
}

async function loadReport(
  token: string,
  mode: ReportMode,
  query: ReaderQuery,
): Promise<Report | null | "error"> {
  if (!sharingEnabled() || !/^[\w-]{43}$/.test(token)) return null;
  try {
    const db = await getDb();
    const scope = await authorize(db, token);
    if (!scope) return null;
    const { crops, areas, includeNotes } = scope;
    const content = db.collection<Row>("content");
    // Read only indexed keys across crops. Fetch payloads for one visible window.
    const keys = await content
      .find(
        {
          module_type: "crop_history",
          "payload.crop_id": { $in: crops.map((c) => c.id) },
        },
        {
          projection: {
            _id: 0,
            "payload.crop_id": 1,
            "payload.schedule_period": 1,
          },
        },
      )
      .toArray();
    const seasons = new Map<string, string[]>();
    for (const { payload } of keys) {
      const labels = seasons.get(payload.crop_id) ?? [];
      labels.push(payload.schedule_period);
      seasons.set(payload.crop_id, labels);
    }
    const choices = crops.map(({ id, name }) => ({
      name,
      key: createHash("sha256")
        .update(token + "." + id)
        .digest("base64url")
        .slice(0, 16),
      count: seasons.get(id)?.length ?? 0,
    }));
    const requested = choices.find((c) => c.key === query.crop);
    const choice = requested ?? choices.find((c) => c.count > 0) ?? choices[0];
    const crop = crops[choices.indexOf(choice)];
    if (!crop) {
      if (
        !isDeepStrictEqual(scope, await authorize(db, token)) ||
        (await restoring(db))
      )
        return null;
      return {
        name: "",
        choices,
        periods: [],
        labels: [],
        missing: false,
        chronological: false,
      };
    }
    const filter = { module_type: "crop_history", "payload.crop_id": crop.id };
    const labels = seasons.get(crop.id) ?? [];
    if (
      labels.some((p) => typeof p !== "string" || !p.trim() || p.length > 100)
    )
      throw new Error("Invalid season");
    const { selected, ...selection } = selectPeriods(
      crop,
      labels,
      mode,
      query.crop && !requested ? {} : query,
    );
    const rows = selected.length
      ? await content
          .find(
            { ...filter, "payload.schedule_period": { $in: selected } },
            { projection: projection(scope, crop) },
          )
          .limit(selected.length + 1)
          .toArray()
      : [];
    const current = await authorize(db, token);
    if (!isDeepStrictEqual(scope, current) || (await restoring(db)))
      return null;
    if (rows.length !== selected.length)
      throw new Error("Period count mismatch");
    const periods = selected.map((label) => {
      const data = rows.find(
        (r) => r.payload?.schedule_period === label,
      )?.payload;
      if (
        !data ||
        data.crop_id !== crop.id ||
        (data.notes !== undefined && typeof data.notes !== "string")
      )
        throw new Error("Invalid period");
      return sharedPeriod(crop, areas, label, data, includeNotes);
    });
    return {
      name: crop.name,
      periods,
      ...selection,
      choices,
      cropKey: choice?.key,
    };
  } catch {
    console.error("[crop-history] SHARE_READ_FAILED");
    return "error";
  }
}
