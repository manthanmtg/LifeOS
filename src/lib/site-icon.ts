/** Keep embedded images out of HTML and the web manifest. */
export function siteIconUrl(icon: string): string {
  return /^data:image\/(?:png|jpeg|webp|gif|x-icon|vnd\.microsoft\.icon);base64,/i.test(
    icon,
  )
    ? "/api/site-icon"
    : icon;
}
