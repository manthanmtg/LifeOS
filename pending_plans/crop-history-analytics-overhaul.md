# Crop History Analytics overhaul

## Goal

Redesign the Analytics tab at `/admin/crop-history` so a grower can answer three questions quickly. What was recorded for a period? How has that metric moved over time? Which areas account for the difference? Make the exact figures easy to check on a phone or desktop.

This is a presentation and reporting change across the Analytics tab, its calculation path, and its integration with Crop History. The existing admin route supplies the data.

## Current state

- [AnalyticsTab.tsx](../src/modules/crop-history/AnalyticsTab.tsx) draws one grouped bar series per period. In the supplied Areca screenshot, this produces 18 bars across three areas and six seasons. `2021-22` appears first in the legend and last within each rendered group. The plot also uses hardcoded dark grids and tooltip colors, and the axis omits the configured unit.
- The tab sorts period labels independently of the Spreadsheet, defaults to the first crop each time it mounts, and displays absent observations as zero. Its yield trend shares one axis across source fields, even for metrics such as kilograms and percentages. Raw field names and period strings are also used as chart data keys. Revenue charts disappear when every value is zero or negative.
- [AdminView.tsx](../src/modules/crop-history/AdminView.tsx) already owns the selected Spreadsheet crop, saved records, saved period order, and fetch status. [SpreadsheetTab.tsx](../src/modules/crop-history/SpreadsheetTab.tsx) supports per-field sum and recorded-area average. Analytics currently sums every source field. The Spreadsheet’s draft edits live locally until saved.
- [FormulaEngine.ts](../src/modules/crop-history/FormulaEngine.ts) evaluates configured formulas in order and returns zero when evaluation fails. [SettingsTab.tsx](../src/modules/crop-history/SettingsTab.tsx) offers an optional primary yield field and optional revenue field, with first-field and first-currency defaults. [CropHistorySchema](../src/lib/schemas.ts) accepts free-form period labels and stores numeric inputs. Neither those inputs nor the period lock record establishes harvest completion. Legacy saves can contain a persisted zero from a cleared input.
- The project already uses Recharts 3, theme tokens and shared skeletons. Crop History tests cover Spreadsheet behavior, formulas, exports and the widget. There is no dedicated Analytics tab test. The global Vitest Recharts mock does not cover all the primitives this plan uses. [package.json](../package.json) · [test setup](../src/test/setup.ts)
- The separate [read-only links plan](crop-history-read-only-links.md) also discusses crop aggregates. This overhaul can ship independently. Reuse its shared aggregate implementation if it lands first and satisfies the same contract below.

## Requirements

- Replace the existing Analytics layout, KPI cards, three charts and wide period table with a coherent review flow. Support one crop, a history range, a selected period and an optional earlier comparison period.
- Present a single-unit trend, ranked per-area figures for the selected period, and a drill-down for any area. Show numeric details for every chart and retain access to the crop’s configured numeric metrics.
- Respect the same crop selection and saved period order as the Spreadsheet. Present zero, missing, partial, duplicate and invalid data distinctly. Display the configured field name, aggregation and unit wherever they affect interpretation.
- Use LifeOS theme tokens, with legible chart marks and labels in light and dark mode. Support touch, keyboard, screen readers, small screens and reduced motion. Analytics reads from the saved records already loaded by the admin view.

## Assumptions

- Default to the last six saved periods in Spreadsheet order and review the last one in that range. For custom orders this means the last period in the saved display order. Period labels are shown verbatim. A small latest-period total can reflect how much has been recorded so far, so use language such as **Recorded Weight** and **vs 2025-26**. Completion is unknown.
- Use the configured numeric yield field, falling back to the first numeric source field, and the configured calculated revenue field, falling back to the first currency calculation. A fallback retains its actual field name, unit and format. When no field resolves for a role, omit that role’s summary card and keep available metrics in the trend selector.
- Keep area analysis on the resolved yield field. Owners can chart every numeric source total or average, period input, and calculation through the trend’s metric selector. Per-area ranking describes recorded output. The module has area names but has no acreage denominator.
- Preserve stored values as the reporting input. A stored numeric zero counts as recorded. Some legacy blanks were saved as zero, and raw history cannot distinguish them now. Formulas use current crop settings, as they do today.

## Proposed design

### Layout and controls

