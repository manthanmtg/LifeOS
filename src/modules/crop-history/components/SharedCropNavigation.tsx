import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
} from "lucide-react";
import { CropIcon, CropCover } from "./CropArtwork";
import type { Report } from "../lib/shared-view";
import { AutoSubmitSelect } from "./AutoSubmitSelect";
import { SharedCropLink, type ReportView } from "./SharedCropReportShell";
import { SharedCropViewSwitcher } from "./SharedCropViewSwitcher";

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
  analyticsHref,
  spreadsheetHref,
}: {
  name: string;
  active: ReportView;
  easyHref?: string;
  analyticsHref?: string;
  spreadsheetHref?: string;
}) {
  return (
    <header data-top="">
      <div data-landscape="">
        <CropCover name={name} />
      </div>
      <div data-brand="">
        <p data-eyebrow="">
          <LockKeyhole aria-hidden="true" />
          Read-only crop report
        </p>
        <h1>{name ? name + " crop history" : "Crop history"}</h1>
      </div>
      <SharedCropViewSwitcher
        active={active}
        easyHref={easyHref}
        analyticsHref={analyticsHref}
        spreadsheetHref={spreadsheetHref}
      />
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
        <SharedCropLink
          key={c.key}
          href={"?crop=" + c.key}
          aria-current={c.key === cropKey ? "page" : undefined}
        >
          <CropIcon name={c.name} />
          <strong>{c.name}</strong>
          <span
            aria-label={`${c.count} ${c.count === 1 ? "season" : "seasons"}`}
          >
            {c.count}
          </span>
        </SharedCropLink>
      ))}
    </nav>
  );
}

/** Both views use GET forms and real links so the report works without JavaScript. */
export function SeasonPicker({
  report,
  season,
  sheet = false,
}: {
  report: Report;
  season: string;
  sheet?: boolean;
}) {
  const { labels } = report;
  if (labels.length < 2) return null;
  const param = sheet ? "through" : "season";
  const index = labels.indexOf(season);
  const step = (older: boolean) => {
    // Spreadsheet columns follow saved order. Easy Read lists newest first.
    const forward = sheet ? 1 : -1;
    const target = labels[index + (older ? -forward : forward)];
    const Icon = older ? ChevronLeft : ChevronRight;
    const label = report.chronological
      ? older
        ? "Older season"
        : "Newer season"
      : older
        ? "Previous period"
        : "Next period";
    return target ? (
      <SharedCropLink
        data-step=""
        aria-label={label + ": " + target}
        title={label + " · " + target}
        href={cropQuery(report, { [param]: target })}
      >
        <Icon aria-hidden="true" />
      </SharedCropLink>
    ) : (
      <span aria-disabled="true" aria-label={label} data-step="">
        <Icon aria-hidden="true" />
      </span>
    );
  };
  return (
    <nav
      aria-label={sheet ? "Spreadsheet periods" : "Season navigation"}
      data-season=""
    >
      {step(true)}
      <form method="get" data-inline-form="">
        <CropInput report={report} />
        <label htmlFor={param}>
          <CalendarDays aria-hidden="true" />
          <span>{sheet ? "Go to season" : "Season"}</span>
        </label>
        <AutoSubmitSelect
          id={param}
          name={param}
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
      {step(false)}
    </nav>
  );
}
