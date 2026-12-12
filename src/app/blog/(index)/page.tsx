import PublicHeader from "@/components/shell/PublicHeader";
import PublicFooter from "@/components/shell/PublicFooter";
import BlogView from "@/modules/blog/View";
import {
  getBlogArchive,
  getBlogSiteTitle,
  getPublicSiteData,
} from "@/lib/public-data";

export async function generateMetadata() {
  const siteTitle = await getBlogSiteTitle();
  return {
    title: { absolute: `Writing | ${siteTitle}` },
    description: "Writing and essays.",
  };
}

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tag?: string; page?: string }>;
}) {
  const params = await searchParams;
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const tag =
    typeof params.tag === "string" ? params.tag.trim().slice(0, 50) : "";
  const requestedPage =
    typeof params.page === "string" && /^[1-9]\d*$/.test(params.page)
      ? Number(params.page)
      : 1;
  const [site, archive] = await Promise.all([
    getPublicSiteData(),
    getBlogArchive(
      query,
      tag,
      Number.isSafeInteger(requestedPage) ? requestedPage : 1,
    ),
  ]);

  return (
    <div className="min-h-dvh flex flex-col">
      <PublicHeader
        initialUserName={site.userName}
        publicModules={site.publicModules}
      />
      <main className="flex-1">
        <BlogView
          initialPosts={archive.posts}
          query={query}
          tag={tag}
          page={archive.page}
          totalPages={archive.totalPages}
          topics={archive.topics}
        />
      </main>
      <PublicFooter socialLinks={site.socialLinks} />
    </div>
  );
}
