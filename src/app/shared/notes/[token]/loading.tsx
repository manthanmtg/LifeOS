import { SkeletonBlock } from "@/components/ui/Skeletons";
export default function Loading() {
  return (
    <main
      role="status"
      aria-label="Loading shared note"
      className="mx-auto max-w-3xl space-y-5 px-6 py-10 motion-safe:animate-pulse"
    >
      <SkeletonBlock className="h-5 w-32" />
      <SkeletonBlock className="h-10 w-2/3" />
      <SkeletonBlock className="h-4 w-full" />
      <SkeletonBlock className="h-4 w-5/6" />
      <SkeletonBlock className="h-4 w-1/2" />
    </main>
  );
}
