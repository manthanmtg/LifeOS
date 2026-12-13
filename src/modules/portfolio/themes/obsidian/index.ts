import { defineTheme } from "../../engine/contract";
export default defineTheme({
  id: "obsidian",
  name: "Obsidian",
  engine: 1,
  version: 1,
  description:
    "Sculptural light, deep surfaces and a focused technical showcase.",
  traits: ["Sculptural", "Luminous", "Precise"],
  controls: {
    appearance: ["dark"],
    glow: ["ice", "orchid"],
    motion: ["subtle", "off"],
  },
  load: () => import("./Layout"),
});
