import { useId } from "react";

// A tonal lakeshore that takes its ink and paper colors from the active theme.
export function RainLandscape() {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 480 220"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 size-full text-accent [--sun:var(--zinc-50)] [html.light_&]:[--sun:var(--zinc-950)]"
      style={{
        backgroundImage:
          "radial-gradient(circle at 76% 32%, var(--sun) 1.7rem, transparent 1.75rem), linear-gradient(115deg, color-mix(in srgb, currentColor 4%, transparent), color-mix(in srgb, currentColor 24%, transparent))",
      }}
      fill="currentColor"
    >
      <defs>
        <linearGradient id={id + "mist"} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".36" />
          <stop offset="1" stopColor="var(--zinc-950)" stopOpacity=".6" />
        </linearGradient>
        <pattern
          id={id + "rain"}
          width="58"
          height="67"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M14 2l-5 13m36 12-8 20m-18 6-2 5M56 9l-3 8M26 27l-3 9"
            stroke="currentColor"
            strokeOpacity=".35"
            strokeLinecap="round"
          />
        </pattern>
        <path
          id={id + "pine"}
          d="M0 0l-4 16 2-1-5 12 4-2-7 14 6-3-9 15 7-3-10 16 9-3-12 17 11-4-13 17 19-5v12h4V86l18 4-12-16 11 4-12-17 9 3-10-16 8 3-10-15 6 3-7-14 4 2-5-12 2 1Z"
        />
        <g id={id + "grove"}>
          <use
            href={"#" + id + "pine"}
            transform="translate(0 42) scale(.39)"
          />
          <use
            href={"#" + id + "pine"}
            transform="translate(11 28) scale(.53)"
          />
          <use
            href={"#" + id + "pine"}
            transform="translate(24 12) scale(.7)"
          />
          <use
            href={"#" + id + "pine"}
            transform="translate(37 36) scale(.45)"
          />
          <use
            href={"#" + id + "pine"}
            transform="translate(47 21) scale(.61)"
          />
          <use
            href={"#" + id + "pine"}
            transform="translate(58 49) scale(.32)"
          />
        </g>
      </defs>

      <path fill={`url(#${id}rain)`} d="M223 0h257v172H148z" />
      <path
        fill={`url(#${id}mist)`}
        d="M50 183l91-25 31-11 12 1 26-12 14-1 39-20 13-3 27-16 10 3 28 19 48 13 91-33v93H50Z"
      />
      <path
        fill={`url(#${id}mist)`}
        d="M110 186l116-30 49-6 40-13 12-1 42-24 17-3 28-17 10-1 56-36v137H110Z"
      />
      <path
        opacity=".28"
        d="M0 153l38 5 40 11 37-2 54 8 22-3 63 6 43-9 33-15 27-4 73-30 50-18v88H0Z"
      />
      <path
        opacity=".39"
        d="M0 170q39-4 96 10t98 6l56-2-22 8H0Zm480-48-61 18-32 17-66 16-15 9-49 7h223Z"
      />
      <path opacity=".16" d="M0 189h480v31H0z" />
      <path
        stroke="var(--zinc-950)"
        opacity=".8"
        d="M8 193h104m-30 7h60m12-6h37m-55 13h84m-23-8h66m-25-6h81m-79 21h46m0-12h63m-27-6h30M48 217h76"
      />
      <g fill="color-mix(in srgb, var(--accent) 70%, var(--zinc-100))">
        <use
          href={"#" + id + "grove"}
          transform="translate(350 152) scale(.55)"
        />
        <use
          href={"#" + id + "grove"}
          transform="translate(386 116) scale(.87)"
        />
        <use
          href={"#" + id + "grove"}
          transform="translate(437 92) scale(1.15)"
        />
        <path d="M480 168l-45 6-34 7-39 7-46 3 80 5-37 8-45 7-34 9h200ZM0 187l56 8 12 6 69 12 21 7H0Z" />
        <use
          href={"#" + id + "grove"}
          transform="translate(-19 144) scale(.65)"
        />
      </g>
      <g fill="color-mix(in srgb, var(--accent) 45%, var(--zinc-100))">
        <use
          href={"#" + id + "grove"}
          transform="translate(418 72) scale(1.76)"
        />
        <path d="M480 194l-51 6-35 10-46 10h132Z" />
      </g>
    </svg>
  );
}
