import { describe, expect, it } from "vitest";
import { DashboardSettingsSchema } from "./settings";

const view = () => ({
  name: " Overview ",
  items: ["todo", "ai-usage"],
  mobile: ["ai-usage"],
  sizes: { todo: "small" },
  headings: { todo: " Tasks " },
});

const settings = () => ({ name: " Home ", views: [view()] });

describe("DashboardSettingsSchema", () => {
  it("accepts valid settings and trims display names and headings", () => {
    const result = DashboardSettingsSchema.parse(settings());
    expect(result.name).toBe("Home");
    expect(result.views[0].name).toBe("Overview");
    expect(result.views[0].headings.todo).toBe("Tasks");
  });

  it("requires at least one view and allows at most twelve", () => {
    expect(
      DashboardSettingsSchema.safeParse({ name: "", views: [] }).success,
    ).toBe(false);
    expect(
      DashboardSettingsSchema.safeParse({
        name: "",
        views: Array.from({ length: 13 }, (_, i) => ({
          ...view(),
          name: `View ${i}`,
        })),
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate view names after trimming and ignoring case", () => {
    expect(
      DashboardSettingsSchema.safeParse({
        name: "",
        views: [view(), { ...view(), name: "overview" }],
      }).success,
    ).toBe(false);
  });

  it("rejects blank view names and names over the length limit", () => {
    for (const name of ["  ", "x".repeat(33)]) {
      expect(
        DashboardSettingsSchema.safeParse({
          ...settings(),
          views: [{ ...view(), name }],
        }).success,
      ).toBe(false);
    }
  });

  it("rejects duplicate item keys independently in desktop and mobile order", () => {
    for (const field of ["items", "mobile"]) {
      expect(
        DashboardSettingsSchema.safeParse({
          ...settings(),
          views: [{ ...view(), [field]: ["todo", "todo"] }],
        }).success,
      ).toBe(false);
    }
  });

  it("rejects invalid module keys in orders and record keys", () => {
    for (const overrides of [
      { items: ["Bad_key"] },
      { sizes: { "1todo": "small" } },
      { headings: { "bad key": "Title" } },
    ]) {
      expect(
        DashboardSettingsSchema.safeParse({
          ...settings(),
          views: [{ ...view(), ...overrides }],
        }).success,
      ).toBe(false);
    }
  });

  it("rejects unsupported sizes and headings longer than 50 characters", () => {
    for (const overrides of [
      { sizes: { todo: "huge" } },
      { headings: { todo: "x".repeat(51) } },
    ]) {
      expect(
        DashboardSettingsSchema.safeParse({
          ...settings(),
          views: [{ ...view(), ...overrides }],
        }).success,
      ).toBe(false);
    }
  });

  it("rejects orders exceeding 80 entries", () => {
    const items = Array.from({ length: 81 }, (_, i) => `item-${i}`);
    expect(
      DashboardSettingsSchema.safeParse({
        ...settings(),
        views: [{ ...view(), items }],
      }).success,
    ).toBe(false);
  });
});
