// Night watch illustration. The foreground stays anchored as the banner widens.
export function Coast() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 610 250"
      preserveAspectRatio="xMaxYMax meet"
      className="pointer-events-none absolute right-0 bottom-0 h-full w-full max-w-[48rem]"
    >
      <defs>
        <radialGradient id="coast-sky" cx=".74" cy=".75" r=".72">
          <stop stopColor="var(--ink-chart)" stopOpacity=".73" />
          <stop
            offset=".52"
            stopColor="var(--series-primary)"
            stopOpacity=".48"
          />
          <stop offset="1" stopColor="var(--ink-panel)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="coast-beam">
          <stop stopColor="var(--ink-chart)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--ink-text)" stopOpacity=".62" />
        </linearGradient>
        <linearGradient id="coast-water" x2="0" y2="1">
          <stop stopColor="var(--ink-chart)" stopOpacity=".54" />
          <stop offset="1" stopColor="var(--ink-panel)" />
        </linearGradient>
        <linearGradient id="coast-fade">
          <stop stopColor="var(--ink-panel)" />
          <stop offset="1" stopColor="var(--ink-panel)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path fill="url(#coast-sky)" d="M0 0H610V250H0z" />
      {Array.from({ length: 46 }, (_, i) => (
        <circle
          key={i}
          cx={90 + ((i * 79) % 510)}
          cy={8 + ((i * i * 17) % 123)}
          r={i % 4 === 0 ? 1.25 : 0.65}
          fill="var(--ink-text)"
          opacity=".6"
        />
      ))}
      <circle cx="363" cy="110" r="38" fill="var(--ink-chart)" opacity=".11" />
      <circle cx="363" cy="110" r="30" fill="var(--ink-text)" opacity=".9" />
      <path fill="url(#coast-beam)" d="M478 68 110 131V24L478 63Z" />
      <path
        fill="var(--ink-panel)"
        opacity=".38"
        d="M0 171 174 114 226 147 289 130 325 139 383 114 458 155 529 151 610 89V204H0Z"
      />
      <path
        fill="var(--ink-panel)"
        opacity=".64"
        d="m0 154 183-11 66 23 64-18 40 11 43-13 69 12 145-46v94H0Z"
      />
      <path fill="url(#coast-water)" d="M0 167H610V250H0Z" />
      <g stroke="var(--ink-chart)" strokeLinecap="round">
        {Array.from({ length: 38 }, (_, i) => (
          <path
            key={i}
            opacity=".38"
            d={`M${110 + ((i * 97) % 360)} ${170 + ((i * 31) % 77)}h${(i % 5) * 6 + 4}`}
          />
        ))}
      </g>
      <path
        d="M335 171h55m-44 4h38m-51 6h30m6 0h14m-33 8h22m-14 7h18m-27 10h12"
        stroke="var(--ink-text)"
        opacity=".65"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <g fill="var(--ink-panel)">
        <path d="M278 203h38l-7 6h-25zM299 200l-1-34-17 34z" />
        <path fill="var(--ink-text)" d="M302 173v27h12z" opacity=".7" />
        <path d="m560 148 50-24v126H335l15-12 34-6 8-18 36-11 16-31 53-14z" />
        <path d="M460 173 472 79h21l12 93Z" fill="var(--ink-text)" />
        <path d="m483 79 10 0 12 93-24-5z" fill="var(--ink-chart)" />
        <path d="m472 79-2-5h25l-2 5zm1-6V57h19v16zm-5-16 14-11 15 11zm12-10v-6h4v6zM476 91h6v10h-6zm-3 26h7v10h-7zm-4 30q5-10 10 0v19h-10z" />
        <path fill="var(--warning)" d="M475 60h8v11h-8zm10 0h4v11h-4z" />
        <path fill="var(--ink-text)" d="M508 147h35v15h-35z" />
        <path d="m501 148 13-13h22l14 13zm12 5h6v7h-6zm11 0h6v7h-6z" />
        {[548, 564, 581, 600, 430, 445].map((x, i) => (
          <path
            key={x}
            transform={`translate(${x} ${i > 3 ? 188 : 156}) scale(${0.55 + (i % 4) * 0.22})`}
            d="M0-53-9-26-5-28-15-7-4-10-4 6H4V-10L15-7 5-28 9-26Z"
          />
        ))}
      </g>
      <path
        d="m355 102 6 3 6-5m-27 19 6 3 5-4m18-26 5 2 5-4"
        stroke="var(--ink-panel)"
        strokeWidth="2"
        fill="none"
      />
      <path
        d="m392 214 38-10 17-30 49-15 60-1-95 22-11 20z"
        fill="var(--ink-chart)"
        opacity=".28"
      />
      <path fill="url(#coast-fade)" d="M0 0H255V250H0Z" />
    </svg>
  );
}
