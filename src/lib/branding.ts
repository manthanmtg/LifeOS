import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/mongodb";
import type { SystemConfig } from "@/lib/types";

// React shares this read between the layout and metadata for one render.
export const getBranding = cache(async () => {
  const db = await getDb();
  return db.collection<SystemConfig>("system").findOne(
    { _id: "global" },
    {
      projection: {
        site_title: 1,
        site_icon: 1,
        active_theme: 1,
        color_mode: 1,
      },
    },
  );
});
