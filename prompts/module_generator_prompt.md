---
id: module-generator-prompt
title: Module Generator Prompt
category: feature-quality
enabled: true
autonomousSafe: false
---

# Module Generator Prompt

> **⚠️ NOT FOR AUTONOMOUS USE.** This prompt creates entirely new modules, which is a drastic change. It should only be executed when a human explicitly requests a specific new module. `random_selector.md` excludes this prompt from autonomous selection. If an autonomous agent reaches this prompt without an explicit human module request, **no-op and stop**.

## Objective

Generate a complete, standard-compliant LifeOS module based on a user-provided name and core feature set.

## Requirements

1. **Registry**: Add the module to `src/registry.ts` with a suitable Lucide icon and `contentType`.
2. **Schema**: Define a Zod schema in `src/lib/schemas.ts` and register it in `SchemaRegistry`.
3. **Structure**: Create `src/modules/[name]/` with:
   - `AdminView.tsx`: Full CRUD interface using `/api/content`.
   - `Widget.tsx`: Dashboard summary card.
   - `PublicView.tsx` (if `is_public` is true).
4. **Integration**: Update `src/app/admin/page.tsx` with a dynamic import for the new Widget. For public modules, register `PublicView.tsx` in `src/app/[module]/PublicModuleClient.tsx`.
5. **Icons**: Add the module icon to `IconMap` in `src/components/shell/AdminSidebar.tsx`, `src/components/shell/AdminHeader.tsx`, `src/components/shell/GlobalModuleSearch.tsx`, and `src/components/ui/CommandPalette.tsx`.
6. **CLI Catalog**: Add a catalog entry in `src/lib/cli/catalog.ts` (directly or via `src/lib/cli/catalog-extended.ts`) in the same change (`src/lib/cli/__tests__/catalog.test.ts` enforces parity with `src/registry.ts` in both directions).
7. **Analytics**: Follow `src/modules/analytics/README.md#module-analytics-contract` — map any secondary `contentType` values in `src/lib/metrics/server.ts`, use `withModuleAnalytics` or `recordMutation` for dedicated write handlers, and avoid duplicating events in the browser.

## Design Guidelines

- Follow the `_template` folder for structure.
- Use `SkeletonBlock` and `WidgetSkeleton` for loading states.
- Ensure all interactive components have `"use client"`.
- Use the semantic color system (`accent`, `success`, etc.).

## Issue Cleanup

If an issue from `issues_to_look/` is resolved, or if it is found to be already resolved, move the issue file to the `issues_to_look/resolved/` directory to keep things clean.
