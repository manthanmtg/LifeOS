import {
  SharedCropHeader,
  SharedCropNavigation,
  CropInput,
  cropQuery,
} from "./SharedCropNavigation";
import { AutoSubmitSelect } from "./AutoSubmitSelect";
import { SharedCropLink, SharedCropReportShell } from "./SharedCropReportShell";
import { ArrowLeft, ArrowRight } from "lucide-react";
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
  const easyHref = base + "/easy" + cropQuery(report, { season: last });
  const analyticsHref = base + "/analytics" + cropQuery(report, {});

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
    <SharedCropReportShell
      active="spreadsheet"
      hasCrops={report.choices.length > 1}
      header={
        <SharedCropHeader
          name={name}
          active="spreadsheet"
          easyHref={easyHref}
          analyticsHref={analyticsHref}
        />
      }
    >
      <SharedCropNavigation report={report} />
      {missing && <p role="status">That season is no longer available.</p>}
      <nav aria-label="Spreadsheet periods" data-toolbar="">
        <div data-step-nav="">
          {start > 0 ? (
            <SharedCropLink href={through(start - 1)} data-step="">
              <ArrowLeft aria-hidden="true" />
              <span>Earlier periods</span>
            </SharedCropLink>
          ) : (
            <span aria-disabled="true" data-step="">
              <ArrowLeft aria-hidden="true" />
              <span>Earlier periods</span>
            </span>
          )}
          {end < labels.length ? (
            <SharedCropLink
              href={through(Math.min(end + 3, labels.length - 1))}
              data-step=""
            >
              <span>Later periods</span>
              <ArrowRight aria-hidden="true" />
            </SharedCropLink>
          ) : (
            <span aria-disabled="true" data-step="">
              <span>Later periods</span>
              <ArrowRight aria-hidden="true" />
            </span>
          )}
        </div>
        <form method="get" data-inline-form="">
          <CropInput report={report} />
          <label htmlFor="through">Go to season</label>
          <AutoSubmitSelect
            name="through"
            key={last}
            defaultValue={last}
            id="through"
          >
            {labels.map((label) => (
              <option key={label}>{label}</option>
            ))}
          </AutoSubmitSelect>
          <button type="submit" data-go="">
            Go
          </button>
        </form>
      </nav>
      <p data-hint="">
        Swipe sideways for more periods, or open Easy Read for one season at a
        time.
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
    </SharedCropReportShell>
  );
}
