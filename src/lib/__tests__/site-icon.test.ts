import { describe, expect, it } from "vitest";
import { siteIconUrl } from "../site-icon";

describe("siteIconUrl", () => {
  it.each(["png", "jpeg", "webp", "gif", "x-icon", "vnd.microsoft.icon"])(
    "routes embedded %s images through the icon endpoint",
    (type) => {
      expect(siteIconUrl(`data:image/${type};base64,YQ==`)).toMatch(
        /^\/api\/site-icon\?v=[a-f0-9]{24}$/,
      );
    },
  );

  it("recognizes media types and base64 markers without regard to case", () => {
    expect(siteIconUrl("DATA:IMAGE/PNG;BASE64,YQ==")).toMatch(
      /^\/api\/site-icon\?v=/,
    );
  });

  it.each([
    "",
    "/favicon.ico",
    "https://example.com/icon.png",
    "data:image/svg+xml,<svg/>",
    "data:image/png,YQ==",
    "data:image/png;base64ish,YQ==",
    "data:image/vndXmicrosoftXicon;base64,YQ==",
  ])("preserves unsupported or non-embedded icons: %s", (icon) => {
    expect(siteIconUrl(icon)).toBe(icon);
  });
});
