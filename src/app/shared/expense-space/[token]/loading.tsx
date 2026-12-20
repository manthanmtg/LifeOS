import { SkeletonBlock } from "@/components/ui/Skeletons";

export default function Loading() {
  return (
    <main
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading shared expense space"
      className="mx-auto max-w-6xl space-y-5 p-6 motion-safe:animate-pulse"
    >
      <SkeletonBlock className="h-40 rounded-3xl" />
      <SkeletonBlock className="h-32 rounded-3xl" />
      <SkeletonBlock className="h-72 rounded-3xl" />
    </main>
  );
}
