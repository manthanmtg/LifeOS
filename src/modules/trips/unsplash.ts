// Accept photo pages copied from the address bar as well as direct images.
// Construct the request from a known host and a photo ID, never an arbitrary URL.
export function unsplashImage(value: string): string | null {
  const text = value.trim();
  if (text.length > 2048 || !/^https:\/\//i.test(text) || /[\s\\]/.test(text))
    return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.username || url.password || url.port) return null;
  if (url.hostname === "unsplash.com" || url.hostname === "www.unsplash.com") {
    const page = url.pathname.match(
      /^\/(?:[a-z]{2}\/)?photos\/(?:[^/]+-)?([\w-]{11})\/?$/,
    );
    return page
      ? `https://unsplash.com/photos/${page[1]}/download?w=1600`
      : null;
  }
  if (
    url.hostname !== "images.unsplash.com" ||
    !/^\/(?:photo-[\w-]+|[\w-]+\.jpe?g)$/.test(url.pathname)
  )
    return null;
  url.hash = "";
  const width = Number(url.searchParams.get("w"));
  if (!(width > 0 && width <= 2400)) url.searchParams.set("w", "1600");
  return url.href;
}
