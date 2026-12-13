import {
  SharedCropHeader,
  SharedCropNavigation,
  cropQuery,
} from "./SharedCropNavigation";
import { SharedCropLink, SharedCropReportShell } from "./SharedCropReportShell";
import { SharedCropAnalyticsCharts } from "./SharedCropAnalyticsCharts";
import { Minus, Plus, Table2 } from "lucide-react";
import type { Report } from "../lib/shared-view";

export function SharedCropHistoryAnalytics({
  report,
  base,
}: {
  report: Report;
  base: string;
}) {
  const { name, periods, labels, chronological } = report;
  const totalSeasons = labels.length;
  const shownCount = periods.length;
  const latest = periods.at(-1)?.label;
  const firstShown = periods[0]?.label;
  const canDecrease = shownCount > 1;
  const canIncrease = shownCount < totalSeasons;

  const presets = Array.from(
    new Set(
      [3, 5, 10, totalSeasons].filter((n) => n >= 1 && n <= totalSeasons),
    ),
  ).sort((a, b) => a - b);

  const easyHref =
    base + "/easy" + cropQuery(report, latest ? { season: latest } : {});
  const spreadsheetHref =
    base + cropQuery(report, latest ? { through: latest } : {});

  return (
    <SharedCropReportShell
      active="analytics"
      hasCrops={report.choices.length > 1}
      header={
        <SharedCropHeader
          name={name}
          active="analytics"
          easyHref={easyHref}
          spreadsheetHref={spreadsheetHref}
        />
      }
    >
      <SharedCropNavigation report={report} />

      {totalSeasons > 1 && (
        <section aria-label="Seasons counter" data-counter-bar="">
          <div data-counter-info="">
            <h2>Seasons in view</h2>
            <p data-muted="">
              {firstShown === latest
                ? `Season ${latest}`
                : `${firstShown} to ${latest}`}{" "}
              · {totalSeasons} saved
            </p>
          </div>
          <div data-counter-controls="">
            <div data-counter="">
              {canDecrease ? (
                <SharedCropLink
                  href={cropQuery(report, {
                    seasons: String(shownCount - 1),
                  })}
                  aria-label="Show fewer seasons"
                  data-counter-btn=""
                >
                  <Minus aria-hidden="true" />
                </SharedCropLink>
              ) : (
                <span
                  aria-disabled="true"
                  aria-label="Show fewer seasons"
                  data-counter-btn=""
                >
                  <Minus aria-hidden="true" />
                </span>
              )}
              <span data-counter-value="" aria-live="polite">
                <strong>{shownCount}</strong>
                <span>{shownCount === 1 ? "season" : "seasons"}</span>
              </span>
              {canIncrease ? (
                <SharedCropLink
                  href={cropQuery(report, {
                    seasons: String(shownCount + 1),
                  })}
                  aria-label="Show more seasons"
                  data-counter-btn=""
                >
                  <Plus aria-hidden="true" />
                </SharedCropLink>
              ) : (
                <span
                  aria-disabled="true"
                  aria-label="Show more seasons"
                  data-counter-btn=""
                >
                  <Plus aria-hidden="true" />
                </span>
              )}
            </div>
            {presets.length > 1 && (
              <div data-presets="" aria-label="Quick season range">
                {presets.map((n) => (
                  <SharedCropLink
                    key={n}
                    href={cropQuery(report, { seasons: String(n) })}
                    aria-current={n === shownCount ? "true" : undefined}
                    data-preset=""
                  >
                    {n === totalSeasons && n !== 3 && n !== 5 && n !== 10
                      ? `All (${n})`
                      : n}
                  </SharedCropLink>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <SharedCropAnalyticsCharts
        key={report.cropKey ?? name}
        periods={periods}
        chronological={chronological}
      />

      <footer data-report-footer="">
        <span>Read-only · Saved seasons only</span>
        <SharedCropLink href={spreadsheetHref} targetView="spreadsheet">
          <Table2 aria-hidden="true" />
          Open spreadsheet view
        </SharedCropLink>
      </footer>
    </SharedCropReportShell>
  );
}
