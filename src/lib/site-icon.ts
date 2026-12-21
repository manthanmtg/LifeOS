import { createHash } from "node:crypto";
import { embeddedIcon } from "./site-icon-format";

/** One cache key for the manifest, page metadata and admin settings. */
export function siteIconUrl(icon: string): string {
  if (!embeddedIcon.test(icon)) return icon;
  const version = createHash("sha256").update(icon).digest("hex").slice(0, 24);
  return `/api/site-icon?v=${version}`;
}
