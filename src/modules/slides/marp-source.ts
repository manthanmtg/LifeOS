// Store editable UTF-8 Markdown in the same inline upload field as other decks.
export const markdownLimit = 10 * 1024 * 1024;

export function readMarkdown(url?: string): string {
  if (
    !url ||
    !/^data:(?:text\/(?:markdown|plain|x-markdown)|application\/octet-stream);base64,/i.test(
      url,
    )
  )
    return "";
  try {
    const binary = atob(url.slice(url.indexOf(",") + 1));
    if (binary.length > markdownLimit) return "";
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return source.includes("\0") ? "" : source;
  } catch {
    return "";
  }
}

export function markdownName(title: string) {
  return (title.trim().replace(/[/\\:*?"<>|]/g, "-") || "slides") + ".md";
}
