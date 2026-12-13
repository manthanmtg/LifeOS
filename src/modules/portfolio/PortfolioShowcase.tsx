import { normalize, sections, type PortfolioProfile } from "./engine/content";
import { compose } from "./engine/render";
import { initial } from "./engine/state";
import Signature from "./themes/signature/Layout";
export type { PortfolioProfile };
export default function PortfolioShowcase({
  profile,
  resumeAvailable = false,
}: {
  profile: PortfolioProfile;
  resumeAvailable?: boolean;
}) {
  return compose(
    Signature,
    normalize(profile, sections, resumeAvailable),
    initial(),
  );
}
