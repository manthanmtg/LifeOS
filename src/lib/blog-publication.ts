export const PUBLIC_BLOG_STATUS = "published";
export const publicBlogFilter = {
  module_type: "blog_post",
  is_public: true,
  "payload.status": PUBLIC_BLOG_STATUS,
} as const;

export function isPublicBlog(record: {
  module_type: string;
  is_public: boolean;
  payload: unknown;
}): boolean {
  const payload = record.payload as { status?: unknown } | null;
  return (
    record.module_type === "blog_post" &&
    record.is_public === true &&
    payload?.status === PUBLIC_BLOG_STATUS
  );
}

/** Preserve the original publication date, stamping only the first publication. */
export function normalizeBlogPublication(
  payload: Record<string, unknown>,
  previous?: Record<string, unknown>,
): Record<string, unknown> {
  const result = { ...payload };
  if (
    result.published_at === undefined &&
    previous?.published_at !== undefined
  ) {
    result.published_at = previous.published_at;
  }
  if (result.status === "published" && !result.published_at) {
    result.published_at = new Date().toISOString();
  }
  return result;
}

export const blogSlugIndexOptions = {
  name: "blog_slug_unique",
  unique: true,
  partialFilterExpression: {
    module_type: "blog_post",
    "payload.slug": { $type: "string" },
  },
} as const;

export function isBlogSlugConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const value = error as {
    code?: number;
    keyPattern?: Record<string, unknown>;
    message?: string;
  };
  return (
    value.code === 11000 &&
    (Boolean(value.keyPattern?.["payload.slug"]) ||
      Boolean(value.message?.includes("blog_slug_unique")))
  );
}
