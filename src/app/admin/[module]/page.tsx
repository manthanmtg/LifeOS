import { sharingEnabled } from "@/lib/crop-history-sharing/state";
import { notFound } from "next/navigation";
import { moduleRegistry } from "@/registry";
import dynamic from "next/dynamic";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { Suspense } from "react";

export default async function AdminModulePage({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const moduleName = (await params).module;

  const config = moduleRegistry[moduleName];
  if (!config) {
    notFound();
  }

  if (moduleName === "crop-history") {
    const CropHistory = dynamic(
      () => import("@/modules/crop-history/AdminView"),
      { loading: () => <AdminModuleSkeleton /> },
    );
    return (
      <Suspense fallback={<AdminModuleSkeleton />}>
        <CropHistory sharingEnabled={sharingEnabled()} />
      </Suspense>
    );
  }
  // Dynamically import the AdminView of the requested module.
  const DynamicModuleAdminView = dynamic(
    () =>
      import(`@/modules/${moduleName}/AdminView`).catch(() => {
        return import(`@/modules/_template/AdminView`);
      }),
    { loading: () => <AdminModuleSkeleton /> },
  );

  return (
    <Suspense key={moduleName} fallback={<AdminModuleSkeleton />}>
      <DynamicModuleAdminView />
    </Suspense>
  );
}
