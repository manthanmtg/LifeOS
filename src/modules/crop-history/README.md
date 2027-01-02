# Crop History

Track farm crop cycles, yield inputs, and seasonal performance with per-area data entry and formula-driven analytics.

## Overview

The Crop History module stores periodic crop records in the polymorphic `content` collection using `module_type: "crop_history"`.

- Admin entry point: `/admin/crop-history`
- Dashboard summary: widget at `/admin` via `src/modules/crop-history/Widget.tsx`
- Configuration state: persisted in system config key `cropHistorySettings`
- Public view: not exposed (no `PublicView.tsx`)

### Harvest overview

- The season picker controls the summary and Analytics. Opening a period keeps the summary selection intact. The default season is the latest with yield recorded for every area.
- **Choose columns** saves per-crop hidden fields in `cropHistoryDisplaySettings.hidden` through the system settings API. New fields appear by default. This preference only affects the harvest list. It never removes data from the period editor, formulas, exports or reader links.
- For saved, unlocked periods, use **+** on a Sum field to add an amount or the pencil on an Average field to replace one area’s value. Both the harvest list and period details preview the change before saving. Finish or discard an open period draft first. Quick edits use the record version to reject stale saves.
- Open a period to inspect and edit individual records. On desktop, **Matrix** opens the bulk spreadsheet and its reordering controls.
- The module loads local cover art from `public/crop-history`. Names matching Coffee, Areca, Pepper, Coconut and Cardamom have botanical illustrations. Other crops use the plantation landscape.

## Data Schema (Current Contract)

### Content record (`content` collection)

| Field         | Type             | Notes                                            |
| ------------- | ---------------- | ------------------------------------------------ |
| `_id`         | `string`         | Content document id                              |
| `module_type` | `"crop_history"` | Discriminator value                              |
| `payload`     | `object`         | Record payload, validated by `CropHistorySchema` |
| `is_public`   | `boolean`        | Not currently surfaced in UI                     |

### `payload`

```json
{
  "crop_id": "coffee",
  "schedule_period": "2026-H1",
  "source_data": {
    "area-west": {
      "undried": 1200,
      "ot": 82
    }
  },
  "summary_data": {
    "avg_price": 4200
  },
  "notes": "Weather was dry this period."
}
```

- `crop_id`: required reference to a configured crop in `cropHistorySettings.crops`
- `schedule_period`: period string used for timeline ordering and trend comparison
- `source_data`: nested map `{ [areaId]: { [fieldId]: number } }`
- `summary_data`: per-period scalar map `{ [fieldId]: number }`
- `notes`: optional free-form notes stored with a record
- `source_data` and `summary_data` default to `{}` and accept numeric strings via Zod coercion.
- `source_data` and `summary_data` are numeric payload maps in the current UI and API contract. Field configuration can still label fields as `text`, but the spreadsheet renders numeric inputs and the schema coerces stored values to numbers; use `notes` for free-form period context.

Validation rules in `CropHistorySchema` (`src/lib/schemas.ts`):

- `crop_id` and `schedule_period` are trimmed, required, and limited to 100 characters each.
- `source_data` maps area ids -> field ids -> numeric values.
- `summary_data` maps field ids -> numeric values.
- Numeric values accept numbers or numeric strings, including signed and scientific notation. An empty string is coerced to `0`; arbitrary text and whitespace-only strings are rejected.
- `notes` is trimmed and capped at 2,000 characters.

### Crop configuration (system config)

Configured under `cropHistorySettings` with these structures:

- `crops: CropConfig[]`
  - `id`, `name`, `scheduleType`
  - `sourceFields`: per-area fields (number/text), each with optional `unit`
  - `summaryFields`: period-level fields
  - `calculatedFields`: formulas and output formats
  - `constants`: optional named numeric constants
  - `analyticsConfig`: optional field ids for trend calculation
  - `periodOrder`: optional custom ordering override
- `sources: AreaDef[]`
  - `id`, `name`

