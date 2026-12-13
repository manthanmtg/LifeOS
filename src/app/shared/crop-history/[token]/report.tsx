import {
  SharedCropHeader,
  SharedCropNavigation,
} from "@/modules/crop-history/components/SharedCropNavigation";
import { Suspense } from "react";
import Unavailable from "./not-found";
import { notFound } from "next/navigation";
import { readReport } from "@/lib/crop-history-sharing/read";
import { SharedCropHistoryEasyRead } from "@/modules/crop-history/components/SharedCropHistoryEasyRead";
import { SharedCropHistorySpreadsheet } from "@/modules/crop-history/components/SharedCropHistorySpreadsheet";

function MissingReport(): never {
  return notFound();
}

export type PageProps = {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ReportPage(
  { params, searchParams }: PageProps,
  easy: boolean,
) {
  const { token } = await params;
  const query = await searchParams;
  const first = (key: string) =>
    typeof query[key] === "string" ? query[key] : undefined;
  const report = await readReport(token, easy, {
    crop: first("crop"),
    through: first("through"),
    season: first("season"),
    compare: first("compare"),
  });
  // Next's error shell otherwise needs hydration to show the local 404.
  if (!report)
    return (
      <Suspense fallback={<Unavailable />}>
        <MissingReport />
      </Suspense>
    );
  if (report === "error")
    return (
      <article role="alert" data-state-card="">
        <h1>Crop history could not be loaded</h1>
        <p data-muted="">Please check your connection and try again.</p>
        <a data-action="" href="">
          Try again
        </a>
      </article>
    );
  const base = "/shared/crop-history/" + token;
  if (!report.periods.length)
    return (
      <article>
        <SharedCropHeader
          name={report.name}
          active={easy ? "easy" : "spreadsheet"}
        />
        <SharedCropNavigation report={report} />
        <section data-state-card="">
          <p data-muted="">No saved seasons yet.</p>
        </section>
      </article>
    );
  return easy ? (
    <SharedCropHistoryEasyRead report={report} base={base} />
  ) : (
    <SharedCropHistorySpreadsheet report={report} base={base} />
  );
}