```text
Crop History / Analytics

Crop [Areca v]     Range [Latest 6 v]     Period [2026-27 v]     Compare with [2025-26 v]

Recorded Weight            Total Amount             Highest recorded area
950 kg                     Unavailable              Balehalli Thota
−3,225 kg vs 2025-26        Avg Price is missing     600 kg

Weight over time [Metric v]                         Weight by area
                                                    [By period] [Area history]
6 seasons on one axis, with                         Balehalli Thota   600 kg | 1,900 kg
the selected season marked                          Old Home          250 kg | 1,850 kg
                                                    Raki Mane         100 kg |   425 kg
View chart data

Period comparison                 2026-27    2025-26    Change
  Per-area rollups, period inputs, calculated figures
  Period notes (when present)
```

- Use a compact labeled control row with native selects, an optional **Reset filters** button shown only when a control differs from its default, and a two-column grid for the plot panels when the Analytics container is at least 1,160 px wide. Below that width, stack panels. At 375 px, use one column for cards and wrap the controls. Keep chart cards shrinkable and let long names wrap. Let the comparison table scroll inside its own region when it exceeds the viewport.
- Use typography for hierarchy. Give the larger trend panel the main visual focus. Use tabular figures, 16 px mobile and 24 px desktop card padding, 16–24 px between cards, and a plot height of roughly 240 px on mobile and 300 px on desktop. Use neutral surfaces and borders, a readable accent for the selected series, and subdued horizontal grid lines. Use `zinc-300` or a higher-contrast token for tick and helper text after checking both themes. Cards carry a label, value, and at most one line of comparison context plus a coverage or issue label when applicable.
- **Range** offers Latest 6, Latest 12 and All history. Collapse equivalent choices and hide the range control if only one choice would be meaningful. **Period** offers all periods in the range. **Compare with** defaults to the immediately preceding period in the range and also offers any earlier visible period plus **None**. Disable comparison when no earlier period exists. Use a distinct state for explicit **None**, and use the default again if an explicit baseline becomes invalid. Never skip a period because one metric is absent.
- Share the active crop with the Spreadsheet through `AdminView`. Key the Analytics workspace by crop ID and reset its range, period, baseline, metric, and drill-down on crop change. On tab re-entry restore the shared crop and use the Analytics defaults. For same-crop record refreshes, preserve valid selections and derive fallbacks for invalid ones. Reset returns to the latest range, its final period, automatic baseline, primary metric and ranked area view.

### Summary and trend

- Show **Recorded {yield field}**, the resolved revenue field’s actual label, and **Highest recorded area** for the selected period when those roles exist. Source summaries show **Total** or **Average** where applicable. Show `2 of 3 areas recorded` for partial coverage. The area card shows `2 areas tied at 600 kg` for a tie, with each name visible in the ranking. Show `All recorded areas at 0 kg` if every recorded value is zero. If the relevant field exists but the selected period has no value, show **Unavailable** with the reason.
- Use a Recharts line with straight segments, visible endpoints for isolated observations, and a highlighted dot and labeled reference marker for the selected period when it is on the current plot page. A single observation renders as a dot, with its date and value accessible. Mark partial points with a hollow dot and an explanation. Leave gaps for missing and invalid values (`connectNulls={false}`). Keep zero and negatives visible, including for currency. Use a visible zero line when the domain spans it and a shared nondegenerate domain for constant series.
- The trend selector groups numeric source rollups, numeric period inputs and calculated fields by origin. Default to primary yield, then configured revenue, then the first available metric. Keep one series and one vertical unit per plot. Use the field’s display name, unit and aggregation in the heading or axis caption. Use compact ticks for large values, full Indian-grouped values and the period label in the tooltip, and distinct text for unavailable or partial data. Hide the chart canvas when a page has no plottable values and keep its data table and paging controls available.
- Each trend plots at most 12 consecutive periods per page within the chosen range. Open the page containing the selected period, and let **Earlier** and **Later** step through the range while leaving the selected review period intact. Reset the page to the selected period when the range or review period changes. Use roughly six ticks on desktop and four on mobile, with full period text in the tooltip and data table. Budget left margin for signed INR ticks and truncate long free-form labels on the axis only. Render **View chart data** as a disclosure with a captioned period and value table for the plotted page, with availability and coverage as text.

### Area analysis and period comparison