## Module Features

- Tabs:
  - **Spreadsheet**: enter/edit period rows, save all at once, per-area matrix entry
  - **Analytics**: generated trend and aggregate views derived from formula engine
  - **Settings**: define crops, areas, fields, formulas, and constants
  - **Docs**: in-app reference for operators and formulas
- Built-in formula engine for calculated fields and derived metrics
- Revenue/trend summary surfaced in admin widget via `/api/widgets/summary?module_type=crop_history`
- Notes support for period context (weather, pests, observations)
- Use the lock icon next to a saved period to make it read-only for the selected
  crop. Confirm both locking and unlocking. The CLI uses the same lock.

- Download the selected crop's saved spreadsheet history as Excel, PDF, or a
  standalone HTML report. Choose all periods or a subset and choose whether to
  include notes. Downloads use the configured period order and current formula
  setup; save edits before downloading.

### Analytics

Analytics reviews saved records in the same crop and period order as the
Spreadsheet. Choose a history range, period, earlier comparison and metric;
open chart data for exact figures or switch to area history for a single area.
Recorded zeros count as observations. Missing values remain unavailable, and
partial totals or averages show their area coverage. Calculations use the
current crop configuration and identify missing or invalid inputs. Changes are
suppressed when either value is unavailable or has partial coverage. Duplicate
periods need to be resolved in the Spreadsheet before they can be analysed.

### Downloads

- **Excel** preserves numeric cells for sorting and analysis, including computed
  values. Percentages are stored as percentage points, so `25` displays as `25%`.
- **PDF** is a printable landscape report. Its built-in font supports English and
  common punctuation; use Excel or HTML for names/notes in other scripts.
- **HTML** is a self-contained, offline report with a print-friendly table.

## Formula Engine (Smart Capabilities)

- Aggregates: `SUM(field)`, `AVG(field)`, `WEIGHTED_AVG(value, weight)`, `MIN(field)`, `MAX(field)`, `COUNT()`
- Variables: per-area totals (`total_<field>`), summary fields, previous calculated fields
- Constants: constant references by upper snake case names (e.g., `BAG_SIZE`)
- Operators: `+ - * /`, parentheses, unary `+/-`, and `ROUND(expr, decimals)`
- Safe evaluator with division-by-zero and malformed-expression guards

## Example workflow

```mermaid
flowchart TD
  A[Define Areas in Settings] --> B[Define Crops + Fields + Formulas]
  B --> C[Enter records per schedule period in Spreadsheet]
  C --> D[Calculated fields auto-update]
  D --> E[Review Analytics tab + Dashboard widget]
```

## API usage examples

- Fetch crop records
  - `GET /api/content?module_type=crop_history`
- Fetch dashboard summary only
  - `GET /api/widgets/summary?module_type=crop_history`
- Create a new period record
  - `POST /api/content` with `module_type: "crop_history"` and `is_public: false`
- Update an existing period record
  - `PUT /api/content/:id` with a replacement `payload`
- Delete an existing period record
  - `DELETE /api/content/:id`

### Create/update a record (conceptual)

```bash
curl -X POST /api/content \
  -H "Content-Type: application/json" \
  -d '{
    "module_type": "crop_history",
    "payload": {
      "crop_id": "coffee",
      "schedule_period": "2026-H2",
      "source_data": {
        "area-west": {
          "undried": 1200
        }
      },
      "summary_data": {
        "avg_price": 4200
      }
    }
  }'
```

### Update module settings (conceptual)

```bash
curl -X PUT /api/system \
  -H "Content-Type: application/json" \
  -d '{
    "cropHistorySettings": {
      "crops": [
        {
          "id": "coffee",
          "name": "Arabica Coffee",
          "scheduleType": "quarterly",
          "sourceFields": [
            { "id": "undried", "name": "Undried Weight", "type": "number", "unit": "kg" }
          ],
          "summaryFields": [
            { "id": "avg_price", "name": "Avg Price", "type": "number" }
          ],
          "calculatedFields": [
            { "id": "revenue", "name": "Revenue", "formula": "SUM(undried) * avg_price", "format": "currency" }
          ],
          "analyticsConfig": {
            "revenueFieldId": "revenue"
          }
        }
      ],
      "sources": [
        { "id": "area-west", "name": "North Field" }
      ]
    }
  }'
```

