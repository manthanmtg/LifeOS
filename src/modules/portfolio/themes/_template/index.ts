import { defineTheme } from "../../engine/contract";
export default defineTheme({
  id: "starter",
  name: "Starter",
  description: "A reading layout with a compact work index.",
  traits: ["Simple", "Linear"],
  engine: 1,
  version: 1,
  controls: { appearance: ["light", "dark"], motion: ["subtle", "off"] },
  load: () => import("./Layout"),
});
