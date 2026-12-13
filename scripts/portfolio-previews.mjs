// Local disposable development server only. See CREATING_A_THEME.md.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
async function run(browser) {
  const page = await browser.newPage({
    baseURL: "http://localhost:3091",
    reducedMotion: "reduce",
  });
  const issues = [];
  page.on("pageerror", (error) => issues.push(error.message));
  const response = await page.request.get("/api/portfolio/themes");
  assert.ok(response.ok(), "Start a local authenticated dev session first");
  const { themes, sections } = await response.json();
  const dir = "output/playwright";
  fs.mkdirSync(dir, { recursive: true });
  for (const theme of themes) {
    for (const appearance of theme.controls.appearance) {
      const config = {
        id: theme.id,
        version: theme.version,
        order: sections,
        settings: { ...theme.defaults, appearance },
      };
      const url =
        "/portfolio-preview?demo=1&theme=" +
        encodeURIComponent(JSON.stringify(config));
      await page.goto(url);
      const root = page.locator('[data-portfolio="' + theme.id + '"]');
      await root.waitFor({ timeout: 12000 });
      await page.addStyleTag({
        content: "nextjs-portal,[data-demo]{display:none!important}",
      });
      for (const width of [1280, 768, 375]) {
        await page.setViewportSize({ width, height: 800 });
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].map((img) => img.decode()));
        });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        );
        if (
          await page
            .locator("[data-actions] a")
            .evaluateAll((elements) =>
              elements.some((el) => el.clientHeight > 80),
            )
        )
          issues.push(theme.id + " oversized action");
        const name = theme.id + "-" + appearance + "-" + width;
        if (overflow) issues.push(name + " overflows");
        const path = dir + "/" + name + ".jpg";
        await page.screenshot({ path, quality: 77, fullPage: true });
        if (width === 1280 && theme.defaults.appearance === appearance) {
          const shot = await page.screenshot({ type: "jpeg", quality: 84 });
          if (process.argv.includes("--write"))
            fs.writeFileSync("public" + theme.thumbnail, shot);
          if (
            process.argv.includes("--compare") &&
            !shot.equals(fs.readFileSync("public" + theme.thumbnail))
          )
            issues.push(name + " differs from reference");
        }
        console.log(name, overflow ? "overflow" : "ok");
      }
      if (config.order.includes("projects")) {
        const summary = page.locator("summary").first();
        if (await summary.count()) {
          await summary.click();
          assert.ok(await page.locator("details[open]").count());
        }
      }
    }
  }
  assert.deepEqual(issues, []);
}
chromium.launch().then(async (browser) => {
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
});