- Default **{primary field} by area** to **By period**. Put area names on the left and print the selected and baseline figures inline with paired horizontal bars. Use one signed scale for all ranked areas across all pages, with a common zero, a solid selected bar, and an outlined baseline bar. When baseline is **None**, use one bar. Keep the period labels adjacent to the scale and list, independent of bar color. Use neutral zero markers for recorded zeros and explicit **Not recorded** cells for unavailable observations. Native HTML rows and CSS bars allow names such as _Balehalli Thota_ to wrap without shrinking the plot labels.
- Sort rows by selected value descending, then configured area order for ties. Areas without a selected value follow the ranked rows and retain their baseline figures when available. Show eight areas per page with a count and explicit paging controls when needed. The signed domain includes zero and the extrema of both periods across the whole ranking. If every recorded value is zero, render labeled zero markers without a fabricated scale. Expose the period labels and values directly in the row markup. Treat the bars as decorative for assistive technology.
- **Area history** uses a labeled area select and the same one-series trend component, filtered to the chosen area and primary field. Default to the first ranked area that has a selected value, or the first configured area if all are missing. Keep an explicit area choice valid across period changes. A selected area with no observations in the range gets a local empty state. An empty area configuration leaves period inputs or formula trends available when they can be evaluated.
- **Period comparison** shows selected period, baseline and change, in that order, with real header text. Reduce to metric and selected period when comparison is **None**. Group rows into **Per-area rollups**, **Period inputs** and **Calculated**. Preserve configured field order and label totals and averages accurately. Put saved period notes under the table in a disclosure when either has a nonempty note. Long notes wrap and render as plain text.
- Use one delta helper for cards and table. For comparable values, display signed absolute change in the metric’s unit and, when the baseline is positive, relative change. A percentage field or `%` unit uses percentage-point change only. For zero change display **No change**, including `0` vs `0`. For a zero or negative baseline show absolute change without a relative percentage. Suppress card and table deltas when either value is missing, invalid or based on partial area coverage, with the reason visible. Use arrows or signs and text for direction. Rising input prices and other increases carry no automatic success treatment.

### Data and integration

1. **Inputs and order.** Keep `/api/content?module_type=crop_history` and `cropHistorySettings` as the inputs. `AdminView` passes the resolved crop, active crop’s saved records and its `schedulePeriods`, configured areas, safe tab actions and record retry. The existing ordering rule applies once, including custom-order entries first and unlisted saved labels afterward. Use the saved labels as category identities. Detect duplicate periods with a `Map` and keep their ordered slots, with unavailable values and one alert naming the affected periods. The owner can review the conflicting records separately.
2. **Model.** `buildCropAnalyticsModel({ crop, areas, records, orderedPeriods })` derives the metric catalog, per-period metric cells, notes, and per-area numeric observations. Store metric identity as a tagged category plus field ID (`source`, `summary`, `calculated`) and use fixed chart keys such as `period` and `value`. Use maps keyed by ID. If two visible names match, append the unit for metrics or the area ID for areas. Append the field ID when both metric names and units match. Model cells carry `value: number | null` plus `recorded`, `partial`, `missing`, `invalid` or `duplicate` status and coverage counts where they apply. Build the model once per incoming crop snapshot with `useMemo`. Range, baseline, and metric selection only project that model.
3. **Source aggregation.** Extract `readRecordedNumber`, `usesAverage` and `aggregateSourceValues` into `lib/source-aggregates.ts`. Accept finite numbers and nonblank finite numeric strings for legacy compatibility. Treat absent, blank, and nonfinite inputs as unrecorded. Sum or average the values from currently configured areas, counting explicit zero in the denominator. Return `null` with zero coverage when none are recorded. Preserve the Spreadsheet’s display of an empty sum through `?? 0` at its call site and carry through the empty average. Show incomplete sums and averages in Analytics with partial coverage. Use direct cells for area comparison and for period inputs. No cross-area aggregation applies to a formula’s output or to period inputs.
4. **Calculated values.** Add an opt-in `evaluateCalculatedFieldsForAnalytics` export to `FormulaEngine.ts`, using the existing parser and evaluation order. Keep `evaluateAllCalculatedFields` and `FormulaContext` compatible for existing callers. Build the normal numeric context from the saved period, alongside presence metadata for stored source cells and summary inputs. Track input availability in the two existing resolution steps, `resolveFunctions` and `resolveVariables`, where the engine already resolves names. Use the engine’s precedence for direct names (`source`, `summary`, previous calculations, then constants), including its `total_<field>` aliases. Capture dependencies during that resolution.
   - A missing referenced summary input or an aggregate/source alias with no recorded observations returns an unavailable result, with the relevant field label where known. Partial input coverage retains the existing numeric result with partial status. `COUNT()` and constant-only formulas derive their figures from configuration alone. `WEIGHTED_AVG` uses existing numerical semantics for available data, flags missing value or weight coverage, and is unavailable when no paired observations exist or the weight denominator is zero. Propagate missing, invalid or partial status through actual references to earlier calculations. Keep one required-input issue per cell for concise display.
   - Malformed expressions, unknown references and invalid arithmetic produce unavailable values in Analytics. A real computed zero is valid. An invalid calculated field leaves unrelated fields usable. Preserve existing `SUM`, `AVG`, `MIN`, `MAX`, `total_*`, `ROUND`, constants and chaining behavior for their numeric results. Spreadsheet source-field **Average** divides by the number of recorded areas, while formula `AVG(field)` divides by the number of configured areas. When recorded data is partial, label that formula result accordingly. Keep the browser’s existing fetch-error logging path and avoid logging records, notes, or formula text on the Analytics path.
