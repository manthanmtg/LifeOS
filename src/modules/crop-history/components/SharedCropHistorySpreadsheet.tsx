import {
  SharedCropNavigation,
  CropInput,
  cropQuery,
} from "./SharedCropNavigation";
import { ArrowLeft, ArrowRight, BookOpen, Wheat } from "lucide-react";
import type { Report, SharedPeriod, Figure } from "../lib/shared-view";

export function SharedCropHistorySpreadsheet({
  report,
  base,
}: {
  report: Report;
  base: string;
}) {
  const { name, labels, periods, missing } = report;
  const first = periods[0];
  const last = periods[periods.length - 1].label;
  const end = labels.indexOf(last) + 1;
  const start = end - periods.length;
  const through = (index: number) =>
    cropQuery(report, { through: labels[index] });
  function row(
    label: string,
    cell: (p: SharedPeriod) => string | null | undefined,
    key: number,
  ) {
    return (
      <tr key={key}>
        <th scope="row">{label}</th>
        {periods.map((p) => (
          <td key={p.label}>
            {cell(p) || (
              <>
                <span aria-hidden="true">—</span>
                <span className="sr-only">No value</span>
              </>
            )}
          </td>
        ))}
      </tr>
    );
  }
  function group(
    title: string,
    fields: (p: SharedPeriod) => Figure[],
    area = false,
  ) {
    if (!fields(first).length) return null;
    return (
      <tbody key={title}>
        <tr>
          <th scope="rowgroup" colSpan={periods.length + 1}>
            <span>{title}</span>
          </th>
        </tr>
        {fields(first).map((f, i) =>
          row(
            f.name +
              (area
                ? first.totals[i].average
                  ? " (average)"
                  : " (total)"
                : "") +
              (f.unit ? " · " + f.unit : ""),
            (p) => fields(p)[i].display,
            i,
          ),
        )}
      </tbody>
    );
  }
  return (
    <article data-sheet="">
      <header>
        <Wheat aria-hidden="true" />
        <h1>{name} crop history</h1>
        <a href={base + "/easy" + cropQuery(report, { season: last })}>
          <BookOpen aria-hidden="true" />
          Open Easy Read
        </a>
      </header>
      <SharedCropNavigation report={report} />
      {missing && <p role="status">That season is no longer available.</p>}
      <nav aria-label="Spreadsheet periods">
        {start > 0 ? (
          <a href={through(start - 1)}>
            <ArrowLeft aria-hidden="true" />
            Earlier periods
          </a>
        ) : (
          <span aria-disabled="true">Earlier periods</span>
        )}
        {end < labels.length ? (
          <a href={through(Math.min(end + 3, labels.length - 1))}>
            Later periods
            <ArrowRight aria-hidden="true" />
          </a>
        ) : (
          <span aria-disabled="true">Later periods</span>
        )}
        <form method="get">
          <CropInput report={report} />
          <label htmlFor="through">Go to season</label>
          <select name="through" defaultValue={last} id="through">
            {labels.map((label) => (
              <option key={label}>{label}</option>
            ))}
          </select>
          <button>Show periods</button>
        </form>
      </nav>
      <p data-hint="">
        Scroll across for more periods, or use Easy Read to see one season
        without scrolling.
      </p>
      <div role="region" aria-label="Crop history table" tabIndex={0}>
        <table>
          <caption>
            Saved periods {start + 1}–{end} of {labels.length}
          </caption>
          <thead>
            <tr>
              <th scope="col">Field</th>
              {periods.map((p) => (
                <th key={p.label} scope="col">
                  {p.label}
                </th>
              ))}
            </tr>
          </thead>
          {first.areas.map((a, i) =>
            group("By area · " + a.name, (p) => p.areas[i].figures),
          )}
          {group("Across areas", (p) => p.totals, true)}
          {group("Period figures", (p) => p.summary)}
          {group("Calculated figures", (p) => p.calculated)}
          {first.notes !== undefined && (
            <tbody>{row("Notes", (p) => p.notes, 0)}</tbody>
          )}
        </table>
      </div>
    </article>
  );
}
