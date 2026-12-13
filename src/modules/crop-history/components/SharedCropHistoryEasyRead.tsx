import {
  SharedCropHeader,
  SharedCropNavigation,
  CropInput,
  cropQuery,
} from "./SharedCropNavigation";
import { AutoSubmitSelect } from "./AutoSubmitSelect";
import { SharedCropLink, SharedCropReportShell } from "./SharedCropReportShell";
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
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
      Recorded in {count} of {period.areas.length} areas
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
  const seasonIndex = labels.indexOf(season);
  const newerLabel = seasonIndex > 0 ? labels[seasonIndex - 1] : undefined;
  const olderLabel =
    seasonIndex >= 0 && seasonIndex < labels.length - 1
      ? labels[seasonIndex + 1]
      : undefined;
  const extraTotals = current.totals.filter((f) => f !== current.yield);
  const highlights = [...current.calculated, ...current.summary];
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
      <SharedCropNavigation report={report} />
      {missing && <p role="status">That season is no longer available.</p>}

      {labels.length > 1 && (
        <section aria-label="Season navigation" data-toolbar="">
          <form method="get" data-inline-form="">
            <CropInput report={report} />
            <label htmlFor="season">Season</label>
            <AutoSubmitSelect
              id="season"
              name="season"
              key={season}
              defaultValue={season}
            >
              {labels.map((label) => (
                <option key={label}>{label}</option>
              ))}
            </AutoSubmitSelect>
            <button type="submit" data-go="">
              Go
            </button>
          </form>
          <div data-step-nav="">
            {olderLabel ? (
              <SharedCropLink
                href={cropQuery(report, { season: olderLabel })}
                aria-label={"Older season: " + olderLabel}
                data-step=""
              >
                <ChevronLeft aria-hidden="true" />
                <span>{olderLabel}</span>
              </SharedCropLink>
            ) : (
              <span aria-disabled="true" data-step="">
                <ChevronLeft aria-hidden="true" />
                <span>Older</span>
              </span>
            )}
            {newerLabel ? (
              <SharedCropLink
                href={cropQuery(report, { season: newerLabel })}
                aria-label={"Newer season: " + newerLabel}
                data-step=""
              >
                <span>{newerLabel}</span>
                <ChevronRight aria-hidden="true" />
              </SharedCropLink>
            ) : (
              <span aria-disabled="true" data-step="">
                <span>Newer</span>
                <ChevronRight aria-hidden="true" />
              </span>
            )}
          </div>
        </section>
      )}

      <section data-hero="">
        <div data-hero-meta="">
          <span data-pill="">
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
      </section>

      {canCompare && (
        <section data-compare="">
          <div data-section-head="">
            <h2>
              {other
                ? "Compared with " + other.label
                : "Compare with another season"}
            </h2>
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
          </div>
          {other ? (
            <>
              <YieldPair
                current={current}
                other={other}
                comparable={chronological}
              />
              <nav aria-label="Compare seasons">
                <SharedCropLink
                  data-action=""
                  href={cropQuery(report, {
                    season: other.label,
                    compare: season,
                  })}
                >
                  <ArrowLeftRight aria-hidden="true" />
                  View {other.label}
                </SharedCropLink>
              </nav>
            </>
          ) : (
            <p data-muted="">
              Select a season above to compare figures side by side.
            </p>
          )}
        </section>
      )}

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
              <summary>All area figures</summary>
              {current.areas.map((a, i) => (
                <Figures key={i} title={a.name} figures={a.figures} />
              ))}
            </details>
          )}
        </section>
      )}

      {hasSummary && (
        <section data-summary="">
          <h2>Season summary</h2>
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
