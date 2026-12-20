"use client";
import { memo, useId } from "react";
import { PenLine } from "lucide-react";

function color(value: unknown, fallback: string) {
  return typeof value === "string" && /^#[a-f0-9]{3,8}$/i.test(value)
    ? value
    : fallback;
}
const num = (n: unknown) =>
  typeof n === "number" && Number.isFinite(n) ? n : 0;
const point = (p: unknown): p is [number, number] =>
  Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);

// A small, inert diagram. Never insert exported SVG or arbitrary styles from a board.
export default memo(function WhiteboardPreview({
  elements,
  background,
}: {
  elements: Record<string, unknown>[];
  background?: unknown;
}) {
  const marker = useId();
  const items = elements.map((e) => {
    const points = Array.isArray(e.points) ? e.points.filter(point) : [];
    const x = num(e.x),
      y = num(e.y),
      w = Math.abs(num(e.width)),
      h = Math.abs(num(e.height));
    const xs = points.map((p) => p[0] + x),
      ys = points.map((p) => p[1] + y);
    return {
      e,
      x,
      y,
      w,
      h,
      points,
      left: Math.min(x, ...xs),
      top: Math.min(y, ...ys),
      right: Math.max(points.length ? x : x + w, ...xs),
      bottom: Math.max(points.length ? y : y + h, ...ys),
    };
  });
  if (!items.length)
    return (
      <span className="flex items-center gap-2 text-sm text-zinc-400">
        <PenLine className="size-4" />
        Empty canvas
      </span>
    );
  const left = Math.min(...items.map((i) => i.left)),
    top = Math.min(...items.map((i) => i.top));
  const w = Math.max(1, ...items.map((i) => i.right - left)),
    h = Math.max(1, ...items.map((i) => i.bottom - top));
  const pad = Math.max(w, h) * 0.06;
  return (
    <svg
      aria-hidden="true"
      className="size-full"
      style={{
        backgroundColor:
          background === "transparent"
            ? "transparent"
            : color(background, "#fff"),
      }}
      viewBox={[left - pad, top - pad, w + 2 * pad, h + 2 * pad].join(" ")}
    >
      <defs>
        <marker
          id={marker}
          orient="auto"
          markerWidth="5"
          markerHeight="5"
          refX="5"
          refY="2.5"
        >
          <path d="M0 0L5 2.5 0 5Z" fill="context-stroke" />
        </marker>
      </defs>
      {items.map(({ e, x, y, w: width, h: height, points }, index) => {
        const stroke = color(
          e.strokeColor,
          background === "transparent" ? "var(--color-zinc-200)" : "#202533",
        );
        return (
          <g
            key={index}
            transform={
              "translate(" +
              x +
              " " +
              y +
              ") rotate(" +
              (num(e.angle) * 180) / Math.PI +
              " " +
              width / 2 +
              " " +
              height / 2 +
              ")"
            }
            fill={color(e.backgroundColor, "none")}
            stroke={e.strokeColor === "transparent" ? "none" : stroke}
            strokeWidth={Math.max(w, h) / 340}
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            {e.type === "text" ? (
              <text
                fill={stroke}
                stroke="none"
                fontSize={num(e.fontSize) || 20}
              >
                {String(e.text ?? "")
                  .split("\n")
                  .slice(0, 6)
                  .map((t, i) => (
                    <tspan key={i} x="0" dy={i ? "1.2em" : "1em"}>
                      {t}
                    </tspan>
                  ))}
              </text>
            ) : points.length ? (
              <polyline
                points={points.map((p) => p.join(",")).join(" ")}
                fill="none"
                markerEnd={
                  e.type === "arrow" ? "url(#" + marker + ")" : undefined
                }
              />
            ) : e.type === "ellipse" ? (
              <ellipse
                cx={width / 2}
                cy={height / 2}
                rx={width / 2}
                ry={height / 2}
              />
            ) : e.type === "diamond" ? (
              <polygon
                points={[
                  width / 2,
                  0,
                  width,
                  height / 2,
                  width / 2,
                  height,
                  0,
                  height / 2,
                ].join(" ")}
              />
            ) : e.type === "image" ? (
              <g>
                <rect width={width} height={height} fill="var(--ink-text)" />
                <polyline
                  points={[
                    0,
                    height,
                    width * 0.4,
                    height * 0.4,
                    width * 0.6,
                    height * 0.7,
                    width * 0.8,
                    height * 0.5,
                    width,
                    height,
                  ].join(" ")}
                />
              </g>
            ) : (
              <rect
                width={width}
                height={height}
                rx={Math.min(width, height) * 0.09}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
});
