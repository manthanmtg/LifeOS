"use client";

import Image from "next/image";
import { Cake, Heart, Plus } from "lucide-react";
import { memo, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { Person } from "../types";
import {
  getDaysSinceDate,
  getDerivedLastContacted,
  getBirthdayDetails,
} from "../insights";
import { interactionLabels } from "./interactions";

const colors = [
  "var(--accent)",
  "var(--series-fourth)",
  "var(--series-primary)",
  "var(--series-third)",
  "var(--series-secondary)",
];

function PortraitBand({ variant }: { variant: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 92"
      preserveAspectRatio="none"
      className="absolute inset-x-0 top-0 h-24 w-full rounded-t-2xl bg-[var(--portrait)]/15 text-[var(--portrait)]"
    >
      <g fill="none" stroke="currentColor" strokeWidth="0.8" opacity=".36">
        {Array.from({ length: 24 }, (_, i) => (
          <path
            key={i}
            d={`M-10 ${-30 + i * 6} C80 ${130 - variant * 26 + i * 2} 100 ${-70 + variant * 21 + i * 6} 190 ${36 + i * 2} S300 ${-32 + variant * 28 + i * 3} 380 ${-12 + i * 6}`}
          />
        ))}
      </g>
    </svg>
  );
}

function contactLabel(person: Person) {
  const last = getDerivedLastContacted(person);
  const days = getDaysSinceDate(last);
  if (days === null || !last) return "No interactions yet";
  const interaction = person.payload.interactions?.findLast(
    (item) => item.date === last,
  );
  const when =
    days === 0
      ? "today"
      : days === 1
        ? "yesterday"
        : days < 0
          ? last
          : `${days} days ago`;
  return `${interaction ? interactionLabels[interaction.type] : "Last contact"} · ${when}`;
}

function PersonCard({
  person,
  featured,
  compact = false,
  showBirthday = true,
  onView,
  onToggleFavorite,
  onQuickLog,
}: {
  person: Person;
  featured: boolean;
  compact?: boolean;
  showBirthday?: boolean;
  onView: (person: Person) => void;
  onToggleFavorite: (person: Person) => Promise<void>;
  onQuickLog: (person: Person) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const {
    name,
    profile_pic,
    avatar_url,
    relationship,
    company,
    is_favorite,
    birthday,
  } = person.payload;
  const photo = profile_pic
    ? `data:${profile_pic.content_type};base64,${profile_pic.data}`
    : avatar_url;
  const variant = Array.from(name).reduce(
    (n, c) => (n * 7 + c.charCodeAt(0)) % colors.length,
    0,
  );
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  const occasion = getBirthdayDetails(birthday);
  return (
    <article
      style={{ "--portrait": colors[variant] } as CSSProperties}
      className={cn(
        "relative flex items-center",
        featured
          ? "snap-start flex-col rounded-2xl border border-zinc-800 bg-zinc-900 px-5 pt-12 shadow-sm"
          : "gap-3 px-3 py-4 max-sm:pb-9 hover:bg-zinc-800/30 sm:gap-4 sm:px-5",
        compact && "max-sm:px-3 max-sm:pt-4 max-sm:[&>svg]:h-10",
      )}
    >
      {featured && <PortraitBand variant={variant} />}
      <div
        className={cn(
          "relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--portrait)_24%,var(--color-zinc-900))] font-semibold text-[color-mix(in_srgb,var(--portrait)_50%,var(--color-zinc-50))]",
          featured
            ? "size-24 text-4xl ring-4 ring-zinc-900"
            : "size-11 text-base",
          compact && "max-sm:size-12 max-sm:text-lg",
        )}
      >
        {photo && !failed ? (
          <Image
            src={photo}
            alt=""
            fill
            unoptimized
            onError={() => setFailed(true)}
            className="object-cover"
          />
        ) : (
          initials
        )}
      </div>
      <div
        className={cn(
          "min-w-0",
          featured ? "my-4 w-full text-center" : "flex-1",
          compact && "max-sm:my-1",
        )}
      >
        <h3
          className={cn(
            "font-semibold tracking-tight text-zinc-50",
            featured ? "text-xl" : "text-base",
            compact && "max-sm:text-base",
          )}
        >
          <button
            className="block w-full truncate text-inherit [text-align:inherit] after:absolute after:inset-0 after:rounded-xl hover:underline focus-visible:after:ring-2 focus-visible:after:ring-accent active:filter-none!"
            onClick={() => onView(person)}
          >
            {name}
          </button>
        </h3>
        <p className="truncate text-sm text-zinc-400 first-letter:uppercase">
          {relationship}
          {company && ` · ${company}`}
        </p>
      </div>
      <button
        aria-label={`Inner circle for ${name}`}
        aria-pressed={!!is_favorite}
        title={is_favorite ? "Remove from inner circle" : "Add to inner circle"}
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          try {
            await onToggleFavorite(person);
          } finally {
            setSaving(false);
          }
        }}
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-full transition-colors hover:text-danger",
          featured
            ? "absolute top-3 right-3 bg-zinc-900 text-danger shadow-sm"
            : "relative order-last text-zinc-400 hover:bg-zinc-800",
          is_favorite && "text-danger",
        )}
      >
        <Heart
          className="size-[18px]"
          fill={is_favorite ? "currentColor" : "none"}
        />
      </button>
      <div
        className={cn(
          "flex items-center justify-between gap-2",
          featured ? "mt-auto w-full border-t border-zinc-800 py-2" : "sm:w-72",
          !featured && "max-sm:contents",
        )}
      >
        <p
          className={cn(
            "flex items-center gap-2 text-sm text-zinc-400",
            !featured &&
              "pointer-events-none max-sm:absolute max-sm:bottom-3 max-sm:left-[68px] max-sm:text-xs",
          )}
        >
          {showBirthday && occasion?.isUpcoming ? (
            <>
              <Cake className="size-4 text-accent" />
              Birthday{" "}
              {occasion.daysUntil === 0
                ? "today"
                : new Date(occasion.nextBirthday).toLocaleDateString(
                    undefined,
                    { month: "short", day: "numeric" },
                  )}
            </>
          ) : (
            contactLabel(person)
          )}
        </p>
        <button
          disabled={saving}
          aria-label={`Log interaction with ${name}`}
          onClick={() => onQuickLog(person)}
          className="relative inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
        >
          <Plus className="size-4" />
          Log
        </button>
      </div>
    </article>
  );
}

export default memo(PersonCard);