5. **Formatting and UI states.** Use a local formatter for `en-IN`, INR for currency and `%` for stored percentage points (`25` → `25%`). Honor configured units, avoiding duplicate `%` or `₹` for scalar formats. Allow full values in labels and tables without compact abbreviations, using enough fractional precision to distinguish small nonzero values from zero. Show **Unavailable** or **Not recorded** in cells without a numeric value. Use the shared skeleton on the initial load and for the dynamic import, an inline **Retry** for record errors, and a Settings error with a **Reload page** action if configuration could not be confirmed. Preserve the crop when retrying records. Offer **Open Settings** when the crop list is empty and **Open Spreadsheet** when a crop has no saved records. A crop with no chartable configured fields gets a Settings action. Missing yield or revenue leaves other usable views rendered.

### Accessibility and performance

- Label the Analytics panel from its tab. Order the DOM as filters, summary, trend, areas, comparison. Give each section a heading and each control an accessible label and visible focus. Use standard buttons for panel switching and paging, with the selected view exposed by `aria-pressed`. Use a short polite status announcement when a filter changes. Let keyboard, touch and pointer users access the same values through labeled controls and data disclosures. Charts do not depend on hover to operate.
- Set responsive chart containers to an explicit height and `min-width: 0`. Disable chart mount animations and respect reduced-motion preference for the Analytics transition. Use `tabular-nums`, symbols and text for critical comparisons. Verify 4.5:1 for normal text and 3:1 for meaningful chart lines and control outlines in supported themes. Use a stronger theme-aware neutral if the raw accent or outline fails the contrast check.
- Keep the current dynamic Analytics import. Build formulas once per saved period per model revision. Plot a single series with at most 12 points, render at most eight ranked areas at a time, and mount trend tables only when expanded. Filters cause no network requests and toggling the area panel never recalculates the crop’s formulas.

## Files to change

