import { defineTheme } from "../../engine/contract";
export default defineTheme({
  id: "signature",
  name: "Signature",
  engine: 1,
  version: 1,
  description:
    "A quiet introduction with gallery prints and a spacious project index.",
  traits: ["Minimal", "Fine art", "Spacious"],
  controls: {
    appearance: ["light", "dark"],
    print: ["terracotta", "sage"],
    motion: ["subtle", "off"],
  },
  load: () => import("./Layout"),
});
