import { useId } from "react";
import { Divide, Equal, Minus, Plus, X } from "lucide-react";

// A small scientific calculator on graph paper, drawn with the shared chart inks.
export default function CatalogArt() {
  const id = useId();
  const body = id + "-body";
  const screen = id + "-screen";
  const grid = id + "-grid";
  const keys = [
    "7",
    "8",
    "9",
    Divide,
    "4",
    "5",
    "6",
    X,
    "1",
    "2",
    "3",
    Minus,
    "0",
    ".",
    Equal,
    Plus,
  ];
  return (
    <svg
      viewBox="0 0 470 220"
      aria-hidden="true"
      className="pointer-events-none absolute -right-5 top-0 h-[102px] w-44 max-w-[32rem] @[24rem]:w-56 @[43rem]:right-0 @[43rem]:h-full @[43rem]:w-[44%]"
    >
      <defs>
        <pattern width="24" height="24" patternUnits="userSpaceOnUse" id={grid}>
          <path
            d="M24 0H0V24"
            fill="none"
            stroke="var(--ink-chart)"
            opacity=".22"
          />
        </pattern>
        <linearGradient id={body} x2=".85" y2="1">
          <stop stopColor="var(--ink-text)" />
          <stop offset="1" stopColor="var(--series-primary)" />
        </linearGradient>
        <linearGradient id={screen} x2="1" y2="1">
          <stop stopColor="var(--ink-chart)" />
          <stop offset="1" stopColor="var(--series-secondary)" />
        </linearGradient>
      </defs>
      <g transform="rotate(-10 245 105)">
        <rect
          x="0"
          y="-50"
          width="525"
          height="340"
          fill={`url(#${grid})`}
          className="[mask-image:linear-gradient(to_right,transparent,currentColor_50%)]"
        />
        <path
          d="M65 168Q118 162 163 97T268 87T445 47"
          fill="none"
          stroke="var(--ink-chart)"
          strokeWidth="2.5"
        />
        {[
          [147, 118],
          [396, 82],
        ].map(([x, y]) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r="5"
            fill="var(--ink-panel)"
            stroke="var(--ink-chart)"
            strokeWidth="3"
          />
        ))}
        <path
          d="M147 125v73M396 87v97"
          stroke="var(--ink-chart)"
          strokeDasharray="4 5"
          opacity=".6"
        />
      </g>
      <g transform="translate(229 11) rotate(13) skewX(-5)">
        <rect
          width="137"
          height="172"
          rx="20"
          x="0"
          y="10"
          fill="var(--ink-panel)"
          opacity=".6"
        />
        <rect
          width="137"
          height="172"
          rx="20"
          y="6"
          fill="var(--series-primary)"
          stroke="var(--ink-panel)"
        />
        <rect
          width="137"
          height="172"
          rx="20"
          fill={`url(#${body})`}
          stroke="var(--ink-text)"
          strokeWidth="1.8"
        />
        <rect
          x="12"
          y="13"
          width="113"
          height="38"
          rx="8"
          fill="var(--ink-panel)"
        />
        <rect
          x="14"
          y="16"
          width="109"
          height="33"
          rx="6"
          fill={`url(#${screen})`}
        />
        <text
          x="115"
          y="41"
          textAnchor="end"
          fontFamily="monospace"
          fontSize="23"
          fontWeight="700"
          fill="var(--ink-panel)"
        >
          3.14159
        </text>
        {keys.map((Key, i) => (
          <g
            key={i}
            transform={`translate(${12 + (i % 4) * 29} ${61 + Math.floor(i / 4) * 26})`}
          >
            <rect
              width="25"
              height="21"
              rx="6"
              y="2"
              fill="var(--ink-panel)"
              opacity=".5"
            />
            <rect
              width="25"
              height="21"
              rx="6"
              fill={
                Key === Equal
                  ? "var(--series-third)"
                  : typeof Key === "string"
                    ? "var(--ink-text)"
                    : "var(--ink-panel)"
              }
            />
            {typeof Key === "string" ? (
              <text
                x="12.5"
                y="15"
                textAnchor="middle"
                fontSize="13"
                fontWeight="700"
                fill="var(--ink-panel)"
              >
                {Key}
              </text>
            ) : (
              <Key
                x="6"
                y="4"
                size={13}
                strokeWidth={3}
                color={Key === Equal ? "var(--ink-panel)" : "var(--ink-chart)"}
              />
            )}
          </g>
        ))}
      </g>
      <g strokeLinecap="round" strokeWidth="4">
        <Plus
          x="121"
          y="38"
          size="27"
          color="var(--series-third)"
          strokeWidth={3.5}
          transform="rotate(-15 135 50)"
        />
        <Divide
          x="372"
          y="141"
          size="37"
          color="var(--ink-chart)"
          strokeWidth={3}
          transform="rotate(16 390 160)"
        />
        <X x="354" y="15" size="19" color="var(--ink-text)" strokeWidth={3.5} />
      </g>
    </svg>
  );
}
