import { defineTheme } from "../../engine/contract";
export default defineTheme({
  id: "architect",
  name: "Architect",
  engine: 1,
  version: 1,
  description:
    "A gridded field guide to systems, results and technical decisions.",
  traits: ["Blueprint", "Structured", "Measured"],
  controls: {
    appearance: ["light", "dark"],
    grid: ["fine", "plain"],
    motion: ["subtle", "off"],
  },
  load: () => import("./Layout"),
});
