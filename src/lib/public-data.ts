import "server-only";
import {
  boardProjection,
  compactBoard,
  type Board,
} from "@/modules/whiteboard/library";

import { cache } from "react";
import { moduleRegistry } from "@/registry";
import { publicBlogFilter, PUBLIC_BLOG_STATUS } from "@/lib/blog-publication";
import { getDb } from "@/lib/mongodb";
import type { SystemConfig } from "@/lib/types";
import type { SocialLink } from "@/components/shell/footer-links";
import type { PortfolioProfile } from "@/modules/portfolio/engine/content";
import type { BlogPost } from "@/modules/blog/types";

export interface PublicModuleLink {
  slug: string;
  name: string;
}

type PublicSystemConfig = Pick<SystemConfig, "moduleRegistry" | "moduleOrder">;

export interface PublicSiteData {
  userName: string;
  publicModules: PublicModuleLink[];
  socialLinks: SocialLink[];
  profile: PortfolioProfile | null;
  resumeAvailable: boolean;
}

interface RawBlogDoc {
  _id: unknown;
  created_at?: string;
  updated_at?: string;
  payload?: {
    title?: string;
    slug?: string;
    content?: string;
    status?: string;
    published_at?: string;
    tags?: string[];
    estimated_reading_time?: number;
    seo_description?: string;
    excerpt?: string;
    cover_image_alt?: string;
    cover_image_url?: string;
  };
}

export function getPublicModuleLinks(
  config: Partial<PublicSystemConfig> | null | undefined,
): PublicModuleLink[] {
  const visibility = config?.moduleRegistry || {};
  const order = config?.moduleOrder || [];
  const orderIndex = new Map(order.map((slug, index) => [slug, index]));

  return Object.entries(moduleRegistry)
    .filter(([slug, module]) => {
      if (module.adminOnly) return false;
      const setting = visibility[slug];
      return setting
        ? setting.enabled && setting.isPublic
        : module.defaultPublic;
    })
    .sort(([slugA], [slugB]) => {
      const indexA = orderIndex.get(slugA);
      const indexB = orderIndex.get(slugB);
      if (indexA === undefined && indexB === undefined) return 0;
      if (indexA === undefined) return 1;
      if (indexB === undefined) return -1;
      return indexA - indexB;
    })
    .map(([slug, module]) => ({ slug, name: module.name }));
}

export function serializePublicContent(
  document: Record<string, unknown>,
): Record<string, unknown> {
  const serialized = JSON.parse(JSON.stringify(document)) as Record<
    string,
    unknown
  >;
  serialized._id = String(document._id ?? "");
  return serialized;
}

export function toBlogPost(doc: RawBlogDoc): BlogPost {
  const status = doc.payload?.status;
  return {
    _id: String(doc._id),
    payload: {
      title: doc.payload?.title || "",
      slug: doc.payload?.slug || "",
      content: doc.payload?.content || "",
      status:
        status === "published" || status === "archived" ? status : "draft",
      published_at: doc.payload?.published_at,
      tags: Array.isArray(doc.payload?.tags) ? doc.payload.tags : [],
      estimated_reading_time: doc.payload?.estimated_reading_time,
      seo_description: doc.payload?.seo_description,
      excerpt: doc.payload?.excerpt || "",
      cover_image_alt: doc.payload?.cover_image_alt || "",
      cover_image_url: doc.payload?.cover_image_url,
    },
    created_at: doc.created_at || new Date(0).toISOString(),
    updated_at: doc.updated_at,
  };
}

async function loadPublicSiteData(): Promise<PublicSiteData> {
  const fallback: PublicSiteData = {
    userName: "Life OS",
    publicModules: getPublicModuleLinks(null),
    socialLinks: [],
    profile: null,
    resumeAvailable: false,
  };

  try {
    const db = await getDb();
    const [system, profileDocument, resumeDocument] = await Promise.all([
      db.collection<SystemConfig>("system").findOne({ _id: "global" }),
      db.collection("content").findOne({
        module_type: "portfolio_profile",
        is_public: true,
      }),
      db.collection("content").findOne(
        {
          module_type: "portfolio_resume",
          is_public: true,
          "payload.is_active": true,
        },
        { projection: { _id: 1 } },
      ),
    ]);

    const profile = profileDocument?.payload
      ? (JSON.parse(
          JSON.stringify(profileDocument.payload),
        ) as PortfolioProfile)
      : null;
    const socialLinks = Array.isArray(profile?.social_links)
      ? profile.social_links.filter(
          (link): link is SocialLink =>
            typeof link?.platform === "string" && typeof link?.url === "string",
        )
      : [];

    return {
      userName: profile?.full_name?.trim() || "Life OS",
      publicModules: getPublicModuleLinks(
        system as Partial<PublicSystemConfig> | null,
      ),
      socialLinks,
      profile,
      resumeAvailable: Boolean(resumeDocument),
    };
  } catch (error) {
    console.error("Failed to load public site data", error);
    return fallback;
  }
}

