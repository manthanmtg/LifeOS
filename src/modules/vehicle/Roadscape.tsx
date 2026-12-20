// Decorative illustration, scaled inside the garage summary.
export default function Roadscape() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 236"
      className="pointer-events-none absolute right-0 bottom-0 w-[53%] max-w-96 text-(--ink-chart)"
      fill="currentColor"
    >
      <circle cx="250" cy="99" r="76" fillOpacity=".08" />
      <circle cx="250" cy="99" r="60" fillOpacity=".1" />
      <circle cx="250" cy="99" r="45" fillOpacity=".74" />
      <path
        d="M116 88h84m-26-10h45m71-21h36m-74 55h98M99 143h41"
        stroke="currentColor"
        strokeOpacity=".5"
        strokeLinecap="round"
      />
      <path
        d="M55 167l78-60 27 17 45-39 30 17 17-13 31 21 52-40 25 11v114H55Z"
        fill="var(--ink-panel)"
      />
      <path
        d="M55 167l78-60 27 17 45-39 30 17 17-13 31 21 52-40 25 11v114H55Z"
        fillOpacity=".35"
      />
      <path
        d="M134 107l26 17-47 24 15-22-15 5zm71-22 30 17-19 5-40 34 20-34-18 11zm130-15-7 25-40 27 22-19-19 4z"
        fill="var(--ink-text)"
        fillOpacity=".36"
      />
      <path
        d="M60 180l93-39 54-20 36 11 43-21 32 5 42-27v116H60Z"
        fill="var(--ink-panel)"
      />
      <path
        d="M60 180l93-39 54-20 36 11 43-21 32 5 42-27v116H60Z"
        fillOpacity=".16"
      />
      <g fill="var(--ink-panel)">
        {[
          [60, 182, 0.75],
          [94, 180, 1],
          [113, 180, 0.58],
          [308, 175, 1.18],
          [334, 180, 1.8],
          [355, 180, 1.25],
        ].map(([x, y, k]) => (
          <path
            key={x}
            transform={`translate(${x} ${y}) scale(${k})`}
            d="M-2 0v-10h-14l9-16h-6l9-18h-4l8-20 8 20H4l9 18H7l9 16H2V0Z"
          />
        ))}
      </g>
      <path d="M24 191h336v45H0Z" fill="var(--ink-panel)" />
      <path d="M36 194h324v42H176Z" fillOpacity=".12" />
      <path
        d="M6 191h354m-306 9h48m30 8h70m78 8h65"
        stroke="currentColor"
        opacity=".55"
      />
      <g transform="translate(70,17)">
        <ellipse cx="130" cy="175" rx="110" ry="5" fill="var(--ink-panel)" />
        <path d="M24 151l5-17 34-8 32-21q10-5 42-3l16 2 43 23 27 6q14 4 16 11l3 19-16 3-202-1-5-6z" />
        <path
          d="M25 146l8-11 32-8 31-20 41-2 15 2 42 21-111 5z"
          fill="var(--ink-text)"
          fillOpacity=".75"
        />
        <path
          d="M68 127l32-19 16-1-4 19zm51-1 4-19 24 1 34 17Z"
          fill="var(--ink-panel)"
        />
        <path d="M124 125l19-17h-11l-9 9zm28-15 23 14h-29z" fillOpacity=".3" />
        <path
          d="M20 146l82-6 134-1 5 22-216 3Z"
          fill="var(--ink-panel)"
          fillOpacity=".32"
        />
        <path
          d="M22 155l12-1q8-27 34-19 12 3 17 19h86q8-25 31-20 14 3 19 18l20-2 2 13-21 4H24Z"
          fill="var(--ink-panel)"
        />
        <path d="M83 155h88l-3 6H87Z" />
        <path
          d="M117 128l-1 22m47-22 3 20m-52-14h-9m53-1h-9"
          stroke="var(--ink-panel)"
          strokeWidth="1.6"
          opacity=".7"
        />
        <path d="M27 139h17l-4 6H25Z" fill="var(--series-fourth)" />
        <path d="M213 138l22 1 4 6h-17Z" fill="var(--ink-text)" />
        {[59, 196].map((x) => (
          <g key={x} transform={`translate(${x} 157)`}>
            <circle
              r="19"
              fill="var(--ink-panel)"
              stroke="currentColor"
              strokeWidth="1"
            />
            <circle r="12" fill="var(--ink-text)" />
            <circle r="9" fill="var(--ink-panel)" />
            {[0, 60, 120].map((angle) => (
              <path
                key={angle}
                d="M0 -10V10"
                stroke="var(--ink-text)"
                strokeWidth="3"
                transform={`rotate(${angle})`}
              />
            ))}
            <circle r="4" />
          </g>
        ))}
      </g>
    </svg>
  );
}
