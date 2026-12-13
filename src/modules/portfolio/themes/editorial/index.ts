import { defineTheme } from "../../engine/contract";
export default defineTheme({
  id: "editorial",
  name: "Editorial",
  engine: 1,
  version: 1,
  description:
    "A personal journal with a broadsheet masthead and room for long reads.",
  traits: ["Literary", "Serif", "Narrative"],
  controls: {
    appearance: ["light", "dark"],
    ink: ["vermilion", "pine"],
    motion: ["subtle", "off"],
  },
  load: () => import("./Layout"),
});
