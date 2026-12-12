"use client";
export default function BlogError({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-24">
      <h1 className="font-serif text-4xl text-zinc-100">
        Writing is temporarily unavailable
      </h1>
      <p className="mt-4 text-zinc-400">Please try again.</p>
      <button
        onClick={reset}
        className="mt-6 rounded-lg bg-accent px-4 py-2 text-zinc-50"
      >
        Retry
      </button>
    </main>
  );
}
