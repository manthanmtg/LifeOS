import {
  SharedCropHeader,
  SharedCropNavigation,
  SeasonPicker,
  CropInput,
  cropQuery,
} from "./SharedCropNavigation";
import { AutoSubmitSelect } from "./AutoSubmitSelect";
import { SharedCropLink, SharedCropReportShell } from "./SharedCropReportShell";
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  Layers,
  Sprout,
  MapPin,
  Minus,
  Table2,
} from "lucide-react";
import {
  compactDifference,
  difference,
  sameCoverage,
  type Report,
  type SharedPeriod,
  type Figure,
} from "../lib/shared-view";

function Figures({ title, figures }: { title: string; figures: Figure[] }) {
  if (!figures.length) return null;
  return (
    <div data-figure-group="">
      <h3>{title}</h3>
      <dl>
        {figures.map((f, i) => (
          <div key={i}>
            <dt>{f.name}</dt>
            <dd>{f.display ?? "No value"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Coverage({
  period,
  show = false,
}: {
  period: SharedPeriod;
  show?: boolean;
}) {
  const count = period.yield?.recorded;
  return count !== undefined && (show || count < period.areas.length) ? (
    <p data-coverage="">
      <span>Recorded in </span>
      {count} of {period.areas.length}{" "}
      {period.areas.length === 1 ? "area" : "areas"}
    </p>
  ) : null;
}

function YieldPair({
  current,
  other,
  comparable,
}: {
  current: SharedPeriod;
  other: SharedPeriod;
  comparable: boolean;
}) {
  const matches = sameCoverage(current, other);
  const max = Math.max(current.yield?.value ?? 0, other.yield?.value ?? 0);
  const plot =
    max > 0 &&
    (current.yield?.value ?? -1) >= 0 &&
    (other.yield?.value ?? -1) >= 0;
  const delta =
    comparable && matches
      ? difference(current.yield, other.yield, other.label)
      : null;
  const isSame = Boolean(delta?.startsWith("Same"));
  const isUp =
    !isSame && (current.yield?.value ?? 0) > (other.yield?.value ?? 0);
  const direction = isSame ? "same" : isUp ? "up" : "down";
  const Icon = isSame ? Minus : isUp ? ArrowUpRight : ArrowDownRight;

  return (
    <>
      <div data-pair="">
        {[other, current].map((p) => {
          const isCurrent = p === current;
          return (
            <div key={p.label} data-pair-tile={isCurrent ? "current" : "other"}>
              <div data-pair-label="">
                <span>{p.label}</span>
                {isCurrent && <span data-tag="">Viewing</span>}
              </div>
              <p data-pair-value="">
                {p.yield?.display ?? "No yield recorded"}
              </p>
              {plot && (
                <div data-bar="" aria-hidden="true">
                  <span
                    style={{ width: ((p.yield?.value ?? 0) / max) * 100 + "%" }}
                  />
                </div>
              )}
              <Coverage period={p} show={!matches} />
            </div>
          );
        })}
      </div>
      {!matches && (
        <p data-warning="">Some areas are missing from one season.</p>
      )}
      {delta && (
        <p data-change={direction}>
          <Icon aria-hidden="true" />
          <span>{delta}</span>
        </p>
      )}
    </>
  );
}

export function SharedCropHistoryEasyRead({
  report,
  base,
}: {
  report: Report;
  base: string;
}) {
  const {
    name,
    periods: [current, other],
    labels,
    chronological,
    missing,
  } = report;
  const field = current.yield;
  const season = current.label;
  const canCompare = labels.length > 1 && Boolean(field);
  const currency = current.calculated.find((f) => f.format === "currency");
  const maxYield = current.areas.reduce(
    (max, a) => Math.max(max, a.yield?.value ?? 0),
    0,
  );
  const showBars =
    maxYield > 0 && current.areas.every((a) => (a.yield?.value ?? 0) >= 0);
  const extraTotals = current.totals.filter((f) => f !== current.yield);
  const highlights = [
    ...current.calculated.filter((f) => f !== currency),
    ...current.summary,
  ];
  const hasSummary =
    highlights.length > 0 ||
    extraTotals.length > 0 ||
    current.notes !== undefined;
  const hasExtraAreaFigures = current.areas.some((a) => a.figures.length > 1);
  const analyticsHref = base + "/analytics" + cropQuery(report, {});
  const spreadsheetHref = base + cropQuery(report, { through: season });

  return (
    <SharedCropReportShell
      active="easy"
      hasCrops={report.choices.length > 1}
      header={
        <SharedCropHeader
          name={name}
          active="easy"
          analyticsHref={analyticsHref}
          spreadsheetHref={spreadsheetHref}
        />
      }
    >
      <div data-controls="">
        <SharedCropNavigation report={report} />
        <SeasonPicker report={report} season={season} />
      </div>
      {missing && <p role="status">That season is no longer available.</p>}
      <div data-overview="">
        <section data-harvest="">
          <div data-hero="">
            <div data-hero-meta="">
              <span data-pill="">
                <Sprout aria-hidden="true" />
                {labels.length === 1
                  ? "Only saved season"
                  : chronological && labels[0] === season
                    ? "Latest season"
                    : "Saved season"}
              </span>
              {field && field.name.trim().toLowerCase() !== "yield" && (
                <span data-pill="">{field.name}</span>
              )}
            </div>
            <div data-headlines="">
              <div>
                <h2>
                  {field
                    ? field.average
                      ? "Average yield per area"
                      : "Yield"
                    : "Figures"}{" "}
                  for {season}
                </h2>
                {field ? (
                  <>
                    {field.display !== null ? (
                      <strong data-hero-value="">{field.display}</strong>
                    ) : (
                      <p data-muted="">No yield recorded</p>
                    )}
                    <Coverage period={current} />
                  </>
                ) : (
                  <p data-muted="">Yield is unavailable for this crop</p>
                )}
              </div>
              {currency && (
                <div>
                  <h2>{currency.name}</h2>
                  <strong data-hero-value="">
                    {currency.display ?? "No value"}
                  </strong>
                </div>
              )}
            </div>
          </div>
          {canCompare && (
            <div data-compare="">
              <div data-section-head="">
                <form method="get" data-inline-form="">
                  <CropInput report={report} />
                  <input type="hidden" name="season" value={season} />
                  <label htmlFor="compare">Compare with</label>
                  <AutoSubmitSelect
                    id="compare"
                    name="compare"
                    key={other?.label ?? ""}
                    defaultValue={other?.label ?? ""}
                  >
                    <option value="">No comparison</option>
                    {labels
                      .filter((label) => label !== season)
                      .map((label) => (
                        <option key={label}>{label}</option>
                      ))}
                  </AutoSubmitSelect>
                  <button type="submit" data-go="">
                    Go
                  </button>
                </form>
                {other && (
                  <SharedCropLink
                    data-swap=""
                    href={cropQuery(report, {
                      season: other.label,
                      compare: season,
                    })}
                  >
                    <ArrowLeftRight aria-hidden="true" />
                    <span>View {other.label}</span>
                  </SharedCropLink>
                )}
              </div>
              {other ? (
                <YieldPair
                  current={current}
                  other={other}
                  comparable={chronological}
                />
              ) : (
                <p data-muted="">
                  Select a season above to compare figures side by side.
                </p>
              )}
            </div>
          )}
        </section>

        {field && current.areas.length > 0 && (
          <section data-areas="">
            <div data-section-head="">
              <h2>
                <MapPin aria-hidden="true" />
                Yield by area
              </h2>
              <span data-pill="">
                {current.areas.length}{" "}
                {current.areas.length === 1 ? "area" : "areas"}
              </span>
            </div>
            <ul data-area-list="">
              {current.areas.map((a, i) => {
                const otherYield = other?.areas[i]?.yield ?? null;
                const areaDelta =
                  other && chronological
                    ? compactDifference(a.yield, otherYield)
                    : null;
                return (
                  <li key={i} data-area-item="">
                    <div data-area-main="">
                      <span data-area-name="">{a.name}</span>
                      <span data-area-value="">
                        {a.yield?.display ?? "No yield recorded"}
                      </span>
                    </div>
                    {showBars && a.yield?.value != null && (
                      <div data-bar="" aria-hidden="true">
                        <span
                          style={{
                            width: (a.yield.value / maxYield) * 100 + "%",
                          }}
                        />
                      </div>
                    )}
                    {other && (
                      <div data-area-sub="">
                        <span>
                          {other.label}:{" "}
                          {otherYield?.display ?? "No yield recorded"}
                        </span>
                        {areaDelta && (
                          <span data-delta={areaDelta.direction}>
                            {areaDelta.text}
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {hasExtraAreaFigures && (
              <details data-sub-details="">
                <summary>
                  All area figures
                  <ChevronDown aria-hidden="true" />
                </summary>
                {current.areas.map((a, i) => (
                  <Figures key={i} title={a.name} figures={a.figures} />
                ))}
              </details>
            )}
          </section>
        )}
      </div>
      {hasSummary && (
        <section data-summary="">
          <h2>
            <Layers aria-hidden="true" />
            Season summary
          </h2>
          {highlights.length > 0 && (
            <div data-kpi-grid="">
              {highlights.map((f, i) => (
                <div key={i} data-kpi-card="">
                  <span data-kpi-label="">{f.name}</span>
                  <span data-kpi-value="">{f.display ?? "No value"}</span>
                </div>
              ))}
            </div>
          )}
          <Figures
            title="Across areas"
            figures={extraTotals.map((f) => ({
              ...f,
              name: f.name + (f.average ? " (average)" : " (total)"),
            }))}
          />
          {current.notes !== undefined && (
            <div data-notes="">
              <h3>Notes</h3>
              <p className="whitespace-pre-wrap">
                {current.notes || "No notes"}
              </p>
            </div>
          )}
        </section>
      )}

      {!field && current.areas.length > 0 && (
        <details open data-area-details="">
          <summary>Area figures</summary>
          {current.areas.map((a, i) => (
            <Figures key={i} title={a.name} figures={a.figures} />
          ))}
        </details>
      )}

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