| File                                                                  | Action            | Responsibility                                                                                                                                        |
| --------------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/crop-history/AdminView.tsx`                              | Modify            | Pass shared crop and period order, record status and retry, and tab actions. Label the Analytics panel and respect reduced motion for its transition. |
| `src/modules/crop-history/AnalyticsTab.tsx`                           | Replace internals | Filter controls, defaults and selection validation, model integration and page layout.                                                                |
| `src/modules/crop-history/components/analytics/AnalyticsOverview.tsx` | Add               | Summary tiles and selected period coverage.                                                                                                           |
| `src/modules/crop-history/components/analytics/AnalyticsTrend.tsx`    | Add               | Single-series plot, plot paging, tooltip and data disclosure. Reuse in area history.                                                                  |
| `src/modules/crop-history/components/analytics/AreaAnalytics.tsx`     | Add               | Ranked horizontal figures, shared scale, paging and area-history selector.                                                                            |
| `src/modules/crop-history/components/analytics/PeriodComparison.tsx`  | Add               | Selected and baseline metric details, delta and saved notes.                                                                                          |
| `src/modules/crop-history/lib/analytics-data.ts`                      | Add               | Metric resolution, saved record availability, typed model, area ranking and selection projections.                                                    |
| `src/modules/crop-history/lib/analytics-format.ts`                    | Add               | Values, compact axis ticks and delta calculation/presentation shared by the panels.                                                                   |
| `src/modules/crop-history/lib/source-aggregates.ts`                   | Add               | Numeric presence and the shared sum or average contract.                                                                                              |
| `src/modules/crop-history/SpreadsheetTab.tsx`                         | Modify            | Reuse the aggregate helper while retaining existing empty-value display and editing behavior.                                                         |
| `src/modules/crop-history/FormulaEngine.ts`                           | Modify            | Add diagnostic evaluation using the existing resolver and leave the legacy numeric entry point intact.                                                |
| `src/modules/crop-history/README.md`                                  | Modify            | Document filters, value coverage, calculation status and area drill-down.                                                                             |
| `src/modules/crop-history/__tests__/analytics-data.test.ts`           | Add               | Aggregates, availability, ordering, chart projections and formatting regressions.                                                                     |
| `src/modules/crop-history/__tests__/AnalyticsTab.test.tsx`            | Add               | Dashboard controls, accessible values and degraded states. Use a file-local Recharts mock for rendering assertions.                                   |
| `src/modules/crop-history/__tests__/FormulaEngine.test.ts`            | Extend            | Diagnostic behavior and legacy compatibility with the same formulas.                                                                                  |
| `src/modules/crop-history/__tests__/AdminView.test.tsx`               | Extend            | Tab integration, crop synchronization, load failure and retry. Reset the settings fetch cache between test cases.                                     |

## Implementation phases

1. **Make the data reliable.** Add the source aggregate helper and its regression tests. Wire the Spreadsheet’s existing rollups to it. Add diagnostic formula tests and the opt-in evaluator. Lock expected numeric compatibility for successful formulas and existing callers.
2. **Build the Analytics model.** Add `analytics-data.ts` and `analytics-format.ts`. Exercise the complete fixture in the unit suite, including an area field using average, a missing price, explicit zeros, a negative calculation and a custom period order. Verify that selecting any metric leaves period and baseline consistent across views.
3. **Replace the Analytics workspace.** Connect the AdminView props and selection. Implement overview, trend, area ranking and drill-down, then the comparison table. Wire setup actions, error recovery, chart data, and narrow-screen behavior. Update the module README and integration tests.
4. **Verify before merge.** Run the focused suites and repository checks. Inspect the default Areca experience and the comparison and area-history flows in a real browser. Fix issues in layout, coverage text and chart behavior against the acceptance checks below.

## Testing plan

| Test                              | File or command                                              | Purpose                                                                                                                                                                                                                                                                |
| --------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Model, formatting and projections | `src/modules/crop-history/__tests__/analytics-data.test.ts`  | Preserve caller order, isolate identical labels, detect duplicates, distinguish zero from missing, match Spreadsheet averages, calculate delta and `%` correctly, and keep ranges, paging and ranking deterministic with 120 periods and 50 areas.                     |
| Calculator                        | `src/modules/crop-history/__tests__/FormulaEngine.test.ts`   | Test absent source and price, partial area coverage, dependency chaining and collisions, true zero, no weights, invalid division and legacy fallbacks. Confirm a downstream formula inherits a missing or invalid upstream result only when it references that result. |
| Analytics interactions            | `src/modules/crop-history/__tests__/AnalyticsTab.test.tsx`   | Select period/metric/baseline, use **None** and reset, switch to area history, page charts and rows, expand values and notes, handle a deleted selection and validate chart series/axis props. Assert text and accessible controls with the local mock.                |
| Admin integration                 | `src/modules/crop-history/__tests__/AdminView.test.tsx`      | Select a crop in Spreadsheet, see it in Analytics, and switch back after changing it in Analytics. Test setup states and content-fetch failure followed by successful retry, with no extra GET during filter interactions.                                             |
| Module and full repo checks       | `pnpm test src/modules/crop-history` and `pnpm check`        | Run existing Spreadsheet, downloads and widget tests alongside the new Analytics tests, then lint, typecheck, build and test. Format changed files with `pnpm exec prettier --write <changed files>`.                                                                  |
| Visual and interaction check      | Playwright MCP at `http://localhost:3091/admin/crop-history` | See the screenshot regression and walkthrough below using a disposable dataset. Capture desktop and mobile views with the default theme in light and dark mode and spot-check a second theme.                                                                          |

### Screenshot regression and acceptance checks

Use synthetic Areca records in a disposable environment, with the same shape as the screenshot. Configure **Weight** in `kg`, **Avg Price** in `₹/kg`, and **Total Amount** as `SUM(weight) * avg_price`. Use an explicit price of 300 in `2025-26` and omit it in `2026-27`. These fixture figures are illustrative.

