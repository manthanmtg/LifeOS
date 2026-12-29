# UI Primitives (`src/components/ui`)

Shared interactive primitives, overlays, media helpers, command palette, and loading skeletons used across the admin dashboard and public routes.

## File Map

| File                 | Exports                                                                                                                                                                                                          | Responsibility                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ActionMenu.tsx`     | `default` (`ActionMenu`)                                                                                                                                                                                         | Compact trigger and popover menu with viewport-aware placement, outside-click/blur dismissal, and `Escape` focus restoration                     |
| `Button.tsx`         | `Button`                                                                                                                                                                                                         | Memoized, ref-forwarding button with semantic variants (`default`, `destructive`, `outline`, `secondary`, `ghost`, `link`) and sizes             |
| `CommandPalette.tsx` | `default` (`CommandPalette`)                                                                                                                                                                                     | Global `Cmd+K` / `Ctrl+K` navigation and quick-capture launcher mounted in [`src/app/admin/layout.tsx`](../../app/admin/layout.tsx)              |
| `ConfirmDialog.tsx`  | `default` (`ConfirmDialog`)                                                                                                                                                                                      | `role="alertdialog"` confirmation modal built on `Dialog` with `danger` and `warning` variants and Cancel as initial focus target                |
| `Dialog.tsx`         | `default` (`Dialog`), `useDialogAccessibility`                                                                                                                                                                   | Accessible modal shell and shared hook coordinating nested dialog stacks, `Escape` dismissal, focus trapping, scroll lock, and focus restoration |
| `DocPreview.tsx`     | `default` (`DocPreview`)                                                                                                                                                                                         | Portaled document lightbox supporting images, PDFs (`iframe`), download fallback, loading/error states, retry, and optional item navigation      |
| `DocumentUpload.tsx` | `default` (`DocumentUpload`), `readAsBase64`                                                                                                                                                                     | Multi-file drag-and-drop and click/keyboard uploader supporting base64 (`onUpload`) or streaming progress (`onUploadFile`) callbacks             |
| `Field.tsx`          | `Field`, `FieldLabel`, `FieldControl`, `FieldDescription`, `FieldError`                                                                                                                                          | Context-wired form field primitives that propagate `id`, `aria-describedby`, `aria-invalid`, and required/error semantics                        |
| `ImageCropper.tsx`   | `default` (`ImageCropper`)                                                                                                                                                                                       | Portaled 1:1 round photo cropper wrapping dynamically imported `react-easy-crop` (`ssr: false`) and `@/lib/cropImage`                            |
| `ImagePreview.tsx`   | `default` (`ImagePreview`)                                                                                                                                                                                       | Portaled image lightbox (`z-[200]`) with download link, close button, and backdrop dismissal                                                     |
| `Skeletons.tsx`      | `SkeletonBlock`, `WidgetSkeleton`, `DashboardSkeleton`, `ContentListSkeleton`, `AdminModuleSkeleton`, `BlogListSkeleton`, `BlogPostSkeleton`, `PublicModuleSkeleton`, `PortfolioSkeleton`, `FinanceListSkeleton` | Motion-safe pulsing and shimmering skeleton placeholders for routes, widgets, lists, and public views                                            |
| `Switch.tsx`         | `Switch`                                                                                                                                                                                                         | Ref-forwarding `role="switch"` toggle button with a 44×44px minimum touch target (`min-h-11 min-w-11`)                                           |
| `Toast.tsx`          | `default` (`Toast`), `ToastType`                                                                                                                                                                                 | Memoized fixed-position notification banner (`success`, `error`, `info`) with auto-dismiss timer and optional action button (`z-[10000]`)        |

## Overlay & Focus Architecture

```mermaid
flowchart TB
  Hook["useDialogAccessibility (Dialog.tsx)"]
  Hook --> Dialog["Dialog"]
  Dialog --> Confirm["ConfirmDialog"]
  Hook --> Palette["CommandPalette"]
  Hook --> Doc["DocPreview"]
  Hook --> Crop["ImageCropper"]
  Hook --> Img["ImagePreview"]
