import { SkeletonBlock } from "@/components/ui/Skeletons";
export default function TodoLoading() {
  return (
    <div
      role="status"
      aria-label="Loading tasks"
      className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-(--surface)"
    >
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-4 p-5">
          <SkeletonBlock className="size-5 rounded-full" />
          <div className="flex-1 space-y-2">
            <SkeletonBlock className="h-3 w-1/2" />
            <SkeletonBlock className="h-2.5 w-1/3" />
          </div>
          <SkeletonBlock className="h-5 w-14" />
        </div>
      ))}
    </div>
  );
}
