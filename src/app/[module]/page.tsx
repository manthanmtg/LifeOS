import { getPublicCalculatorIds } from "@/modules/calculators/public-catalog";
import PortfolioView from "@/modules/portfolio/View";
import PublicModuleClient from "./PublicModuleClient";
import { notFound } from "next/navigation";
import { moduleRegistry } from "@/registry";
import { getPublicContent, getPublicSiteData } from "@/lib/public-data";

export default async function PublicModulePage({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const slug = (await params).module;
  const moduleConfig = moduleRegistry[slug];
  if (!moduleConfig) notFound();

  const site = await getPublicSiteData();
  if (!site.publicModules.some((module) => module.slug === slug)) notFound();

  if (slug === "portfolio") return <PortfolioView site={site} />;
  const calculatorIds =
    slug === "calculators" ? await getPublicCalculatorIds() : undefined;
  const items = calculatorIds
    ? []
    : await getPublicContent(moduleConfig.contentType);

  return (
    <PublicModuleClient
      slug={slug}
      userName={site.userName}
      publicModules={site.publicModules}
      socialLinks={site.socialLinks}
      calculatorIds={calculatorIds}
      items={items}
    />
  );
}
