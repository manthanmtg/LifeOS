import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calculator,
  CalendarDays,
  Layers,
  MapPin,
  Table2,
  type LucideIcon,
} from "lucide-react";
import {
  SharedCropHeader,
  SharedCropNavigation,
  SeasonPicker,
  cropQuery,
} from "./SharedCropNavigation";
import { SharedCropLink, SharedCropReportShell } from "./SharedCropReportShell";
import type { Report, SharedPeriod, Figure } from "../lib/shared-view";

export function SharedCropHistorySpreadsheet({
  report,
  base,
  selectedSeason,
}: {
  report: Report;
  base: string;
  selectedSeason?: string;
}) {
  const { name, labels, periods, missing } = report;
  const first = periods[0];
  const last = periods[periods.length - 1];
  const end = labels.indexOf(last.label) + 1;
  const start = end - periods.length;
  const through = (index: number) =>
    cropQuery(report, { through: labels[index] });
  // The first few choices share the same four-column window.
  const selected = periods.find((p) => p.label === selectedSeason) ?? last;
  const adjacent = periods[periods.indexOf(selected) - 1] ?? periods[1];
  const column = (p: SharedPeriod) =>
    p === selected ? "selected" : p === adjacent ? "adjacent" : "extra";
  const easy = (p: SharedPeriod) =>
    base + "/easy" + cropQuery(report, { season: p.label });

  function row(
    label: string,
    cell: (p: SharedPeriod) => string | null | undefined,
    key: number,
  ) {
    return (
      <tr key={key}>
        <th scope="row">{label}</th>
        {periods.map((p) => (
          <td key={p.label} data-column={column(p)}>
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
    Icon: LucideIcon,
    area = false,
  ) {
    if (!fields(first).length) return null;
    return (
      <tbody key={title}>
        <tr>
          <th scope="rowgroup" colSpan={periods.length + 1}>
            <span>
              <Icon aria-hidden="true" />
              {title}
            </span>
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
          easyHref={easy(selected)}
          analyticsHref={base + "/analytics" + cropQuery(report, {})}
        />
      }
    >
      <div data-controls="">
        <SharedCropNavigation report={report} />
        <SeasonPicker report={report} season={selected.label} sheet />
      </div>
      {missing && <p role="status">That season is no longer available.</p>}
      <section data-ledger="">
        <div data-ledger-head="">
          <h2>
            <Table2 aria-hidden="true" />
            Harvest records
          </h2>
          {periods.length > 2 && (
            <label data-expand-columns="">
              <input type="checkbox" />
              All {periods.length} columns
            </label>
          )}
          <p data-muted="">Select a season heading to open Easy Read.</p>
        </div>
        <div role="region" aria-label="Crop history table" tabIndex={0}>
          <table>
            <caption className="sr-only">
              Saved periods {start + 1}–{end} of {labels.length}
            </caption>
            <thead>
              <tr>
                <th scope="col">Field</th>
                {periods.map((p) => (
                  <th key={p.label} scope="col" data-column={column(p)}>
                    <SharedCropLink
                      href={easy(p)}
                      targetView="easy"
                      aria-label={"Open " + p.label + " in Easy Read"}
                    >
                      {p.label}
                      <ArrowUpRight aria-hidden="true" />
                    </SharedCropLink>
                  </th>
                ))}
              </tr>
            </thead>
            {first.areas.map((a, i) =>
              group("By area · " + a.name, (p) => p.areas[i].figures, MapPin),
            )}
            {group("Across areas", (p) => p.totals, Layers, true)}
            {group("Period figures", (p) => p.summary, CalendarDays)}
            {group("Calculated figures", (p) => p.calculated, Calculator)}
            {first.notes !== undefined && (
              <tbody>{row("Notes", (p) => p.notes, 0)}</tbody>
            )}
          </table>
        </div>
        <nav data-pages="" aria-label="More periods">
          {start > 0 ? (
            <SharedCropLink
              href={through(start - 1)}
              data-step=""
              aria-label="Earlier periods"
            >
              <ArrowLeft aria-hidden="true" />
            </SharedCropLink>
          ) : (
            <span />
          )}
          <span>
            {labels.length} saved {labels.length === 1 ? "period" : "periods"}
          </span>
          {end < labels.length ? (
            <SharedCropLink
              href={through(Math.min(end + 3, labels.length - 1))}
              data-step=""
              aria-label="Later periods"
            >
              <ArrowRight aria-hidden="true" />
            </SharedCropLink>
          ) : (
            <span />
          )}
        </nav>
      </section>
    </SharedCropReportShell>
  );
}