```

- `useDialogAccessibility` tracks active overlays in a module-level `dialogStack` so pressing `Escape` dismisses only the top-most dialog.
- Body scroll locking is reference-counted across nested dialogs and restores the previous `document.body.style.overflow` value when the last overlay closes.
- Opening focuses `initialFocusRef`, the first focusable descendant, or the dialog container; closing restores focus to `getRestoreFocusTarget()` if provided or the original opener when still connected.
- `DocPreview`, `ImageCropper`, and `ImagePreview` render via `createPortal` (`portalTarget ?? document.body` for `DocPreview`; `document.body` for the others) and guard against SSR (`typeof document === "undefined"`).

## Key Component Contracts

### `CommandPalette` (`CommandPalette.tsx`)

- Toggles on `Cmd+K` / `Ctrl+K` and listens for the window event `"quick-capture-note"` to open `QuickCapture` directly (also offered as a command when the `notes` module is enabled).
- Defers `fetchSystem()` until the palette opens for the first time (`hasRequestedConfigRef`).
- Checks `canNavigate()` from `@/hooks/useUnsavedChanges` before calling `useAdminNavigate()`.
- Lists dashboard, optional quick capture, enabled modules from `getOrderedAdminModules(config)`, Settings, and Change Theme commands.
- When registering a new module icon in `src/registry.ts`, add the matching Lucide icon to `IconMap` in `CommandPalette.tsx` (as well as `AdminSidebar.tsx`, `AdminHeader.tsx`, and `GlobalModuleSearch.tsx`).

### `DocumentUpload` (`DocumentUpload.tsx`)

- Accepts a discriminated union for upload handling:
  - `onUpload({ filename, content_type, data })` — reads each file as base64 using `readAsBase64()`.
  - `onUploadFile(file, reportProgress)` — passes the raw `File` and a byte-count progress callback.
- Validates files with `validateFile` if provided, or rejects files exceeding `maxFileMiB` (default `5` MiB).
- Uploads files sequentially, announces progress via `role="status"` (`aria-live="polite"`), prevents concurrent batches via `busyRef`, and supports `default` and `compact` variants.

### `Field` (`Field.tsx`)

- `Field` accepts optional `controlId` and `invalid` (default `false`) and generates `descriptionId` and `errorId` via `useId()`.
- `FieldControl` clones its single React element child to inject `id`, merged `aria-describedby`, and `aria-invalid`.
- `FieldLabel` renders an `aria-hidden` `*` plus `<span className="sr-only"> Required</span>` when `required` is set.
- `FieldError` uses `role="alert"`.

### `ActionMenu` & `Switch`

- `ActionMenu` flips the panel above the trigger when `window.innerHeight - bounds.bottom < 250 && bounds.top > 250`, uses `role="group"` for the panel, and closes with focus restored to the trigger when a nested `button` or `a` is clicked or `Escape` is pressed.
- `Switch` renders a native `<button type="button" role="switch" aria-checked={checked}>` and keeps the inner track/thumb visual compact inside an accessible 44×44px hit area.

### `Skeletons` (`Skeletons.tsx`)

- All pulse and shimmer animations are gated behind `motion-safe:` to respect reduced-motion preferences.
- `ContentListSkeleton` and `FinanceListSkeleton` accept `{ length?: number }` (default `5`).
- `AdminModuleSkeleton` accepts `{ withHeader?: boolean }` (default `true`).
- `SkeletonBlock` accepts `{ className?: string; style?: React.CSSProperties }`.

### `Toast` (`Toast.tsx`)

- Uses `role="alert"` for `type="error"` and `role="status"` for `"success"` / `"info"`, with `aria-live="polite"`.
- Auto-dismisses after `duration` ms (default `4000`). Clicking an optional `action` button invokes `action.onClick()` and then `onClose()`.

## Example Usage

```tsx
import { Button } from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import {
  Field,
  FieldControl,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import Toast from "@/components/ui/Toast";

// Form field with validation wiring
<Field invalid={Boolean(error)}>
  <FieldLabel required>Title</FieldLabel>
  <FieldControl>
    <input value={title} onChange={(e) => setTitle(e.target.value)} />
  </FieldControl>
  <FieldDescription>Shown in navigation and search results.</FieldDescription>
  {error && <FieldError>{error}</FieldError>}
</Field>

// Confirmation dialog
<ConfirmDialog
  isOpen={confirmOpen}
  title="Delete item?"
  description="This action cannot be undone."
  confirmLabel="Delete"
  onConfirm={handleDelete}
  onClose={() => setConfirmOpen(false)}
/>

// Controls and feedback
<Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Enable sync" />
<Button variant="outline" size="sm" onClick={handleSave}>Save</Button>
<Toast message="Saved" type="success" isVisible={saved} onClose={() => setSaved(false)} />
```

## Guardrails & Tests

- [`__tests__/TypographyFloor.test.ts`](__tests__/TypographyFloor.test.ts) scans `src/` (excluding `__tests__`) to ensure no `text-[8px]` through `text-[11px]` classes are used in UI source files.
- Component unit tests live in [`__tests__/`](__tests__/) for 12 of the 13 components (`ActionMenu.tsx` has no dedicated unit test file in this directory).

Run the focused unit tests for this directory:

```bash
NODE_ENV=test pnpm vitest run src/components/ui
```
