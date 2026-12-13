import { defineTheme } from "../../engine/contract";
export default defineTheme({
  id: "bento",
  name: "Bento",
  engine: 1,
  version: 1,
  description:
    "An asymmetric dashboard of work, milestones and creative interests.",
  traits: ["Modular", "Playful", "Compact"],
  controls: {
    appearance: ["light", "dark"],
    tiles: ["citrus", "lilac"],
    motion: ["subtle", "off"],
  },
  load: () => import("./Layout"),
});
