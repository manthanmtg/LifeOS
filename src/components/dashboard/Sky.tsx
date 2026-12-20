// Decorative landscape. Keep the sun circular by cropping its container.
export default function Sky({ hour }: { hour: number }) {
  const hue =
    hour < 5 || hour >= 21 ? 45 : hour < 12 ? -28 : hour < 17 ? 165 : 0;
  return (
    <div
      className="absolute inset-0 overflow-hidden pointer-events-none"
      aria-hidden="true"
      style={{ background: "#191d3e" }}
    >
      <div className="absolute h-full right-[-208px] sm:right-[-65px] lg:right-0 w-[1180px] lg:w-[1060px]">
        <svg
          className="absolute inset-0 w-full h-full"
          style={{ filter: "hue-rotate(" + hue + "deg)" }}
          viewBox="0 0 860 180"
          preserveAspectRatio="xMaxYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="dusk" x2="0.9" y2="0.45">
              <stop stopColor="#161a39" />
              <stop offset=".47" stopColor="#403667" />
              <stop offset=".77" stopColor="#946895" />
              <stop offset="1" stopColor="#ffac87" />
            </linearGradient>
            <linearGradient id="night">
              <stop stopColor="#191d3e" />
              <stop offset=".32" stopColor="#191d3e" stopOpacity=".92" />
              <stop offset=".76" stopColor="#262348" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="sun" x2="0" y2="1">
              <stop stopColor="#fff7c1" />
              <stop offset="1" stopColor="#ffb47e" />
            </linearGradient>
            <radialGradient id="halo">
              <stop stopColor="#ffb270" stopOpacity=".85" />
              <stop offset="1" stopColor="#ffb270" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path fill="url(#dusk)" d="M0 0H860V180H0Z" />
          <circle cx="654" cy="93" r="139" fill="url(#halo)" />
          <circle cx="654" cy="93" r="36" fill="url(#sun)" />
          <g fill="#fffbef" opacity=".84">
            <circle cx="426" cy="29" r="1.25" />
            <circle cx="574" cy="54" r=".9" />
            <circle cx="501" cy="60" r=".8" />
            <circle cx="711" cy="25" r=".8" />
            <circle cx="458" cy="71" r=".9" />
            <circle cx="558" cy="22" r="1" />
            <circle cx="810" cy="46" r="1" />
          </g>
          <path
            fill="#a26d89"
            d="M280 125L499 79 545 91 593 84 621 97 675 105 755 76 820 88 860 70V180H280Z"
          />
          <path
            fill="#735582"
            d="M250 100L417 65 500 96 533 88 580 103 625 114 705 123 785 93 860 91V180H250Z"
          />
          <path
            fill="#514276"
            d="M330 155L468 121 504 127 632 122 719 99 815 60 860 65V180H330Z"
          />
          <path
            fill="#392f60"
            d="M180 46L354 72 453 116 509 123 552 140 652 154 784 117 860 95V180H180Z"
          />
          <path
            fill="#262341"
            d="M350 180L528 162 619 158 683 142 735 126 798 96 860 85V180Z"
          />
          <path fill="url(#night)" d="M0 0H860V180H0Z" />
          <path
            stroke="#533b56"
            fill="none"
            strokeWidth="1.4"
            strokeLinecap="round"
            d="M557 70q4 -1 7 3q2 -4 7 -5M579 62q3 -1 5 2q2 -3 5 -4"
          />
        </svg>
      </div>
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg,#191d3ef5 0%,#191d3e9e 52%,transparent 96%),linear-gradient(0deg,color-mix(in srgb,var(--accent) 14%,transparent),transparent)",
        }}
      />
    </div>
  );
}
