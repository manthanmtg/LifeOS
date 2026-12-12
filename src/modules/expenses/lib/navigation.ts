export function updateExpenseQuery(
  updates: Record<string, string | null>,
  replace = false,
) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(updates)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  if (url.href === window.location.href) return;

  if (replace) window.history.replaceState(null, "", url);
  else window.history.pushState(null, "", url);
}
