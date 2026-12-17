import { describe, expect, it } from "vitest";
import { siteIconUrl } from "../site-icon";

describe("siteIconUrl", () => {
  it("uses the icon endpoint for embedded raster images", () => {
    expect(siteIconUrl("data:image/png;base64,YQ==")).toBe("/api/site-icon");
  });
  it("preserves URLs and unsupported data URLs", () => {
    expect(siteIconUrl("/favicon.ico")).toBe("/favicon.ico");
    expect(siteIconUrl("data:image/svg+xml,<svg/>")).toBe(
      "data:image/svg+xml,<svg/>",
    );
  });
});
