import BlogCover from "./BlogCover";
import type { BlogPayload } from "../types";
import { cn } from "@/lib/utils";

// Keep the same print for a story across searches, archive pages and the editor.
function StoryArt({ slug }: { slug: string }) {
  let seed = 0;
  for (const char of slug)
    seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  const ink = "var(--ink-panel)",
    paper = "var(--ink-text)",
    gold = "var(--series-third)",
    mint = "var(--ink-chart)",
    blue = "var(--series-primary)",
    pink = "var(--series-fourth)",
    green = "var(--series-secondary)";
  const [sky, sun, far, near, base] = [
    [mint, paper, green, blue, ink],
    [ink, gold, pink, blue, paper],
    [gold, paper, pink, blue, ink],
    [blue, mint, green, ink, paper],
    [paper, pink, mint, green, ink],
  ][((seed >> 4) & 255) % 5];
  const scene = seed % 3;
  return (
    <svg
      viewBox="0 0 600 360"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="h-full w-full"
    >
      <rect width="600" height="360" fill={sky} />
      <g transform={seed & 8 ? "translate(600 0) scale(-1 1)" : undefined}>
        {scene === 0 ? (
          <>
            <circle cx="386" cy="157" r="104" fill={sun} />
            <path
              d="M0 161 98 119l91 53 60-24 28 16 90-54 106 53 127-80V360H0Z"
              fill={far}
            />
            <path
              d="M0 82 90 145l66 14 106 74 74-20 85-48 65 26 114-42V360H0Z"
              fill={near}
            />
            <path
              d="M0 185 Q120 205 203 260T413 269L600 193V360H0Z"
              fill={base}
            />
            <path
              d="M309 273q139 10 37 37t80 60h-140q-73-21 41-45t-18-52"
              fill={sky}
            />
            <path
              d="M87 78q10-4 17 5 6-12 17-13m12 27q11-4 18 5 5-12 16-13"
              fill="none"
              stroke={base}
              strokeWidth="3"
            />
          </>
        ) : scene === 1 ? (
          <>
            <circle cx="198" cy="168" r="121" fill={sun} />
            <path d="M0 232Q150 130 297 218T600 154V360H0Z" fill={far} />
            <path d="M0 204 Q130 262 307 224T600 219V360H0Z" fill={near} />
            <path d="M0 305Q81 218 270 267T600 209V360H0Z" fill={base} />
            {Array.from({ length: 10 }, (_, i) => (
              <path
                key={i}
                d="M0 313Q81 226 270 275T600 217"
                transform={`translate(0 ${i * 11})`}
                fill="none"
                stroke={sky}
                strokeWidth="2"
              />
            ))}
            <path
              d="M390 178h89l-15 11h-61zm45-7h-40l40-84zm6 0V74l33 97z"
              fill={base}
            />
          </>
        ) : (
          <>
            <circle cx="195" cy="104" r="61" fill={sun} />
            <path d="M0 198 600 103V360H0Z" fill={far} />
            <path
              d="M600 360H286V173a131 131 0 0 1 262 0v187h-63V173a68 68 0 0 0-136 0v187Z"
              fill={base}
            />
            <path
              d="M417 105a68 68 0 0 1 68 68v187h-57V173q0-43-38-62Z"
              fill={near}
            />
            <path
              d="M600 360V232H306v24h-48v24h-48v24h-48v24h-48v32z"
              fill={near}
            />
            <path d="M306 232h294v128H114Z" fill={base} />
            <path d="M0 119l90 69v172H0Z" fill={base} />
          </>
        )}
      </g>
    </svg>
  );
}

export default function StoryCover({
  post,
  className,
  eager = false,
}: {
  post: Pick<BlogPayload, "slug" | "cover_image_url" | "cover_image_alt">;
  className: string;
  eager?: boolean;
}) {
  const art = <StoryArt slug={post.slug} />;
  return (
    <div className={cn("overflow-hidden bg-zinc-900", className)}>
      {post.cover_image_url && /^https?:\/\//i.test(post.cover_image_url) ? (
        <BlogCover
          src={post.cover_image_url}
          alt={post.cover_image_alt || ""}
          className="h-full w-full object-cover"
          fallback={art}
          loading={eager ? "eager" : "lazy"}
        />
      ) : (
        art
      )}
    </div>
  );
}
