type Entry = {
  url: string;
  init?: RequestInit;
  resolve: (response: Response) => void;
  reject: (reason: unknown) => void;
};

let queue: Entry[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

function abortError() {
  return new DOMException("The request was aborted", "AbortError");
}

async function flush() {
  timer = undefined;
  const entries = queue;
  queue = [];
  const active = entries.filter((entry) => {
    if (!entry.init?.signal?.aborted) return true;
    entry.reject(abortError());
    return false;
  });
  if (active.length === 0) return;
  if (active.length === 1) {
    const entry = active[0];
    fetch(entry.url, entry.init).then(entry.resolve, entry.reject);
    return;
  }
  try {
    const params = new URLSearchParams();
    for (const entry of active) {
      params.append("batch", entry.url.split("?")[1] || "");
    }
    const response = await fetch(`/api/widgets/summary?${params}`);
    if (!response.ok)
      throw new Error(`Summary batch failed: ${response.status}`);
    const payload = await response.json();
    if (!Array.isArray(payload.data) || payload.data.length !== active.length) {
      throw new Error("Invalid summary batch response");
    }
    active.forEach((entry, index) => {
      if (entry.init?.signal?.aborted) return entry.reject(abortError());
      const result = payload.data[index];
      entry.resolve(
        new Response(JSON.stringify(result.body), {
          status: result.status,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });
  } catch {
    // Keep individual widgets usable if batching is unavailable or fails.
    active.forEach((entry) => {
      if (entry.init?.signal?.aborted) entry.reject(abortError());
      else fetch(entry.url, entry.init).then(entry.resolve, entry.reject);
    });
  }
}

export function fetchWidgetSummary(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  if (
    /module_type=(trip|journal_entry|calendar_event|health_profile|maintenance_task|insurance_policy|warranty_item|vehicle|person|emi_loan|habit|recurring_expense)(&|$)/.test(
      url,
    ) &&
    !url.includes("&zone=")
  ) {
    url +=
      "&zone=" +
      encodeURIComponent(
        Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      );
  }
  return new Promise((resolve, reject) => {
    if (init?.signal?.aborted) return reject(abortError());
    queue.push({ url, init, resolve, reject });
    if (!timer) timer = setTimeout(() => void flush(), 20);
  });
}
