import { useId } from "react";

// A small alpine print, tinted by the active workspace theme.
export default function DayLandscape() {
  const id = useId();
  return (
    <svg
      viewBox="0 0 320 168"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id + "sky"} x2="0.25" y2="1">
          <stop stopColor="var(--accent)" stopOpacity=".18" />
          <stop offset=".65" stopColor="var(--warning)" stopOpacity=".18" />
          <stop offset="1" stopColor="var(--warning)" stopOpacity=".5" />
        </linearGradient>
        <linearGradient id={id + "light"} x2="0" y2="1">
          <stop stopColor="var(--warning)" />
          <stop offset="1" stopColor="var(--warning)" stopOpacity=".45" />
        </linearGradient>
        <path
          id={id + "fir"}
          d="M0 0 -3 11 -1.6 10 -5 18 -2 17 -7 25 -3 24 -8 32 -1 31 -1 35 1 35 1 31 8 32 3 24 7 25 2 17 5 18 2 10 3 11Z"
        />
      </defs>
      <path d="M0 0H320V168H0Z" fill={"url(#" + id + "sky)"} />
      <g fill="var(--warning)">
        <circle cx="242" cy="65" r="54" opacity=".07" />
        <circle cx="242" cy="65" r="40" opacity=".12" />
        <circle cx="242" cy="65" r="28" fill={"url(#" + id + "light)"} />
      </g>
      <path
        fill="none"
        stroke="var(--zinc-200)"
        opacity=".8"
        strokeWidth="1.4"
        strokeLinecap="round"
        d="M173 46q5 -1 7 3q1 -5 6 -6M194 32q3 0 5 2q1 -3 4 -4M193 56q3 0 5 2q1 -3 4 -4"
      />
      <path
        fill="var(--accent)"
        opacity=".32"
        d="M0 108 45 96 59 99 90 90 112 94 132 89 144 91 195 72 204 77 220 79 238 89 253 86 296 68 320 80V168H0Z"
      />
      <path
        fill="var(--accent)"
        opacity=".56"
        d="M0 84 24 90 32 89 86 111 111 106 122 107 143 99 159 104 185 101 194 103 231 94 250 99 266 91 285 89 320 72V168H0Z"
      />
      <path
        fill="var(--zinc-600)"
        opacity=".88"
        d="M0 97Q42 101 81 119L127 125 170 113 193 112 224 101 253 105 320 84V168H0Z"
      />
      <path
        fill="var(--zinc-800)"
        d="M0 114 26 118 40 125 81 131 113 141 163 134 212 117 237 115 288 100 320 94V168H0Z"
      />
      <path
        fill="var(--accent)"
        opacity=".32"
        d="M89 143 185 131H245L199 137 218 140 155 151Z"
      />
      <path
        fill="var(--warning)"
        opacity=".6"
        d="M181 132H244L210 134H199L226 135 190 136 200 134Z"
      />
      <g fill="var(--zinc-950)">
        <path d="M0 126Q43 130 74 140T160 153Q204 152 236 137T320 114V168H0Z" />
        {[
          [2, 84, 1.45],
          [19, 103, 1],
          [28, 118, 0.65],
          [42, 109, 1],
          [56, 125, 0.6],
          [69, 124, 0.55],
          [82, 135, 0.4],
          [232, 125, 0.5],
          [241, 113, 0.72],
          [252, 120, 0.47],
          [262, 97, 1],
          [273, 110, 0.6],
          [282, 81, 1.35],
          [297, 94, 1],
          [311, 63, 1.7],
          [320, 74, 1.6],
        ].map(([x, y, s]) => (
          <use
            key={x}
            href={"#" + id + "fir"}
            transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
          />
        ))}
      </g>
    </svg>
  );
}
