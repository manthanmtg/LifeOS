import type { ReactNode } from "react";

export default function BalancePanel({ children }: { children: ReactNode }) {
  return (
    <div className="@container relative isolate grid items-center overflow-hidden rounded-[var(--panel-radius)] bg-[var(--ink-panel)] bg-[radial-gradient(ellipse_at_top_right,color-mix(in_srgb,var(--series-primary)_42%,transparent),transparent_73%)] text-[var(--ink-text)] shadow-sm">
      <svg
        aria-hidden="true"
        viewBox="0 0 640 220"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full fill-none stroke-[var(--ink-chart)] opacity-30 [mask-image:linear-gradient(to_right,transparent_15%,black)]"
      >
        {Array.from({ length: 28 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${170 + i * 6} C250 ${395 - i * 12} 370 ${-90 + i * 16} 660 ${125 - i * 8}`}
            strokeWidth=".8"
          />
        ))}
      </svg>
      {children}
    </div>
  );
}