| Period  | Old Home | Balehalli Thota | Raki Mane | Total kg |
| ------- | -------: | --------------: | --------: | -------: |
| 2021-22 |    2,100 |           1,700 |     1,500 |    5,300 |
| 2022-23 |    2,000 |           1,800 |     1,200 |    5,000 |
| 2023-24 |    2,200 |           1,650 |     1,500 |    5,350 |
| 2024-25 |    2,800 |           3,250 |       800 |    6,850 |
| 2025-26 |    1,850 |           1,900 |       425 |    4,175 |
| 2026-27 |      250 |             600 |       100 |      950 |

- The first view shows `950 kg`, a `−3,225 kg` (`−77.2%`) change against `2025-26`, and Balehalli Thota at `600 kg`. The revenue card shows **Unavailable** for `2026-27`. In the **Total Amount** trend, `2025-26` reads `₹12,52,500` and `2026-27` is a gap. The Weight trend has one point per season in the configured order. Three directly labeled area rows each show the correct pair of season values.
- Switch baseline to `2024-25`, then **None**. Confirm the bars, headings and comparison update together. Open Balehalli Thota history and recover all six exact values from the disclosure. Edit and save a period in the Spreadsheet, then revisit Analytics and check that the updated value appears. Reorder periods in a separate fixture and verify identical ordering in both tabs.
- Check at desktop widths 1,440 and 1,280 px, plus 768 and 375 px. The browser page has no horizontal overflow, plotted ticks and tooltips stay readable, and the comparison table scrolls within its own region when needed. Tab through the controls, open chart data with the keyboard, repeat on touch, and inspect the page with reduced motion. Use the browser console to check for Recharts layout warnings and runtime errors.

## Edge cases

- With one period, show a single plotted observation and a one-period comparison table. With every metric unavailable, show the selected period and its reason rather than an empty plot. With no configured areas, still offer valid period inputs and standalone calculations.
- For legacy custom labels, punctuation and very long names, preserve full display values in the labeled select options and tables. Prior labels can be arbitrary strings. Use exact saved keys and apply the Spreadsheet’s order throughout.
- If a new area is added or an area has no historical entry, mark its historical cells unrecorded and show coverage. When an area is removed from configuration, use the configured area set, as Spreadsheet does. Do not reconstruct historical area membership from absent input values.
- To verify degradation and recovery, add a duplicate period, an invalid formula with a dependent formula, a negative period value, an all-zero field, and an area absent in one season. These cases must be distinguishable in both graphical and textual views. A settings-load failure must show recovery actions before any empty setup instruction.

## Risks and mitigations

- Visible figures can change because the old tab treated missing values as zero and summed fields configured as averages. Explain coverage in the UI and verify sum/average parity with the Spreadsheet. The download total logic may still sum a field that the Spreadsheet averages. Use the Spreadsheet as the reference for this release.
- Formula diagnostics can affect code shared with other surfaces. Exercise legacy callers with the existing tests and verify the new behavior through the separate entry point. Keep the shared arithmetic parser and original numeric fallbacks in use for legacy callers.
- The installed Recharts mock hides clipping, resize, and real tooltip issues. Require Playwright verification with the actual plot before merge. Keep chart rendering bounded and avoid drawing six simultaneous series again as more periods are added.

## Rollout and rollback

Ship the redesign as a single reviewable change through the normal app deployment. Release after the disposable Areca fixture and a second mixed-unit fixture pass the browser walkthrough. Deploy against the current database records and settings. If a release issue appears, revert the Analytics change and its helper wiring together.

## Non-goals

- Crop record entry, period locking, public sharing, exports, dashboard widget analytics, CLI behavior and server endpoints are outside the scope of this overhaul.
- Harvest-completion tracking, area-normalized yield, profitability assumptions, trend forecasts and cross-crop reporting are separate features.

## Implementer handoff checklist

- [ ] Screenshot fixture produces the expected figures, direct area labels and one readable, unit-aware series per trend.
- [ ] Crop selection, period ordering, filters, comparison and area drill-down work through the real admin route.
- [ ] Zero, missing, partial, ambiguous and invalid values have consistent treatment in cards, charts and tables.
- [ ] Existing Spreadsheet and calculator behavior passes regression tests.
- [ ] Responsive layout, themes, browser interactions, keyboard and exact-value access meet the acceptance checks.
- [ ] Crop History tests and `pnpm check` pass before merge.
