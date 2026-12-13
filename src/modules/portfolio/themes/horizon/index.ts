import { defineTheme } from "../../engine/contract";
export default defineTheme({
  id: "horizon",
  name: "Horizon",
  engine: 1,
  version: 1,
  description:
    "A panoramic opening, expansive chapters and cinematic project reveals.",
  traits: ["Immersive", "Landscape", "Expressive"],
  controls: {
    appearance: ["dark"],
    landscape: ["dusk", "moonlight"],
    motion: ["subtle", "off"],
  },
  load: () => import("./Layout"),
});
