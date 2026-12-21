"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import {
  Activity,
  List,
  ChevronLeft,
  Ellipsis,
  FileText,
  HeartPulse,
  Pencil,
  Pill,
  Plus,
  Ruler,
  Stethoscope,
  Syringe,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import ActionMenu from "@/components/ui/ActionMenu";
import { PROFILE_TYPE_CONFIG } from "./constants";
import { getInitials, profilePhotoUrl } from "./helpers";
import type { DetailTab, HealthProfile } from "./types";

const sections = [
  { key: "overview", label: "Overview", icon: HeartPulse, record: "Condition" },
  {
    key: "vaccinations",
    label: "Vaccines",
    icon: Syringe,
    record: "Vaccination",
  },
  {
    key: "medications",
    label: "Medications",
    icon: Pill,
    record: "Medication",
  },
  { key: "visits", label: "Visits", icon: Stethoscope, record: "Visit" },
  {
    key: "lab_results",
    label: "Lab results",
    icon: Activity,
    record: "Lab result",
  },
  {
    key: "body_stats",
    label: "Body stats",
    icon: Ruler,
    record: "Measurement",
  },
  { key: "documents", label: "Documents", icon: FileText, record: "Document" },
] as const;

interface Props {
  profile: HealthProfile;
  activeTab: DetailTab;
  onTab: (tab: DetailTab) => void;
  onAdd: (tab: DetailTab) => void;
  onBack: () => void;
  onPreview: (src: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}

export default function ProfileHeader({
  profile,
  activeTab,
  onTab,
  onBack,
  onPreview,
  onEdit,
  onDelete,
  onAdd,
}: Props) {
  const p = profile.payload;
  const type = PROFILE_TYPE_CONFIG[p.type];
  const photo = profilePhotoUrl(profile, "avatar");
  const preview = profilePhotoUrl(profile, "original");
  const mobileSection = activeTab === "overview" ? "vaccinations" : activeTab;
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const container = nav.current;
    const active = container?.querySelector<HTMLButtonElement>(
      '[aria-pressed="true"]',
    );
    if (container && active && container.scrollWidth > container.clientWidth) {
      container.scrollLeft =
        active.offsetLeft - (container.clientWidth - active.offsetWidth) / 2;
    }
  }, [activeTab]);

  return (
    <header className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          aria-label="Back to health profiles"
          onClick={onBack}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-zinc-300 hover:text-zinc-50"
        >
          <ChevronLeft className="size-4" />
          Health
        </button>
        <div className="flex items-center gap-1">
          <ActionMenu label="Add record" icon={Plus} showLabel>
            {sections.map(({ key, icon: Icon, record }) => (
              <button
                key={key}
                onClick={() => onAdd(key)}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm text-zinc-100 hover:bg-zinc-800"
              >
                <Icon className="size-4 text-accent" />
                {record}
              </button>
            ))}
          </ActionMenu>
          <ActionMenu label="Profile actions" icon={Ellipsis}>
            <button
              onClick={onEdit}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm text-zinc-100 hover:bg-zinc-800"
            >
              <Pencil className="size-4" />
              Edit profile
            </button>
            <button
              onClick={onDelete}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm text-danger hover:bg-danger/10"
            >
              <Trash2 className="size-4" />
              Delete profile
            </button>
          </ActionMenu>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <button
          disabled={!photo}
          aria-label={`Preview photo of ${p.name}`}
          onClick={() => preview && onPreview(preview)}
          className={cn(
            "relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-full text-2xl font-bold text-zinc-100 ring-4 ring-accent/10 enabled:hover:ring-accent/30 sm:size-24",
            type.bg,
          )}
        >
          {photo ? (
            <Image
              src={photo}
              alt=""
              fill
              unoptimized
              className="object-cover"
            />
          ) : (
            getInitials(p.name)
          )}
        </button>
        <div className="min-w-0 space-y-1.5">
          <h1 className="wrap-anywhere text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
            {p.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-300 wrap-anywhere">
            <type.icon className="size-4 text-accent" />
            {p.relation?.trim() || type.label}
            {p.gender && (
              <span className="border-l border-zinc-700 pl-2 capitalize">
                {p.gender}
              </span>
            )}
            {p.blood_group && p.blood_group !== "unknown" && (
              <span className="rounded-full bg-danger/10 px-2 text-sm font-semibold">
                <span className="sr-only">Blood group </span>
                {p.blood_group}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center border-b border-zinc-800">
        <nav
          ref={nav}
          aria-label="Health records"
          className="relative flex min-w-0 flex-1 gap-4 overflow-x-auto sm:gap-6"
        >
          {sections.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              aria-pressed={activeTab === key}
              onClick={() => onTab(key)}
              className={cn(
                key === "overview" || key === mobileSection
                  ? "flex"
                  : "hidden sm:flex",
                "min-h-12 shrink-0 items-center gap-2 border-b-2 px-1 text-sm font-medium outline-offset-[-3px] transition-colors",
                activeTab === key
                  ? "border-accent text-zinc-50"
                  : "border-transparent text-zinc-400 hover:text-zinc-100",
              )}
            >
              <Icon
                className={cn("size-4", activeTab === key && "text-accent")}
              />
              {label}
            </button>
          ))}
        </nav>
        <div className="border-l border-zinc-800 lg:hidden">
          <ActionMenu icon={List} label="All sections">
            {sections.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => onTab(key)}
                aria-pressed={key === activeTab}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm text-zinc-100 hover:bg-zinc-800 aria-pressed:bg-accent/10"
              >
                <Icon className="size-4 text-accent" />
                {label}
              </button>
            ))}
          </ActionMenu>
        </div>
      </div>
    </header>
  );
}