export const getPublicSiteData = cache(loadPublicSiteData);

async function loadPublicContent(contentType: string) {
  try {
    const db = await getDb();
    const documents = await db
      .collection("content")
      .find(
        {
          module_type: contentType,
          is_public: true,
          ...(contentType === "blog_post"
            ? { "payload.status": PUBLIC_BLOG_STATUS }
            : {}),
        },
        contentType === "whiteboard_note"
          ? { projection: boardProjection }
          : contentType === "deck"
            ? { projection: { "payload.deck_url": 0 } }
            : {},
      )
      .sort({ created_at: -1 })
      .toArray();
    return documents.map((document) =>
      serializePublicContent(
        (contentType === "whiteboard_note"
          ? compactBoard(document as unknown as Board)
          : document) as unknown as Record<string, unknown>,
      ),
    );
  } catch (error) {
    console.error(`Failed to load public ${contentType} content`, error);
    if (contentType === "blog_post")
      throw new Error("Blog content is temporarily unavailable.");
    return [];
  }
}

export const getPublicContent = cache(loadPublicContent);

async function loadPublishedBlogPost(slug: string) {
  const db = await getDb();
  const document = await db.collection("content").findOne({
    ...publicBlogFilter,
    "payload.slug": slug,
  });
  if (!document) return { post: null, relatedPosts: [] as BlogPost[] };
  const post = toBlogPost(document as RawBlogDoc);
  const related = await db
    .collection("content")
    .find(
      {
        ...publicBlogFilter,
        "payload.slug": { $ne: slug },
      },
      {
        projection: {
          created_at: 1,
          "payload.title": 1,
          "payload.slug": 1,
          "payload.status": 1,
          "payload.published_at": 1,
          "payload.tags": 1,
          "payload.seo_description": 1,
          "payload.excerpt": 1,
        },
      },
    )
    .toArray();
  const tags = new Set(post.payload.tags.map((tag) => tag.toLowerCase()));
  const relatedPosts = related
    .map((item) => toBlogPost(item as RawBlogDoc))
    .sort((a, b) => {
      const shared = (item: BlogPost) =>
        item.payload.tags.filter((tag) => tags.has(tag.toLowerCase())).length;
      return (
        shared(b) - shared(a) ||
        Date.parse(b.payload.published_at || b.created_at) -
          Date.parse(a.payload.published_at || a.created_at) ||
        b._id.localeCompare(a._id)
      );
    })
    .slice(0, 3);
  return { post, relatedPosts };
}

export const getPublishedBlogPost = cache(loadPublishedBlogPost);

export async function getBlogArchive(
  query: string,
  tag: string,
  requestedPage: number,
) {
  const {
    estimateReadingTime,
    getExcerpt,
    getUniqueBlogTags,
    sortPostsByNewest,
  } = await import("@/modules/blog/utils");
  const db = await getDb();
  const documents = await db
    .collection("content")
    .find(
      {
        ...publicBlogFilter,
      },
      {
        projection: {
          created_at: 1,
          updated_at: 1,
          "payload.title": 1,
          "payload.slug": 1,
          "payload.status": 1,
          "payload.published_at": 1,
          "payload.tags": 1,
          "payload.content": 1,
          "payload.excerpt": 1,
          "payload.seo_description": 1,
          "payload.cover_image_url": 1,
          "payload.cover_image_alt": 1,
          "payload.estimated_reading_time": 1,
        },
      },
    )
    .toArray();
  const records = sortPostsByNewest(
    documents.map((document) => toBlogPost(document as RawBlogDoc)),
  );
  const topics = getUniqueBlogTags(records);
  const excerptFor = (payload: BlogPost["payload"]) =>
    payload.excerpt ||
    payload.seo_description ||
    getExcerpt(payload.content.slice(0, 10000));
  const needle = query.toLowerCase();
  const filtered = records.filter(
    ({ payload }) =>
      (!tag ||
        payload.tags.some(
          (item) => item.toLowerCase() === tag.toLowerCase(),
        )) &&
      (!needle ||
        [payload.title, excerptFor(payload), ...payload.tags].some((item) =>
          item?.toLowerCase().includes(needle),
        )),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / 12));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const posts = filtered.slice((page - 1) * 12, page * 12).map((post) => ({
    ...post,
    payload: {
      ...post.payload,
      excerpt: excerptFor(post.payload),
      estimated_reading_time:
        post.payload.estimated_reading_time ||
        estimateReadingTime(post.payload.content),
      content: "",
    },
  }));
  return { posts, topics, page, totalPages };
}

/** Configured site title for Blog metadata. */
export const getBlogSiteTitle = cache(async () => {
  const db = await getDb();
  const config = await db
    .collection<SystemConfig>("system")
    .findOne({ _id: "global" }, { projection: { site_title: 1 } });
  return config?.site_title?.trim() || "Life OS";
});
