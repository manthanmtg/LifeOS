import { withModuleAnalytics } from "@/lib/metrics/server";
import { sections } from "@/modules/portfolio/engine/content";
import { MongoServerError } from "mongodb";
import { collection, key } from "@/modules/portfolio/engine/store";
import { themes } from "@/modules/portfolio/engine/registry";
import {
  changeSchema,
  readStudio,
  updateStudio,
} from "@/modules/portfolio/engine/state";
const conflict = () =>
  Response.json(
    {
      error:
        "Another editor changed the draft. Reload to review the latest settings.",
    },
    { status: 409 },
  );
const unavailable = () =>
  Response.json(
    { error: "Portfolio settings are temporarily unavailable." },
    { status: 503 },
  );
export async function GET() {
  try {
    const state = readStudio(await (await collection()).findOne({ _id: key }));
    return Response.json(
      { state, themes, sections },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return unavailable();
  }
}
async function handlePut(request: Request) {
  const change = changeSchema.safeParse(
    await request.json().catch(() => null),
  ).data;
  if (!change)
    return Response.json(
      { error: "Invalid theme or settings." },
      { status: 400 },
    );
  try {
    const db = await collection();
    const current = await db.findOne({ _id: key });
    const state = readStudio(current);
    if (state.revision !== change.revision) return conflict();
    const next = updateStudio(state, change);
    if (!current) await db.insertOne({ _id: key, ...next });
    else {
      const result = await db.updateOne(
        { _id: key, revision: change.revision },
        {
          $set:
            change.action === "save"
              ? {
                  draft: next.draft,
                  revision: next.revision,
                  [`saved.${next.draft.id}`]: next.draft,
                }
              : {
                  published: next.published,
                  history: next.history,
                  revision: next.revision,
                },
        },
      );
      if (!result.matchedCount) return conflict();
    }
    return Response.json({ state: next });
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000)
      return conflict();
    return unavailable();
  }
}

export const PUT = withModuleAnalytics("portfolio", "update_theme", handlePut);
