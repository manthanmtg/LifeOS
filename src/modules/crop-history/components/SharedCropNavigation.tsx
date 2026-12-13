import type { Report } from "../lib/shared-view";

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

export function SharedCropNavigation({ report }: { report: Report }) {
  const { choices, cropKey } = report;
  if (choices.length < 2) return null;
  if (choices.length > 4)
    return (
      <form method="get" data-crops="">
        <label htmlFor="crop">Choose crop</label>
        <select name="crop" id="crop" defaultValue={cropKey}>
          {choices.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name} ({c.count})
            </option>
          ))}
        </select>
        <button>Show crop</button>
      </form>
    );
  return (
    <nav aria-label="Choose crop" data-crops="">
      {choices.map((c) => (
        <a
          key={c.key}
          href={"?crop=" + c.key}
          aria-current={c.key === cropKey ? "page" : undefined}
        >
          {c.name}
          <span>
            {c.count} {c.count === 1 ? "season" : "seasons"}
          </span>
        </a>
      ))}
    </nav>
  );
}
