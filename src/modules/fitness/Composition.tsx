"use client";
import Image from "next/image";
import { BicepsFlexed, Droplets, Percent, Plus, ScanLine } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatFitnessDate } from "./history";
import type { BcaSummary } from "./model";
import { primary } from "./ui";
import styles from "./Fitness.module.css";

export function Composition({
  scan,
  addBca,
}: {
  scan?: BcaSummary;
  addBca: () => void;
}) {
  const metrics = [
    {
      label: "Body fat",
      value: scan?.body_fat_percent,
      unit: "%",
      Icon: Percent,
      color: "text-(--series-third)",
    },
    {
      label: "Skeletal muscle",
      value: scan?.skeletal_muscle_mass_kg,
      unit: "kg",
      Icon: BicepsFlexed,
      color: "text-(--series-primary)",
    },
    {
      label: "Body water",
      value: scan?.body_water_l,
      unit: "L",
      Icon: Droplets,
      color: "text-(--series-secondary)",
    },
  ];
  return (
    <section
      className={cn(
        styles.composition,
        "relative isolate flex flex-col-reverse items-center justify-between overflow-hidden rounded-3xl p-5 @2xl:flex-row @2xl:p-7",
      )}
    >
      <div className="relative z-10 w-full @2xl:w-[60%]">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-widest text-zinc-300 uppercase">
          <ScanLine size={17} className="text-(--series-primary)" />
          {scan ? "Latest scan · " + formatFitnessDate(scan.date) : "BCA scan"}
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight @lg:text-3xl">
          Body composition
        </h2>
        {!scan && (
          <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-400">
            Track changes in muscle, fat and water across scans.
          </p>
        )}
        <dl className="my-5 flex flex-wrap gap-x-3 gap-y-3 @lg:gap-x-5">
          {metrics.map(({ label, value, unit, Icon, color }) => (
            <div key={label}>
              <dt className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                <Icon size={17} className={color} />
                {label}
              </dt>
              {scan && (
                <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                  {value ?? "—"}{" "}
                  <span className="text-sm text-zinc-400">{unit}</span>
                </dd>
              )}
            </div>
          ))}
        </dl>
        <button className={primary} onClick={addBca}>
          <Plus size={17} />
          {scan ? "Add another scan" : "Add first scan"}
        </button>
      </div>
      <Image
        alt=""
        src="/fitness/scan.webp"
        width={840}
        height={560}
        loading="eager"
        unoptimized
        className="relative z-10 mb-2 h-40 w-auto max-w-full object-contain @2xl:absolute @2xl:right-0 @2xl:mb-0 @2xl:h-[92%] @2xl:w-[42%] @4xl:right-[3%]"
      />
    </section>
  );
}
