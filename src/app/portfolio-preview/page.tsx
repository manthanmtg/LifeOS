import SampleResume from "@/modules/portfolio/studio/SampleResume";
import { getPublicSiteData } from "@/lib/public-data";
import { demo } from "@/modules/portfolio/studio/demo";
import { normalize, sections } from "@/modules/portfolio/engine/content";
import { selectionSchema } from "@/modules/portfolio/engine/state";
import { renderTheme } from "@/modules/portfolio/engine/render";

export const metadata = {
  robots: { index: false, follow: false },
  title: "Portfolio preview",
};
export default async function Preview({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  if (params.demo === "resume") return <SampleResume />;
  let selection;
  try {
    selection = selectionSchema.safeParse(JSON.parse(params.theme)).data;
  } catch {}
  if (!selection)
    return <p role="alert">Preview unavailable. Check your theme settings.</p>;
  const sample = params.demo === "1";
  const site = sample ? null : await getPublicSiteData();
  const profile = sample ? demo : site?.profile;
  if (!profile)
    return (
      <p className="p-10 text-center">
        Save a public profile or choose demo content to preview this design.
      </p>
    );
  return (
    <>
      {sample && (
        <div
          className="absolute top-0 left-0 z-10 bg-zinc-950 px-2 text-xs text-zinc-50"
          data-demo
        >
          Demo content
        </div>
      )}
      {await renderTheme(
        normalize(
          profile,
          sections,
          sample ? "demo" : site?.resumeAvailable,
          site?.publicModules,
        ),
        selection,
        true,
      )}
    </>
  );
}
