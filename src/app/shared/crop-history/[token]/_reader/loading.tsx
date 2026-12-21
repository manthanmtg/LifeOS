export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading crop history"
      className="mx-auto max-w-[72rem] space-y-4 motion-safe:animate-pulse"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-zinc-700" />
          <div className="space-y-1.5">
            <div className="h-3 w-28 rounded bg-zinc-700" />
            <div className="h-7 w-48 rounded-lg bg-zinc-700" />
          </div>
        </div>
        <div className="h-12 w-full rounded-xl bg-zinc-800 sm:w-56" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        <div className="h-11 w-28 shrink-0 rounded-full bg-zinc-800" />
        <div className="h-11 w-24 shrink-0 rounded-full bg-zinc-800" />
      </div>
      <div className="h-14 rounded-2xl bg-zinc-800" />
      <div className="h-36 rounded-2xl bg-zinc-800" />
      <div className="h-52 rounded-2xl bg-zinc-800" />
    </div>
  );
}
