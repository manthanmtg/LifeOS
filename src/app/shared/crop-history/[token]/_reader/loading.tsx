export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading crop history"
      className="mx-auto max-w-2xl motion-safe:animate-pulse"
    >
      <div className="h-9 w-2/3 rounded-lg bg-zinc-700" />
      <div className="mt-6 h-40 rounded-2xl bg-zinc-800" />
      <div className="mt-6 h-56 rounded-2xl bg-zinc-800" />
    </div>
  );
}
