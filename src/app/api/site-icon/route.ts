import { embeddedIcon } from "@/lib/site-icon-format";
import { siteIconUrl } from "@/lib/site-icon";
import { getDb } from "@/lib/mongodb";
import type { SystemConfig } from "@/lib/types";

export async function GET(request: Request) {
  const db = await getDb();
  const config = await db
    .collection<SystemConfig>("system")
    .findOne({ _id: "global" }, { projection: { site_icon: 1 } });
  const icon = config?.site_icon;
  const match = icon?.match(embeddedIcon);
  if (!icon || !match) return new Response(null, { status: 404 });
  const versioned =
    "/api/site-icon" + new URL(request.url).search === siteIconUrl(icon);
  return new Response(Buffer.from(match[2], "base64"), {
    headers: {
      "Content-Type": match[1],
      "Cache-Control": versioned
        ? "public, max-age=31536000, immutable"
        : "public, max-age=0, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
