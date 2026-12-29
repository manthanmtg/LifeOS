import { describe, it, expect } from "vitest";
import { cn } from "../utils";

describe("utils", () => {
  describe("cn", () => {
    it("merges class names correctly", () => {
      expect(cn("a", "b")).toBe("a b");
    });

    it("handles conditional classes", () => {
      expect(cn("a", true && "b", false && "c")).toBe("a b");
    });

    it("merges tailwind classes correctly (resolving conflicts)", () => {
      // tailwind-merge should resolve px-2 and px-4 to px-4
      expect(cn("px-2", "px-4")).toBe("px-4");
    });

    it("handles arrays and objects", () => {
      expect(cn(["a", "b"], { c: true, d: false })).toBe("a b c");
    });
  });
});

describe("cn edge cases", () => {
  it("returns an empty string when no classes are supplied", () => {
    expect(cn()).toBe("");
  });

  it("ignores nullish and false values", () => {
    expect(cn(null, undefined, false, "block")).toBe("block");
  });

  it("resolves conflicts within the same responsive variant", () => {
    expect(cn("p-2", "md:p-2", "md:p-4")).toBe("p-2 md:p-4");
  });

  it("keeps independent responsive and hover variants", () => {
    expect(cn("p-2", "md:p-4", "hover:p-6")).toBe("p-2 md:p-4 hover:p-6");
  });

  it("preserves a preceding shorthand when a later axis overrides it", () => {
    expect(cn("p-2", "px-4")).toBe("p-2 px-4");
    expect(cn("px-4", "p-2")).toBe("p-2");
  });
});
