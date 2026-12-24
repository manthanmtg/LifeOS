"use client";

import { SkeletonBlock } from "@/components/ui/Skeletons";

export default function ShoppingListSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading shopping lists"
      className="grid gap-4 @xl:grid-cols-2 @4xl:grid-cols-3"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="surface flex min-w-0 flex-col p-5 max-lg:p-4"
        >
          <div className="flex items-center justify-between">
            <SkeletonBlock className="size-6 rounded-lg" />
            <SkeletonBlock className="-mr-2 -mt-2 size-9 rounded-xl" />
          </div>

          <SkeletonBlock className="mt-2 h-6 w-2/3 max-lg:mt-3" />
          <SkeletonBlock className="mt-2 mb-6 h-4 w-4/5 max-lg:mb-3" />

          <div className="mt-auto flex items-center justify-between gap-2">
            <SkeletonBlock className="h-3.5 w-20" />
            <SkeletonBlock className="h-3.5 w-16" />
          </div>
          <SkeletonBlock className="mt-2 h-1.5 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}
