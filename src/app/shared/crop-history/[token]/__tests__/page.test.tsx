import { it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readReport } from "@/lib/crop-history-sharing/read";
import { metadata } from "../layout";
import Easy from "../easy/page";
import Analytics from "../analytics/page";
import Table from "../page";
import Unavailable from "../not-found";
vi.mock("@/lib/crop-history-sharing/read", () => ({ readReport: vi.fn() }));
const props = {
  params: Promise.resolve({ token: "test-token" }),
  searchParams: Promise.resolve({
    season: "2024",
    compare: "",
    through: "2025",
    seasons: "5",
  }),
};
it("keeps metadata and unavailable links generic", () => {
  expect(metadata.manifest).toBeNull();
  expect(JSON.stringify(metadata)).not.toContain("test-token");
  expect(metadata.robots).toEqual({ index: false, follow: false });
  expect(renderToStaticMarkup(<Unavailable />)).toContain(
    "Ask the person who sent it for a new link.",
  );
});
it("shows an empty state and retries transient errors on all routes", async () => {
  for (const [page, mode] of [
    [Easy, true],
    [Analytics, "analytics"],
    [Table, false],
  ] as const) {
    vi.mocked(readReport).mockResolvedValueOnce({
      name: "Coffee",
      periods: [],
      choices: [],
      labels: [],
      chronological: false,
      missing: false,
    });
    const html = renderToStaticMarkup(await page(props));
    expect(html).toContain("No saved seasons yet.");
    expect(html).toContain(
      'rel="manifest" href="/crop-history/reader.webmanifest"',
    );
    expect(readReport).toHaveBeenLastCalledWith("test-token", mode, {
      season: "2024",
      compare: "",
      through: "2025",
      seasons: "5",
    });
    vi.mocked(readReport).mockResolvedValueOnce("error");
    const error = renderToStaticMarkup(await page(props));
    expect(error).toContain("Try again");
    expect(error).not.toMatch(/admin|test-token|Coffee|webmanifest/);
  }
});
