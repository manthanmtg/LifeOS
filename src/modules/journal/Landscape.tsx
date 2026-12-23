// A continuous lakeshore, cropped from the left on narrow screens.
// The sky, silhouettes and water pick up the active LifeOS theme.
export default function Landscape() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 900 240"
      preserveAspectRatio="xMaxYMid slice"
      className="absolute inset-y-0 right-0 h-full w-full max-w-[900px] [html.light_&]:[--j-sun:var(--zinc-950)] [html.light_&]:[--j-pine:var(--zinc-300)] [html.light_&]:[--j-bank:var(--zinc-400)] [html.light_&]:[--j-ridge:var(--zinc-500)] [html.light_&]:[--j-peak:var(--zinc-600)] [mask-image:linear-gradient(to_right,transparent,black_52%)]"
    >
      <defs>
        <linearGradient id="j-sky" x2="0" y2="1">
          <stop stopColor="var(--accent)" stopOpacity=".36" />
          <stop offset=".65" stopColor="var(--warning)" stopOpacity=".46" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity=".4" />
        </linearGradient>
        <radialGradient id="j-halo">
          <stop stopColor="var(--warning)" stopOpacity=".95" />
          <stop offset="1" stopColor="var(--warning)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="j-mist" x2="0" y2="1">
          <stop stopColor="var(--j-ridge,var(--zinc-800))" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity=".38" />
        </linearGradient>
        <path
          id="j-pine"
          d="M0 0 -3 14 -1.4 13 -6 23 -3 22 -9 33 -4 31 -11 44 -5 41 -14 54 -1 51 -1 60 1 60 1 51 14 54 6 41 11 44 4 31 9 33 3 22 6 23 1.4 13 3 14Z"
        />
        <filter id="j-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".68"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
      </defs>
      <path fill="url(#j-sky)" d="M0 0H900V240H0Z" />
      <g className="@max-[30rem]:[transform:translate(142px,-37px)]">
        <circle cx="666" cy="91" r="188" fill="url(#j-halo)" />
        <circle
          cx="666"
          cy="91"
          r="33"
          fill="var(--j-sun,var(--zinc-50))"
          opacity=".92"
        />
      </g>
      <g
        className="@max-[30rem]:hidden"
        stroke="var(--j-pine,var(--zinc-950))"
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      >
        <path d="M544 55q6 -1 9 4 2 -6 10 -8M577 40q5 0 7 3 2 -4 7 -5M592 65q4 -1 7 2 2 -4 6 -5" />
      </g>
      <path
        fill="var(--j-peak,var(--zinc-700))"
        opacity=".58"
        d="M0 100L274 66 307 79 365 52 392 80 459 101 503 88 541 110 566 105 594 117 614 111 663 124 724 88 744 93 796 61 900 86V152H0Z"
      />
      <path
        fill="url(#j-mist)"
        d="M0 90L230 48 362 103 390 101 452 120 477 114 564 144 646 132 695 114 714 117 793 94 843 67 900 56V155H0Z"
      />
      <path
        fill="var(--j-bank,var(--zinc-900))"
        opacity=".8"
        d="M0 100Q290 50 460 139L590 158 0 163ZM900 74L838 95 776 133 709 147 678 155H900Z"
      />
      <g fill="var(--j-bank,var(--zinc-900))" opacity=".82">
        {Array.from({ length: 58 }, (_, i) => {
          const x = 703 + i * 3.6;
          const y = 155 - (x - 703) * 0.32;
          const scale = 0.08 + ((i * 31) % 17) / 80;
          return (
            <use
              key={i}
              href="#j-pine"
              transform={`translate(${x} ${y - 58 * scale}) scale(${scale})`}
            />
          );
        })}
      </g>
      <path fill="var(--accent)" opacity=".28" d="M0 155H900V240H0Z" />
      <g
        className="@max-[30rem]:hidden"
        stroke="var(--j-sun,var(--zinc-50))"
        strokeLinecap="round"
      >
        {Array.from({ length: 32 }, (_, i) => {
          const x = 658 + Math.sin(i * 32) * (8 + i * 1.1);
          return (
            <path
              key={i}
              opacity={0.7 - i / 55}
              d={`M${x} ${157 + i * 2.6}h${6 + ((i * 17) % 25)}`}
            />
          );
        })}
      </g>
      <path
        fill="var(--j-bank,var(--zinc-900))"
        d="M0 96L276 110 388 141 440 160 564 177 414 183 479 192 0 208ZM900 130L826 159 734 171 797 174 765 180 900 192Z"
      />
      <g fill="var(--j-pine,var(--zinc-950))">
        <path d="M0 134Q286 129 399 191L498 213 542 216 511 221 608 240H0ZM900 159L861 177 839 197 809 203 793 215 712 240H900Z" />
        {[
          [360, 176, 1.9],
          [390, 191, 1.24],
          [409, 200, 1.65],
          [428, 207, 1.1],
          [447, 205, 0.77],
          [462, 210, 0.51],
          [480, 214, 0.68],
          [804, 217, 0.9],
          [821, 208, 1.42],
          [839, 209, 0.92],
          [855, 200, 1.88],
          [880, 197, 2.65],
          [898, 197, 1.5],
        ].map(([x, y, s]) => (
          <use
            key={x}
            href="#j-pine"
            transform={`translate(${x} ${y - 59 * s}) scale(${s})`}
          />
        ))}
      </g>
      <path filter="url(#j-grain)" opacity=".12" d="M0 0H900V240H0Z" />
    </svg>
  );
}
