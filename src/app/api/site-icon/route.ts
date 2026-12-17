import { getDb } from "@/lib/mongodb";
import type { SystemConfig } from "@/lib/types";

export async function GET() {
  const db = await getDb();
  const config = await db
    .collection<SystemConfig>("system")
    .findOne({ _id: "global" }, { projection: { site_icon: 1 } });
  const match = config?.site_icon?.match(
    /^data:(image\/(?:png|jpeg|webp|gif|x-icon|vnd\.microsoft\.icon));base64,([a-zA-Z0-9+/=]+)$/i,
  );
  if (!match) return new Response(null, { status: 404 });
  return new Response(Buffer.from(match[2], "base64"), {
    headers: {
      "Content-Type": match[1],
      "Cache-Control": "public, max-age=0, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
