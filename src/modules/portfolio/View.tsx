import PublicHeader from "@/components/shell/PublicHeader";
import PublicFooter from "@/components/shell/PublicFooter";
import { getPublicSiteData, type PublicSiteData } from "@/lib/public-data";
import { normalize, sections } from "./engine/content";
import { renderTheme } from "./engine/render";
import { published } from "./engine/store";

import Recovery from "./engine/Recovery";
import { initial } from "./engine/state";

async function recoverAction() {
  "use server";
  const [site, appearance] = await Promise.all([
    getPublicSiteData(),
    published(),
  ]);
  if (!site.profile) return <p role="alert">Portfolio unavailable.</p>;
  return renderTheme(
    normalize(site.profile, sections, site.resumeAvailable, site.publicModules),
    { ...initial(), order: appearance.order },
  );
}

export default async function PortfolioView({
  site,
}: {
  site: PublicSiteData;
}) {
  if (!site.profile)
    return (
      <div className="flex min-h-dvh flex-col">
        <PublicHeader
          initialUserName={site.userName}
          publicModules={site.publicModules}
        />
        <main className="flex flex-1 items-center justify-center">
          <h1 className="text-2xl font-semibold">Portfolio coming soon</h1>
        </main>
        <PublicFooter />
      </div>
    );
  return (
    <Recovery recoverAction={recoverAction}>
      {await renderTheme(
        normalize(
          site.profile,
          sections,
          site.resumeAvailable,
          site.publicModules,
        ),
        await published(),
      )}
    </Recovery>
  );
}
