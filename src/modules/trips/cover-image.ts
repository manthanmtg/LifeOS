export const MAX_COVER_URL_LENGTH = 8192;

// Shared by the editor, schema and renderer. Direct links are fetched by
// the browser, never by the server or Next's image optimizer.
export function coverImageUrl(value: string): string | null {
  const text = value.trim();
  if (
    text.length > MAX_COVER_URL_LENGTH ||
    !/^https?:\/\/[^/]/i.test(text) ||
    /[\s\\]/.test(text)
  )
    return null;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;

  // Also support photo pages copied from the Unsplash address bar.
  if (url.hostname === "unsplash.com" || url.hostname === "www.unsplash.com") {
    const page = url.pathname.match(
      /^\/(?:[a-z]{2}\/)?photos\/(?:[^/]+-)?([\w-]{11})\/?$/,
    );
    if (page) return `https://unsplash.com/photos/${page[1]}/download?w=1600`;
    if (url.pathname.startsWith("/s/")) return null;
  }
  // CDN URLs can be signed or extensionless. Keep the entire query intact.
  return text;
}
