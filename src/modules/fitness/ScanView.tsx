"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BicepsFlexed,
  ChartNoAxesCombined,
  Download,
  Droplets,
  Gauge,
  Orbit,
  Percent,
  RotateCcw,
  ScanLine,
  Weight,
  X,
  Zap,
} from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { formatFitnessDate } from "./history";
import { type BcaSummary, regionKeys, regions } from "./model";
import { impedanceRows, scanSections } from "./scanReport";
import { drawBody } from "./bodyModel";
import { primary } from "./ui";
import styles from "./ScanView.module.css";

function SegmentMap({ scan }: { scan: BcaSummary }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<number | null>(null);
  const [angle, setAngle] = useState(0);
  const available = (key: "lean_kg" | "fat_kg") =>
    regionKeys.some((r) => scan.segments?.[r]?.[key] !== undefined);
  const lean = available("lean_kg"),
    fat = available("fat_kg");
  const [showFat, setShowFat] = useState(!lean && fat);
  const rotate = (a: number) => setAngle(((a % 360) + 360) % 360);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (canvas.current) drawBody(canvas.current, angle, showFat);
    });
    return () => cancelAnimationFrame(frame);
  }, [angle, showFat]);
  const projection = Math.cos((angle * Math.PI) / 180);
  const side = Math.abs(projection) < 0.05;
  const field = showFat ? "fat_kg" : "lean_kg";
  return (
    <section
      className={styles.stage}
      data-fat={showFat}
      aria-label="Segmental analysis"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <Orbit size={18} className={styles.tint} /> Body map
        </h3>
        {(lean || fat) && (
          <div className={styles.toggle}>
            <button
              disabled={!lean}
              aria-pressed={!showFat}
              onClick={() => setShowFat(false)}
            >
              Lean mass
            </button>
            <button
              disabled={!fat}
              aria-pressed={showFat}
              onClick={() => setShowFat(true)}
            >
              Fat mass
            </button>
          </div>
        )}
      </div>
      <div className={styles.figure}>
        <canvas
          ref={canvas}
          width={480}
          height={960}
          aria-label="Rotate body map"
          role="slider"
          tabIndex={0}
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={angle}
          aria-valuetext={angle + " degrees"}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowDown")
              rotate(angle - 15);
            else if (e.key === "ArrowRight" || e.key === "ArrowUp")
              rotate(angle + 15);
            else if (e.key === "Home") rotate(0);
            else if (e.key === "End") rotate(359);
            else return;
            e.preventDefault();
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = e.clientX - angle;
          }}
          onPointerMove={(e) => {
            if (
              drag.current !== null &&
              e.currentTarget.hasPointerCapture(e.pointerId)
            )
              rotate(Math.round(e.clientX - drag.current));
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        />
        {(lean || fat) &&
          regionKeys.map((region) => {
            const trunk = region === "trunk",
              leg = region.endsWith("leg");
            const isRightLimb = region.startsWith("right");
            const left =
              !trunk && (projection >= 0 ? isRightLimb : !isRightLimb);
            const v = scan.segments?.[region]?.[field];
            const offset = trunk ? 0 : Math.abs(projection) * (leg ? 6 : 13);
            const x = 50 + (left ? -offset : offset);
            const y = leg ? 64 : trunk ? 37 : 28;
            const lineY = leg ? 74 : trunk ? 46 : 19;
            return (
              <div key={region}>
                <svg
                  viewBox="0 0 100 100"
                  className={styles.leader}
                  aria-hidden
                >
                  <path
                    d={`M${x} ${y} L${left ? 30 : 70} ${lineY} H${left ? 10 : 90}`}
                  />
                  <circle cx={x} cy={y} r="1.8" opacity=".35" />
                  <circle cx={x} cy={y} r=".95" />
                </svg>
                <div
                  className={cn(
                    styles.readout,
                    left ? styles.left : styles.right,
                  )}
                  style={{ top: lineY + "%" }}
                >
                  <span>{regions[region]}</span>
                  <strong>
                    {v === undefined ? (
                      "—"
                    ) : (
                      <>
                        {v} <small>kg</small>
                      </>
                    )}
                  </strong>
                </div>
              </div>
            );
          })}
      </div>
      <div className={styles.controls}>
        <button aria-label="Rotate left" onClick={() => rotate(angle - 45)}>
          <ArrowLeft size={16} />
        </button>
        <button aria-label="Reset rotation" onClick={() => rotate(0)}>
          <RotateCcw size={15} />
          {angle === 0
            ? "Drag to rotate"
            : side
              ? "Side"
              : projection < 0
                ? "Back"
                : "Front"}{" "}
          · {angle}°
        </button>
        <button aria-label="Rotate right" onClick={() => rotate(angle + 45)}>
          <ArrowRight size={16} />
        </button>
      </div>
      <p className="text-center text-xs opacity-80">
        {lean || fat
          ? "Illustrative model · Values from this scan"
          : "Illustrative model · No segmental readings"}
      </p>
    </section>
  );
}

