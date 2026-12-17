// Share only concurrent reads. Later reads must observe settings changes.
let pending: Promise<Response> | undefined;

export function fetchSystem(): Promise<Response> {
  if (!pending) {
    const request = fetch("/api/system");
    pending = request;
    void request
      .finally(() => {
        if (pending === request) pending = undefined;
      })
      .catch(() => {});
  }
  return pending.then((response) =>
    typeof response.clone === "function" ? response.clone() : response,
  );
}
