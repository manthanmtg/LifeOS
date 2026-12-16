"use client";

import {
  Move,
  Activity,
  Ellipsis,
  PawPrint,
  ChevronRight,
  Droplet,
  Pill,
  Stethoscope,
  Syringe,
} from "lucide-react";
import { useState } from "react";
import CoverPositionModal, { coverObjectPosition } from "./CoverPositionModal";
import ActionMenu from "@/components/ui/ActionMenu";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { PROFILE_TYPE_CONFIG } from "./constants";
import { getInitials, formatDate } from "./helpers";
import { getProfileOverviewSnapshot, getProfileAlerts } from "./selectors";
import type { HealthProfile } from "./types";

interface ProfileCardProps {
  profile: HealthProfile;
  onClick: () => void;
  onAdd: (tab: "vaccinations" | "medications" | "visits") => void;
  onSaveCover: (position: number) => Promise<void>;
}

export default function ProfileCard({
  profile,
  onClick,
  onAdd,
  onSaveCover,
}: ProfileCardProps) {
  const {
    name,
    type,
    relation,
    profile_pic,
    blood_group,
    vaccinations,
    visits,
  } = profile.payload;
  const [positioning, setPositioning] = useState(false);
  const position = profile.payload.cover_position ?? 50;
  const pet = type === "pet";
  const config = PROFILE_TYPE_CONFIG[type];
  const photo =
    profile_pic &&
    `data:${profile_pic.content_type};base64,${profile_pic.data}`;
  const {
    activeConditionCount,
    activeMedicationCount,
    latestVisit,
    nextTimelineItem: next,
  } = getProfileOverviewSnapshot(profile);
  const alerts = getProfileAlerts(profile).length;
  const stats = [
    { icon: Syringe, count: vaccinations.length, label: "vaccination" },
    { icon: Pill, count: activeMedicationCount, label: "active med" },
    { icon: Activity, count: activeConditionCount, label: "condition" },
    { icon: Stethoscope, count: visits.length, label: "visit" },
  ].filter((stat) => stat.count > 0);

  const otherRecords =
    profile.payload.lab_results.length +
    profile.payload.documents.length +
    profile.payload.measurements.length +
    profile.payload.conditions.length +
    profile.payload.medications.length;

  const portrait = photo ? (
    <div
      className={cn(
        "pointer-events-none relative shrink-0 overflow-hidden",
        pet ? "aspect-[2/1] w-full rounded-t-2xl" : "size-14 rounded-full",
      )}
    >
      <Image
        src={photo}
        alt=""
        fill
        unoptimized
        className="object-cover"
        style={
          pet ? { objectPosition: coverObjectPosition(position) } : undefined
        }
      />
    </div>
  ) : pet ? (
    <div className="grid aspect-[2/1] place-items-center rounded-t-2xl bg-gradient-to-br from-warning/15 to-accent/10">
      <PawPrint strokeWidth={1.25} className="size-14 text-zinc-400" />
    </div>
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-14 shrink-0 items-center justify-center rounded-full text-lg font-semibold",
        config.bg,
        "text-zinc-200",
      )}
    >
      {getInitials(name)}
    </span>
  );

  return (
    <article className="group relative flex min-w-0 flex-col rounded-2xl border border-zinc-800 bg-zinc-900 shadow-sm transition-colors hover:border-accent/50">
      {pet && portrait}
      <div
        className={cn(
          "flex items-center gap-2 px-4 sm:gap-3 sm:px-5",
          pet ? "pt-1" : "py-4",
        )}
      >
        {!pet && portrait}
        <div className="min-w-0 flex-1">
          {/* The workspace active filter would shrink the absolute hit area to the name on press. */}
          <button
            aria-label={`Open ${name}`}
            onClick={onClick}
            title={name}
            className={cn(
              "active:filter-none! block max-w-full cursor-pointer truncate text-left font-bold tracking-tight text-zinc-50 after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent",
              pet ? "text-xl" : "text-lg",
            )}
          >
            {name}
          </button>
          {(!pet ||
            (relation?.trim() && relation.trim().toLowerCase() !== "pet")) && (
            <p className="truncate text-sm text-zinc-400">
              {relation?.trim() || config.label}
            </p>
          )}
        </div>
        {blood_group && blood_group !== "unknown" && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-danger/15 bg-danger/10 px-2 py-1 text-xs font-semibold text-zinc-200">
            <Droplet className="size-3.5 text-danger" />
            <span className="sr-only">Blood group</span>
            {blood_group}
          </span>
        )}
        <div className="-mr-3">
          <ActionMenu label={`Quick actions for ${name}`} icon={Ellipsis}>
            {pet && photo && (
              <button
                onClick={() => setPositioning(true)}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium text-zinc-100 hover:bg-zinc-800 focus-visible:outline-accent"
              >
                <Move className="size-4 text-accent" />
                Reposition cover
              </button>
            )}
            {(
              [
                ["vaccinations", Syringe, "Add vaccination"],
                ["medications", Pill, "Add medication"],
                ["visits", Stethoscope, "Add visit"],
              ] as const
            ).map(([tab, Icon, label]) => (
              <button
                key={tab}
                onClick={() => onAdd(tab)}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium text-zinc-100 hover:bg-zinc-800 focus-visible:outline-accent"
              >
                <Icon className="size-4 text-accent" />
                {label}
              </button>
            ))}
          </ActionMenu>
        </div>
      </div>
      <div
        className={cn(
          "mx-4 flex items-center gap-2 pb-4 text-sm text-zinc-300 sm:mx-5",
          !pet && "border-t border-zinc-800/70 pt-3",
        )}
      >
        <div className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-2">
          {stats.map(({ icon: Icon, count, label }) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <Icon className="size-4 text-accent" />
              {count} {label}
              {count === 1 ? "" : "s"}
            </span>
          ))}
          {!stats.length && (
            <span>
              {otherRecords
                ? `${otherRecords} record${otherRecords === 1 ? "" : "s"}`
                : "No records yet"}
            </span>
          )}
          {alerts > 0 && (
            <span className="rounded-md bg-warning/15 px-2 py-1 text-xs font-semibold">
              {alerts} alert{alerts === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <ChevronRight className="size-4 shrink-0 text-zinc-400 group-hover:text-accent" />
      </div>
      {next && !alerts ? (
        <p className="mx-4 mb-4 wrap-anywhere text-xs text-zinc-300 sm:mx-5">
          Due {formatDate(next.date)} ·{" "}
          {next.kind === "medication" ? "Refill " : ""}
          {next.label}
        </p>
      ) : (
        latestVisit && (
          <p className="mx-4 mb-4 text-xs text-zinc-400 sm:mx-5">
            Last visit · {formatDate(latestVisit.date)}
          </p>
        )
      )}
      {positioning && photo && (
        <CoverPositionModal
          src={photo}
          name={name}
          initial={position}
          onClose={() => setPositioning(false)}
          onSave={onSaveCover}
        />
      )}
    </article>
  );
}
