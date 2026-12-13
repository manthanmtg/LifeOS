import { BookOpen, Table2, Wheat } from "lucide-react";
import type { Report } from "../lib/shared-view";
import { AutoSubmitSelect } from "./AutoSubmitSelect";

export function cropQuery(report: Report, params: Record<string, string>) {
  return (
    "?" +
    new URLSearchParams({
      ...(report.cropKey ? { crop: report.cropKey } : {}),
      ...params,
    })
  );
}

export function CropInput({ report }: { report: Report }) {
  return report.cropKey ? (
    <input type="hidden" name="crop" value={report.cropKey} />
  ) : null;
}

export function SharedCropHeader({
  name,
  active,
  easyHref,
  spreadsheetHref,
}: {
  name: string;
  active: "easy" | "spreadsheet";
  easyHref?: string;
  spreadsheetHref?: string;
}) {
  return (
    <header data-top="">
      <div data-brand="">
        <span data-badge="" aria-hidden="true">
          <Wheat />
        </span>
        <div>
          <p data-eyebrow="">Read-only crop report</p>
          <h1>{name ? name + " crop history" : "Crop history"}</h1>
        </div>
      </div>
      {(easyHref || spreadsheetHref) && (
        <nav aria-label="Report view" data-views="">
          {active === "easy" ? (
            <span aria-current="page" data-view-active="">
              <BookOpen aria-hidden="true" />
              Easy Read
            </span>
          ) : (
            <a href={easyHref} data-view-link="">
              <BookOpen aria-hidden="true" />
              Open Easy Read
            </a>
          )}
          {active === "spreadsheet" ? (
            <span aria-current="page" data-view-active="">
              <Table2 aria-hidden="true" />
              Spreadsheet
            </span>
          ) : (
            <a href={spreadsheetHref} data-view-link="">
              <Table2 aria-hidden="true" />
              Spreadsheet
            </a>
          )}
        </nav>
      )}
    </header>
  );
}

export function SharedCropNavigation({ report }: { report: Report }) {
  const { choices, cropKey } = report;
  if (choices.length < 2) return null;
  if (choices.length > 6) {
    return (
      <form method="get" data-crops-form="">
        <label htmlFor="crop">Crop</label>
        <AutoSubmitSelect
          name="crop"
          id="crop"
          key={cropKey}
          defaultValue={cropKey}
        >
          {choices.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name} ({c.count})
            </option>
          ))}
        </AutoSubmitSelect>
        <button type="submit" data-go="">
          Go
        </button>
      </form>
    );
  }
  return (
    <nav aria-label="Choose crop" data-crops="">
      {choices.map((c) => (
        <a
          key={c.key}
          href={"?crop=" + c.key}
          aria-current={c.key === cropKey ? "page" : undefined}
        >
          <strong>{c.name}</strong>
          <span
            aria-label={`${c.count} ${c.count === 1 ? "season" : "seasons"}`}
          >
            {c.count}
          </span>
        </a>
      ))}
    </nav>
  );
}
