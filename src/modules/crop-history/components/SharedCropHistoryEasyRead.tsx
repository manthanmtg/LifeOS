import {
  SharedCropNavigation,
  CropInput,
  cropQuery,
} from "./SharedCropNavigation";
import {
  ArrowDownRight,
  ArrowUpRight,
  ArrowLeftRight,
  MapPin,
  Table2,
  Wheat,
} from "lucide-react";
import {
  difference,
  sameCoverage,
  type Report,
  type SharedPeriod,
  type Figure,
} from "../lib/shared-view";

function Figures({ title, figures }: { title: string; figures: Figure[] }) {
  if (!figures.length) return null;
  return (
    <div>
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
    <p>
      Recorded in {count} of {period.areas.length} areas
    </p>
  ) : null;
}
function YieldPair({
  current,
  other,
  index,
  comparable,
}: {
  current: SharedPeriod;
  other: SharedPeriod;
  index?: number;
  comparable: boolean;
}) {
  const matches = index !== undefined || sameCoverage(current, other);
  const field = (period: SharedPeriod) =>
    index === undefined ? period.yield : period.areas[index].yield;
  const delta =
    comparable && matches
      ? difference(field(current), field(other), other.label)
      : null;
  const Icon =
    (field(current)?.value ?? 0) > (field(other)?.value ?? 0)
      ? ArrowUpRight
      : ArrowDownRight;
  return (
    <>
      <dl>
        {[other, current].map((p) => (
          <div key={p.label}>
            <dt>{p.label}</dt>
            <dd>
              {field(p)?.display ?? "No yield recorded"}
              {index === undefined && <Coverage period={p} show={!matches} />}
            </dd>
          </div>
        ))}
      </dl>
      {!matches && (
        <p data-warning="">Some areas are missing from one season.</p>
      )}
      {delta && (
        <p data-change="">
          {!delta.startsWith("Same") && <Icon aria-hidden="true" />}
          {delta}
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
  const canCompare = labels.length > 1 && field;
  return (
    <article>
      <header>
        <Wheat aria-hidden="true" />
        <h1>{name} crop history</h1>
      </header>
      <SharedCropNavigation report={report} />
      {missing && <p role="status">That season is no longer available.</p>}
      <section data-hero="">
        <div>
          {!chronological && <p>Saved season</p>}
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
              {field.name.trim().toLowerCase() !== "yield" && (
                <p>{field.name}</p>
              )}
              {field.display !== null ? (
                <strong>{field.display}</strong>
              ) : (
                <p>No yield recorded</p>
              )}
              <Coverage period={current} />
            </>
          ) : (
            <p>Yield is unavailable for this crop</p>
          )}
        </div>
        {labels.length > 1 && <a href="#season">Choose season</a>}
      </section>
      {labels.length === 1 && <p>Only one season is available</p>}
      {canCompare && (
        <section>
          <h2>
            {other
              ? "Compared with " + other.label
              : "Choose a season to compare"}
          </h2>
          {other && (
            <YieldPair
              current={current}
              other={other}
              comparable={chronological}
            />
          )}
          <nav aria-label="Compare seasons">
            {other && (
              <a
                data-action=""
                href={cropQuery(report, {
                  season: other.label,
                  compare: season,
                })}
              >
                <ArrowLeftRight aria-hidden="true" />
                View {other.label}
              </a>
            )}
            <a href="#compare">
              {other ? "Change comparison" : "Choose comparison"}
            </a>
          </nav>
        </section>
      )}
      {field && current.areas.length > 0 && (
        <section>
          <h2>
            <MapPin aria-hidden="true" />
            Yield by area
          </h2>
          <dl>
            {current.areas.map((a, i) => (
              <div key={i}>
                <dt>{a.name}</dt>
                <dd>{a.yield?.display ?? "No yield recorded"}</dd>
              </div>
            ))}
          </dl>
          {other && (
            <details>
              <summary>Compare areas with {other.label}</summary>
              {current.areas.map((a, i) => (
                <div key={i}>
                  <h3>{a.name}</h3>
                  <YieldPair
                    current={current}
                    other={other}
                    index={i}
                    comparable={chronological}
                  />
                </div>
              ))}
            </details>
          )}
        </section>
      )}
      <details open={!field}>
        <summary>More details</summary>
        {current.areas.map((a, i) => (
          <Figures key={i} title={a.name} figures={a.figures} />
        ))}
        <Figures
          title="Across areas"
          figures={current.totals.map((f) => ({
            ...f,
            name: f.name + (f.average ? " (average)" : " (total)"),
          }))}
        />
        <Figures title="Period figures" figures={current.summary} />
        <Figures title="Calculated figures" figures={current.calculated} />
        {current.notes !== undefined && (
          <>
            <h3>Notes</h3>
            <p className="whitespace-pre-wrap">{current.notes || "No notes"}</p>
          </>
        )}
        <a href={base + cropQuery(report, { through: season })}>
          <Table2 aria-hidden="true" />
          Open spreadsheet view
        </a>
      </details>
      {labels.length > 1 && (
        <footer>
          <form method="get">
            <CropInput report={report} />
            <label htmlFor="season">Season to view</label>
            <select id="season" name="season" defaultValue={season}>
              {labels.map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
            <button>Show season</button>
          </form>
          {field && (
            <form method="get">
              <CropInput report={report} />
              <input type="hidden" name="season" value={season} />
              <label htmlFor="compare">Compare with</label>
              <select
                id="compare"
                name="compare"
                defaultValue={other?.label ?? ""}
              >
                <option value="">No comparison</option>
                {labels
                  .filter((label) => label !== season)
                  .map((label) => (
                    <option key={label}>{label}</option>
                  ))}
              </select>
              <button>Show comparison</button>
            </form>
          )}
        </footer>
      )}
    </article>
  );
}
