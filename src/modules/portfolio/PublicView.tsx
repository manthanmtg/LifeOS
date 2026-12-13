import type { PortfolioProfile } from "./engine/content";
import PortfolioShowcase from "./PortfolioShowcase";
export default function PortfolioPublicView({
  items,
  resumeAvailable = false,
}: {
  items: Record<string, unknown>[];
  resumeAvailable?: boolean;
}) {
  const profile = items[0]?.payload as PortfolioProfile | undefined;
  return profile?.hero_title ? (
    <PortfolioShowcase profile={profile} resumeAvailable={resumeAvailable} />
  ) : (
    <h1>Portfolio coming soon</h1>
  );
}
