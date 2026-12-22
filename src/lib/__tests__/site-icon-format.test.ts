import { describe, expect, it } from "vitest";
import { embeddedIcon, validSiteIcon } from "../site-icon-format";

describe("validSiteIcon", () => {
  it("accepts short icon values, including the 200-character boundary", () => {
    expect(validSiteIcon("")).toBe(true);
    expect(validSiteIcon("x".repeat(200))).toBe(true);
    expect(validSiteIcon("x".repeat(201))).toBe(false);
  });

  it.each(["png", "jpeg", "webp", "gif", "x-icon", "vnd.microsoft.icon"])(
    "accepts a long embedded %s icon",
    (type) => {
      expect(
        validSiteIcon(`data:image/${type};base64,${"A".repeat(200)}`),
      ).toBe(true);
    },
  );

  it("recognizes case-insensitive embedded icon prefixes", () => {
    expect(validSiteIcon(`DATA:IMAGE/PNG;BASE64,${"A".repeat(200)}`)).toBe(
      true,
    );
  });

  it("rejects long unsupported media types and malformed base64", () => {
    expect(validSiteIcon(`data:image/svg+xml;base64,${"A".repeat(200)}`)).toBe(
      false,
    );
    expect(validSiteIcon(`data:image/png;base64,${"A".repeat(201)}`)).toBe(
      false,
    );
    expect(validSiteIcon(`data:image/png;base64,${"A".repeat(199)}!`)).toBe(
      false,
    );
  });

  it("accepts an embedded image at the decoded size limit", () => {
    const data = Buffer.alloc(500 * 1024).toString("base64");
    expect(validSiteIcon(`data:image/png;base64,${data}`)).toBe(true);
  });

  it("rejects an embedded image above the decoded size limit", () => {
    const data = Buffer.alloc(500 * 1024 + 1).toString("base64");
    expect(validSiteIcon(`data:image/png;base64,${data}`)).toBe(false);
  });

  it("captures the media type and encoded content", () => {
    expect(embeddedIcon.exec("data:image/png;base64,YQ==")?.slice(1)).toEqual([
      "image/png",
      "YQ==",
    ]);
  });
});
