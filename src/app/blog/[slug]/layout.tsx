import type { Metadata } from "next";
import { getPublishedBlogPost, getPublicSiteData } from "@/lib/public-data";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [{ post }, site] = await Promise.all([
    getPublishedBlogPost(slug),
    getPublicSiteData(),
  ]);
  if (!post) return { robots: { index: false, follow: false } };
  const title = `${post.payload.title} | Blog | ${site.userName}`;
  const description =
    post.payload.seo_description || post.payload.excerpt || undefined;
  const cover = post.payload.cover_image_url;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      images:
        cover && /^https?:\/\//i.test(cover) ? [{ url: cover }] : undefined,
    },
  };
}
export default function BlogPostLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
