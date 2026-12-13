import PortfolioView from "@/modules/portfolio/View";
import { getPublicSiteData } from "@/lib/public-data";
export async function generateMetadata() {
  const { profile } = await getPublicSiteData();
  if (!profile) return {};
  const title = profile.hero_title;
  const description = profile.sub_headline || profile.bio?.slice(0, 160);
  return {
    title,
    description,
    openGraph: { title, description, type: "profile" as const },
  };
}
export default async function Home() {
  return <PortfolioView site={await getPublicSiteData()} />;
}
