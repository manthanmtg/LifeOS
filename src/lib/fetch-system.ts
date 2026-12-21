// Shell components mount together, but a streamed module may hydrate after
// their response. Late readers can reuse that same read for up to five seconds.
let current:
  | {
      request: Promise<Response>;
      expires: number;
      path: string;
    }
  | undefined;

export function invalidateSystem() {
  current = undefined;
}

export function fetchSystem({ reuse = false } = {}): Promise<Response> {
  const path = window.location.pathname;
  if (
    !current ||
    current.path !== path ||
    (current.expires !== Infinity && (!reuse || Date.now() >= current.expires))
  ) {
    const request = fetch("/api/system");
    current = { request, path, expires: Infinity };
    void request.then(
      (response) => {
        if (current?.request !== request) return;
        if (response.ok === false) invalidateSystem();
        else current.expires = Date.now() + 5000;
      },
      () => {
        if (current?.request === request) invalidateSystem();
      },
    );
  }
  return current.request.then((response) =>
    typeof response.clone === "function" ? response.clone() : response,
  );
}
