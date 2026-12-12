import type { Metadata } from "next";
import { getPublishedBlogPost, getBlogSiteTitle } from "@/lib/public-data";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [{ post }, siteTitle] = await Promise.all([
    getPublishedBlogPost(slug),
    getBlogSiteTitle(),
  ]);
  if (!post) return { robots: { index: false, follow: false } };
  const title = `${post.payload.title} | Blog | ${siteTitle}`;
  const description =
    post.payload.seo_description || post.payload.excerpt || undefined;
  const cover = post.payload.cover_image_url;
  return {
    title: { absolute: title },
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