## Related files

- `src/modules/crop-history/AdminView.tsx`
- `src/modules/crop-history/Widget.tsx`
- `src/modules/crop-history/AnalyticsTab.tsx`
- `src/modules/crop-history/SpreadsheetTab.tsx`
- `src/modules/crop-history/SettingsTab.tsx`
- `src/modules/crop-history/FormulaEngine.ts`
- `src/modules/crop-history/insights.ts`
- `src/modules/crop-history/info.md`
- `src/lib/schemas.ts` (registration for `crop_history` schema)
- `src/registry.ts` (module registration)

## Read-only links

Sharing is enabled by default. The owner creates one pair of links from the Crop History header. Both views open the first configured crop with records and let readers switch crops. Old single-crop URLs are invalid. Create fresh links to share the whole module. Set `CROP_HISTORY_SHARING_ENABLED=false` on the server and restart to disable sharing. Both the browser session and link signing use `JWT_SECRET`. Changing that secret invalidates existing URLs. Remove the old pair and create new links after rotation.

- Easy Read opens the latest comparable season, its prior year or closest earlier matching slot, and the yield by area. Unknown or mixed schedules use manual comparisons. Select a numeric yield field in Settings or use a numeric field named Yield. The report respects recorded-area averages and omits differences for inconsistent coverage or unknown spans.
- Spreadsheet shows four periods at a time in saved order. Readers can switch views or bookmark a season. Both URLs share access to every configured crop and future crops, including newly saved periods, area names, prices, calculated income and any notes explicitly enabled.
- Anyone receiving a URL can forward it. Pause and resume affect both URLs. Removing the pair revokes both. Renaming or deleting a crop updates the available crops without revoking the pair. Disabling the flag or module suspends access until re-enabled. Previously downloaded or viewed information cannot be recalled.

### Installing the shared reader

Open an active share in Chrome over HTTPS and choose **Install Crop History**. Spreadsheet, Easy Read and Analytics use one app, separate from Life OS. The app opens the most recently remembered view. Crop and season filters are not pinned.

The manifest contains no share URL. A path-scoped HTTP-only cookie remembers the link for the browser session. Installation or an authorized app launch saves a return credential for up to a year. Android home-screen launches can send this cookie on a top-level navigation. Older installs retry from within the app to recover their existing credential. If browser data was cleared, paste the original link into **Reconnect your report**. Only links from this site are accepted. Launch checks current access, so paused, revoked and replaced links stay blocked. Reports require a connection and are never cached for offline use.

### Deployment and restore

Exclude `/shared/crop-history/*` paths, queries and referrers from hosting, tracing, proxy and error logs. Never log response bodies from the shares API. The bundled Caddy configuration leaves these paths out of its general referrer rule. Verify private no-store caching, no-referrer, noindex and nosniff on both HTML and RSC responses at the public edge. Test both links in a signed-out phone browser before rollout. Check the server diagnostic code `SHARE_READ_FAILED` for corrupt or duplicate periods and temporary read failures. The existing seed routine creates the compound crop and period index on the content collection.

Export omits the private link state. Restoring system or content data, even a content-only restore, revokes all pairs before and after replacement. Metrics-only imports leave links alone. A concurrent restore is rejected. If a restore crashes, keep sharing disabled until an operator confirms that no restore process is running and validates the restored records. Unset `cropHistoryShare` and the legacy `cropHistoryShares` and set `cropHistoryShareEpoch` to a fresh random string on the global system document in one update. Verify the update before deleting the document with `_id` equal to `restore` in `crop_history_share_control`. Re-enable sharing and create fresh links to share all crops.
