# Creating a portfolio theme

Start from the repository root. For a design called Aurora, run the following command.

```sh
node scripts/create-portfolio-theme.mjs aurora
```

Use a unique lowercase, hyphenated slug. Keep it stable once released. The script copies the working starter in `src/modules/portfolio/themes/_template`, fills in the identity and adds one import and one entry to `engine/registry.ts`. It refuses an existing directory. Finish the design and create the screenshot before shipping. The gallery and API discover the registry automatically.

## Manifest and compatibility

Within the new theme folder, edit `index.ts`. Provide the name, short description, design traits, integer version, engine compatibility (currently 1), controls and literal loader for `./Layout`. The first choice of each control is its default. Include an appearance list of light, dark or both. Set motion to subtle and off for the shared motion rules. Add design-specific choices only when the layout implements them. For example, a `texture` list of paper and plain becomes a Studio select. Read `settings.texture` and place it in a scoped data attribute. Validate contrast in every combination. Never accept raw styles, URLs, executable strings or import paths as settings.

The server requires exactly the declared keys and allowed values. Bump the theme version when old settings become incompatible. A version mismatch uses Signature until the owner saves compatible settings. For continuity across a breaking release, add and test an explicit conversion before validation. A new theme needs no database change. Manifests must be safe to serialize and asset URLs must be stable.

## Rendering contract

Export a synchronous default layout from `Layout.tsx` with `ThemeProps`. The engine supplies one main landmark, scoped appearance and motion attributes, and normalized content. Return JSX. Keep database queries, authentication, publishing, résumé lookup, analytics and metadata outside the layout. Use native elements for interactions where possible. Put any necessary state in a small client child component.

- Build a distinct header, navigation, hero, project composition, career timeline, expertise display and closing section. Support long names and a missing portrait, intro, availability badge or résumé.
- Use `Navigation`, `Available`, `Media`, `Actions`, `Chapters`, `Entries`, `Project`, `Rich` and `End` from `engine/shared.tsx`. The starter shows how to compose them. Project accepts an open flag for inline long-form studies. Pass the project image description to Media.
- Iterate `data.order` with Chapters. It already accounts for visibility and missing data. Give every heading the ID used by the starter. Support about, highlights, projects, experience, skills and contact. Experiences use owner-entered period labels so approximate dates and current positions survive unchanged. Use the shared date formatter for publication timestamps.
- Keep `/resume`, social destinations, section anchors and public module URLs intact. Avoid a second contact CTA when contact is hidden. Never insert untrusted HTML or render arbitrary links directly.
- Keep styles in `public/portfolio/<slug>.css`. The renderer links only the active stylesheet. Use the generated `pf-<slug>-` prefix for classes and keyframes and scope element rules under them. Use native CSS nesting. Reuse the shared paper, ink, tone and spacing variables when appropriate. Avoid broad selectors that resize icons, affect prose lists or change the admin shell. Reserve space for artwork. Compress assets and lazy-load below-fold images. Avoid global fonts, animation runtimes and eager imports.
- Use one h1, visible focus, readable contrast, meaningful alternatives and keyboard navigation. Leave content readable with JavaScript disabled. Gate motion on both the user preference and the motion control. Check narrow screens, zoom, long unbroken strings and empty sections.

## Real screenshots and tests

Use an isolated local MongoDB instance. The application chooses the lifeos database, so use a dedicated server or port. In a development environment with required variables configured, point MONGODB_URI at the disposable instance, enable DEV_BYPASS_AUTH only for that local session and start the server bound to localhost.

```sh
DEV_BYPASS_AUTH=true pnpm dev --hostname 127.0.0.1
```

The browser script uses Playwright from Node resolution. If it is unavailable, install it in a temporary directory in a second shell.

```sh
tools_dir=$(mktemp -d)
npm install --prefix "$tools_dir" playwright@1.62.1
"$tools_dir/node_modules/.bin/playwright" install chromium
export NODE_PATH="$tools_dir/node_modules"
node scripts/portfolio-previews.mjs --write
node scripts/portfolio-previews.mjs --compare
NODE_ENV=test pnpm vitest run src/modules/portfolio src/app/api/portfolio/themes
pnpm check
```

The browser script reads the registry through the authenticated API, renders real demo previews at 1280, 768 and 375 pixels in every supported appearance, checks horizontal overflow, action heights and disclosures, and saves full pages in `output/playwright`. The write flag refreshes default desktop thumbnails in `public/portfolio/<slug>.jpg`. Review the changes before committing. The compare flag checks exact JPEG bytes, so use the same browser, OS and fonts. Run without flags to capture inspection images only.

The contract tests enumerate installed folders, check manifests and assets, and render representative content including minimal data, long text, many projects and skills, section reordering and disabled sections. Verify normal motion separately from the reduced-motion screenshot pass. In Studio, test both content sources, compare published settings, edit and reset, save a draft, switch away and back, and verify both public URLs before and after publication. Confirm no profile or résumé records changed. Stop the local server after testing.
