import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES } from "../types";
import { getCategoryColor } from "../../lib/format";

const forbiddenHuePattern =
  /\b(?:orange|purple|pink|cyan|rose|indigo|teal|violet|fuchsia|lime)-/;

describe("expense category styling", () => {
  it("uses semantic category chip classes for default and dynamic categories", () => {
    const names = DEFAULT_CATEGORIES.map((category) => category.name);
    const defaultClasses = names.map((category) =>
      getCategoryColor(category, names),
    );
    const dynamicClasses = [
      getCategoryColor("Groceries", ["Groceries"]),
      getCategoryColor("Consulting", ["Groceries", "Consulting"]),
    ];

    [...defaultClasses, ...dynamicClasses].forEach((classes) => {
      expect(classes).not.toMatch(forbiddenHuePattern);
    });
  });
});