function Overview({ scan }: { scan: BcaSummary }) {
  const metrics = [
    { label: "Weight", value: scan.weight_kg, unit: "kg", Icon: Weight },
    {
      label: "Body fat",
      value: scan.body_fat_percent,
      unit: "%",
      Icon: Percent,
    },
    {
      label: "Skeletal muscle",
      value: scan.skeletal_muscle_mass_kg,
      unit: "kg",
      Icon: BicepsFlexed,
    },
    {
      label: "Body water",
      value: scan.body_water_l,
      unit: "L",
      Icon: Droplets,
    },
    { label: "BMI", value: scan.bmi, unit: "", Icon: Gauge },
    { label: "Total score", value: scan.total_score, unit: "", Icon: Activity },
  ].filter((m) => m.value !== undefined);
  const fat = scan.body_fat_mass_kg,
    free = scan.fat_free_mass_kg;
  return (
    <div className="flex min-w-0 flex-col justify-center gap-5 py-1">
      <h3 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <ChartNoAxesCombined className="text-(--series-primary)" size={20} />{" "}
        Scan overview
      </h3>
      <dl className={styles.metrics}>
        {metrics.map(({ label, value, unit, Icon }) => (
          <div key={label}>
            <dt>
              <Icon size={17} />
              {label}
            </dt>
            <dd>
              {value} <span>{unit}</span>
            </dd>
          </div>
        ))}
      </dl>
      {fat !== undefined && free !== undefined && fat + free > 0 && (
        <div className={styles.mass}>
          <h4 className="font-semibold">Mass distribution</h4>
          <div className={styles.bar} aria-hidden>
            <div style={{ width: (100 * free) / (free + fat) + "%" }} />
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-xs text-zinc-300">
            <span>
              Fat-free mass <b>{free} kg</b>
            </span>
            <span>
              Fat mass <b>{fat} kg</b>
            </span>
          </div>
        </div>
      )}
      {metrics.length < 3 && (
        <p className="text-sm text-zinc-400">
          This scan has limited readings. Use Edit in scan history to add
          measurements.
        </p>
      )}
    </div>
  );
}

export function ScanView({
  scan,
  close,
}: {
  scan: BcaSummary;
  close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function download() {
    setFailed(false);
    setBusy(true);
    try {
      const { createScanPdf } = await import("./scanPdf");
      createScanPdf(scan).save(`BCA-${scan.date}.pdf`);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const rows = impedanceRows(scan);
  return (
    <Dialog
      isOpen
      onClose={close}
      aria-label="Body composition report"
      className="@container flex max-h-[92dvh] max-w-5xl flex-col bg-(--surface)"
    >
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-(--hairline) px-4 py-3 @2xl:px-6 @2xl:py-4">
        <span className="mr-2 hidden size-11 items-center justify-center rounded-2xl bg-(--series-secondary)/10 text-(--series-secondary) @2xl:flex">
          <ScanLine size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold tracking-tight @2xl:text-xl">
            Body composition
          </h2>
          <p className="line-clamp-1 text-xs text-zinc-400 @2xl:text-sm">
            {formatFitnessDate(scan.date)}
            {scan.device && " · " + scan.device}
          </p>
        </div>
        <button
          className={primary}
          aria-label="Download PDF"
          onClick={download}
          disabled={busy}
        >
          <Download size={17} />
          <span className="hidden @lg:inline">
            {busy ? "Generating…" : "Download PDF"}
          </span>
          <span className="@lg:hidden">{busy ? "…" : "PDF"}</span>
        </button>
        <button
          aria-label="Close report"
          onClick={close}
          className="grid size-11 place-items-center rounded-full hover:bg-zinc-800"
        >
          <X size={20} />
        </button>
        {failed && (
          <p className="w-full text-sm text-danger" role="alert">
            The PDF could not be generated. Please try again.
          </p>
        )}
      </header>
      <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-3 @lg:p-6">
        <div className="grid gap-5 @3xl:grid-cols-[1.15fr_1fr]">
          <SegmentMap scan={scan} />
          <Overview scan={scan} />
        </div>
        <div className="grid gap-4">
          {scanSections(scan).map(([group, fields]) => (
            <section key={group} className={styles.section}>
              <h3>{group}</h3>
              <dl
                className={cn(
                  "grid gap-x-8",
                  fields.length > 1 && "@3xl:grid-cols-2",
                )}
              >
                {fields.map(({ label, value, key }) => (
                  <div key={key}>
                    <dt className={group === "Notes" ? "sr-only" : ""}>
                      {label}
                    </dt>
                    <dd className={group === "Notes" ? "" : "text-right"}>
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        {rows.length > 0 && (
          <section className={styles.section}>
            <h3>
              <Zap size={17} /> Impedance (Ω)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm whitespace-nowrap tabular-nums">
                <thead>
                  <tr>
                    {["kHz", ...regionKeys.map((k) => regions[k])].map((h) => (
                      <th scope="col" key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row[0]}>
                      {row.map((v, i) => (
                        <td key={i}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </Dialog>
  );
}
