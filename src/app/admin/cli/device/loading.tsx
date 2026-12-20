import { SkeletonBlock } from "@/components/ui/Skeletons";

export default function CliDeviceLoading() {
  return (
    <main
      role="status"
      aria-label="Loading CLI device login"
      aria-busy="true"
      aria-live="polite"
      className="min-h-screen flex items-center justify-center p-6"
    >
      <div className="w-full max-w-md bg-zinc-900/60 border border-zinc-400/20 rounded-3xl p-6 space-y-5 animate-pulse">
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-9 w-9 rounded-xl shrink-0" />
          <div className="space-y-2 flex-1">
            <SkeletonBlock className="h-5 w-40" />
            <SkeletonBlock className="h-3 w-64 max-w-full" />
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-10 w-full rounded-xl" />
          </div>
          <div className="space-y-2">
            <SkeletonBlock className="h-10 w-full rounded-xl" />
            <div className="flex flex-wrap gap-2">
              <SkeletonBlock className="h-9 w-40 rounded-xl" />
              <SkeletonBlock className="h-9 w-36 rounded-xl" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <SkeletonBlock className="h-10 flex-1 rounded-xl" />
            <SkeletonBlock className="h-10 w-24 rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3 w-full" />
            <SkeletonBlock className="h-3 w-3/4" />
          </div>
        </div>
      </div>
    </main>
  );
}
