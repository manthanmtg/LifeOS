import { notFound } from "next/navigation";
import PublicHeader from "@/components/shell/PublicHeader";
import PublicFooter from "@/components/shell/PublicFooter";
import PostReader from "@/modules/blog/PostReader";
import { getPublishedBlogPost, getPublicSiteData } from "@/lib/public-data";

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const slug = (await params).slug;
  const [site, { post, relatedPosts }] = await Promise.all([
    getPublicSiteData(),
    getPublishedBlogPost(slug),
  ]);

  if (!post) notFound();

  return (
    <div id="top" className="min-h-dvh flex flex-col">
      <PublicHeader
        initialUserName={site.userName}
        publicModules={site.publicModules}
      />
      <PostReader
        author={site.userName}
        post={post}
        relatedPosts={relatedPosts}
      />
      <PublicFooter socialLinks={site.socialLinks} />
    </div>
  );
}
