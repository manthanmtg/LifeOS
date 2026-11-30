import type { LendingData, LendingRecord } from "./model";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.error || "Unable to load lending records.");
  }
  return result.data;
}

export function getLending(signal: AbortSignal, person?: string) {
  const query = person ? `?person=${encodeURIComponent(person)}` : "";
  return request<LendingData>(`/api/lending${query}`, { signal });
}

export function saveLending(body: object, loanId?: string) {
  const url = loanId ? `/api/lending/${loanId}/repayments` : "/api/lending";
  return request<LendingRecord>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
