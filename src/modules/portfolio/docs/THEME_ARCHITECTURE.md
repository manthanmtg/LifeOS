# Portfolio appearance architecture

The owner manages content in **Profile** and appearance in **Themes** at `/admin/portfolio`. Profile saves and résumé operations retain their immediate effect. Selecting, restoring or customising a theme saves a draft. Only **Publish theme** replaces the live appearance. The editor previews saved public content, so save profile changes first.

## Boundaries

| Concern    | Entry point                                                   | Responsibility                                                                                                                |
| ---------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Content    | `src/lib/public-data.ts`, `engine/content.ts`                 | Read public profile, active public résumé flag and module links, validate optional rows, trim text and exclude empty sections |
| Appearance | `engine/contract.ts`, `engine/registry.ts`, `engine/state.ts` | Trusted installation list, version compatibility, validation and state transitions                                            |
| Live site  | `View.tsx`, `engine/render.tsx`                               | Resolve the published snapshot, load its server layout and compose a semantic main landmark                                   |
| Studio     | `studio/Gallery.tsx`, `studio/Preview.tsx`                    | Render cards from server manifests, edit a local selection, compare to published, save or publish                             |
| Preview    | `src/app/portfolio-preview/page.tsx`                          | Validate a selection, choose saved or sample content and call the same renderer                                               |
| Storage    | `engine/store.ts`, `src/app/api/portfolio/themes/route.ts`    | Read and conditionally replace appearance state using MongoDB                                                                 |

The home page and enabled public portfolio module share the server renderer. Both use the existing public data loader. The root metadata uses the profile headline and description. The fallback empty page retains shell navigation. The standalone synchronous PortfolioShowcase adapter renders Signature for callers without a publication context.

The registry holds small manifests with literal dynamic imports. React Server Components render the active layout, rich Markdown and native disclosure widgets. A shared event listener and a small error boundary handle live interactions and recovery. The renderer links only the active theme’s CSS. Each theme uses a unique class prefix and the shared base uses a CSS Module. The shared CSS layer supplies low-priority defaults. The application theme on the HTML element stays independent.

## Data and publication

The existing profile payload gains optional photo, projects, experience and highlights. Project summaries and case studies, biography, experience descriptions and highlight context accept Markdown. HTML is skipped. Media uses HTTP(S) URLs. Contact links also accept mailto. The résumé stays in its existing collection record and uses `/resume`. Visibility is presentation only. Never store secrets in a public profile.

One `system` document keyed by `portfolio-themes` stores appearance separately from the global configuration. It participates in existing system export/import. Legacy installations read Signature defaults until the first write. Each selection contains the registered ID, integer version, exact string settings and a unique ordered subset of section IDs. An omitted section is hidden. An empty array intentionally hides all optional sections. The hero, résumé and site links remain available. Switching themes carries the draft order forward and restores that theme’s most recent settings.

The protected GET returns manifests, canonical section order and state. PUT accepts two strict forms.

- `{action:"save", revision, selection}` updates the draft and one saved theme slot.
- `{action:"publish", revision}` copies the stored draft into published and records a timestamped snapshot. The newest 30 compatible publications are retained. Preview an older snapshot, save as draft and publish to restore it. This restores appearance only.

Both paths use one atomic insert or conditional update. Duplicate first inserts and revision conflicts return 409. Reopen Themes to load the current revision before retrying. Invalid input returns 400. A database failure returns 503. The public projection only reads published settings. Unknown IDs, incompatible versions and invalid controls fall back to Signature, retaining valid section visibility. An import or synchronous layout failure also retries Signature. For errors in deferred children the live error boundary requests a fresh Signature rendering from the server, using public data and the published section order.

## Preview isolation

The proxy protects both the API and the preview page. Writes inherit origin checks. Only the preview page permits same-origin framing for Studio. The dialog opens a single iframe with a real viewport and scales it down for the available space. The published toggle swaps snapshots without discarding local edits. The demo flag selects an in-memory fixture only on the preview route. The save endpoint accepts no content fields. The preview disables portfolio instrumentation and application page tracking. Live clicks are labelled by section or action, without link values or profile copy.

See [Creating a theme](CREATING_A_THEME.md) for the contract and verification workflow.
