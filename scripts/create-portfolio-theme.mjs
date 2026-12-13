import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
const id = process.argv[2];
if (!id || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id) || id.length > 48)
  throw Error(
    "Use a lowercase slug, e.g. node scripts/create-portfolio-theme.mjs aurora",
  );
const root = resolve("src/modules/portfolio");
const dir = root + "/themes/" + id;
const name = id
  .split("-")
  .map((word) => word[0].toUpperCase() + word.slice(1))
  .join("");
const entry = "theme" + name;
const path = root + "/engine/registry.ts";
const registry = readFileSync(path, "utf8");
const marker = "export const themes = [";
if (
  !registry.includes(marker) ||
  registry.includes("../themes/" + id + '"') ||
  registry.includes("import " + entry + " ") ||
  existsSync("public/portfolio/" + id + ".css") ||
  existsSync(dir)
)
  throw Error(
    "Check registry.ts for a duplicate theme or changed registry format",
  );
mkdirSync(dir);
for (const file of ["index.ts", "Layout.tsx", "style.css"]) {
  const content = readFileSync(root + "/themes/_template/" + file, "utf8")
    .replaceAll("pf-starter-", "pf-" + id + "-")
    .replaceAll("Starter", file === "index.ts" ? name : "Portfolio" + name)
    .replaceAll('"starter"', '"' + id + '"');
  writeFileSync(
    file === "style.css" ? "public/portfolio/" + id + ".css" : dir + "/" + file,
    content,
  );
}
writeFileSync(
  path,
  "import " +
    entry +
    ' from "../themes/' +
    id +
    '";\n' +
    registry.replace(
      /(export const themes = \[[^\]]*?)(\s*\];)/,
      (_, before, after) =>
        before.trimEnd().replace(/,?$/, ",") + "\n  " + entry + "," + after,
    ),
);
console.log(
  "Registered " +
    name +
    ". Finish the design and generate its thumbnail following docs/CREATING_A_THEME.md.",
);
