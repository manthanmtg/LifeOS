import { createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import { cookies } from "next/headers";
import sharp from "sharp";
import { ApiError, ApiNotFound } from "@/lib/api-response";
import { verifyToken } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const token = (await cookies()).get("lifeos_token")?.value;
  if (!token || !(await verifyToken(token)))
    return ApiError("Unauthorized", 401);
  const { id } = await params;
  if (!ObjectId.isValid(id)) return ApiError("Invalid ID", 400);
  const size = new URL(request.url).searchParams.get("size") ?? "original";
  if (!["avatar", "cover", "original"].includes(size))
    return ApiError("Invalid photo size", 400);

  const db = await getDb();
  const profile = await db
    .collection("content")
    .findOne(
      { _id: new ObjectId(id), module_type: "health_profile" },
      { projection: { "payload.profile_pic": 1 } },
    );
  const photo = profile?.payload?.profile_pic;
  if (
    typeof photo?.data !== "string" ||
    !photo.data ||
    !/^image\/(png|jpeg|webp|gif|avif)$/i.test(photo.content_type)
  )
    return ApiNotFound();

  // Revalidate even on a cache hit so a signed-out browser cannot reuse photos.
  const digest = createHash("sha256")
    .update(size)
    .update(photo.content_type)
    .update(photo.data)
    .digest("hex");
  const headers = {
    "Cache-Control": "private, no-cache",
    Vary: "Cookie",
    ETag: `"${digest}"`,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  if (request.headers.get("if-none-match") === headers.ETag)
    return new Response(null, { status: 304, headers });
  const bytes = Buffer.from(photo.data, "base64");
  if (size === "original")
    return new Response(bytes, {
      headers: { ...headers, "Content-Type": photo.content_type },
    });

  try {
    // Preserve aspect ratio so the pet cover position still maps to the original.
    const side = size === "avatar" ? 192 : 768;
    const thumbnail = await sharp(bytes, { limitInputPixels: 32_000_000 })
      .rotate()
      .resize(side, side, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    return new Response(new Uint8Array(thumbnail), {
      headers: { ...headers, "Content-Type": "image/webp" },
    });
  } catch {
    return ApiError("Invalid profile photo", 422);
  }
}
