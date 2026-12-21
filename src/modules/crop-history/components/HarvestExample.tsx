"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { evaluateAllCalculatedFields } from "../FormulaEngine";
import { CropIcon } from "./CropArtwork";

const examples = {
  Coffee: { values: ["720", "480", "5000"], price: "₹ per bag" },
  Areca: { values: ["150", "250", "320"], price: "₹ per kg" },
  Pepper: { values: ["30", "45", "600"], price: "₹ per kg" },
};

type Crop = keyof typeof examples;

export function HarvestExample() {
  const [crop, choose] = useState<Crop>("Coffee");
  const [values, setValues] = useState(examples.Coffee.values);
  const coffee = crop === "Coffee";
  const field = coffee ? "undried" : "weight";
  const fields = [
    {
      id: "weight_kg",
      label: coffee ? "Undried weight" : "Total weight",
      formula: `SUM(${field})`,
      unit: " kg",
    },
    coffee
      ? {
          id: "approx_bags",
          label: "Bags",
          formula: "ROUND(SUM(undried) / BAG_SIZE, 1)",
          unit: "",
        }
      : {
          id: "best",
          label: "Best area yield",
          formula: "MAX(weight)",
          unit: " kg",
        },
    {
      id: "income",
      label: "Estimated income",
      formula: coffee ? "approx_bags * avg_price" : "SUM(weight) * avg_price",
      unit: "",
    },
  ];
  const [a, b, price] = values.map(Number);
  const result = evaluateAllCalculatedFields(fields, {
    areaValues: { north: { [field]: a }, south: { [field]: b } },
    summaryValues: { avg_price: price },
    constants: { BAG_SIZE: 120 },
    calculatedValues: {},
    areaIds: ["north", "south"],
  });
  const valid = values.every(
    (v) => v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0,
  );
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1">
        {(Object.keys(examples) as Crop[]).map((name) => (
          <button
            key={name}
            aria-pressed={crop === name}
            onClick={() => {
              choose(name);
              setValues(examples[name].values);
            }}
            className="flex min-h-11 items-center gap-1 rounded-xl border border-transparent px-1.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 aria-pressed:border-success/30 aria-pressed:bg-success/10 sm:px-3"
          >
            <CropIcon name={name} />
            {name}
          </button>
        ))}
      </div>
      <p className="my-4 text-sm leading-6 text-zinc-300">
        {coffee
          ? "For this example, 120 kg of undried coffee makes one bag. Set BAG_SIZE to 120 in Constants."
          : "Use weight in kilograms for each area and enter the price per kilogram once for the period."}
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {["North (kg)", "South (kg)", examples[crop].price].map((label, i) => (
          <label
            key={label}
            className="text-xs font-medium text-zinc-300 last:max-sm:col-span-2"
          >
            {label}
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={values[i]}
              onChange={(e) =>
                setValues(values.map((v, j) => (i === j ? e.target.value : v)))
              }
              className="mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-base text-zinc-100 focus:outline-success"
            />
          </label>
        ))}
      </div>
      <div
        className="mt-5 divide-y divide-zinc-800 rounded-2xl border border-zinc-800"
        aria-live="polite"
      >
        {fields.map((f) => (
          <div
            key={f.id}
            className="rounded-b-2xl p-3 last:bg-success/10 sm:p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-zinc-200">
              {f.label}
              <output className="text-lg font-semibold tabular-nums text-zinc-50">
                {valid
                  ? (f.id === "income" ? "₹" : "") +
                    result[f.id].toLocaleString("en-IN", {
                      maximumFractionDigits: 2,
                    }) +
                    f.unit
                  : "—"}
              </output>
            </div>
            <code className="text-xs text-zinc-300">{f.formula}</code>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-zinc-400">
        <span>
          {valid
            ? "Sample values only. Your records stay unchanged."
            : "Enter a non-negative number in every field."}
        </span>
        <button
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-sm hover:bg-zinc-800"
          onClick={() => setValues(examples[crop].values)}
        >
          <RotateCcw className="size-4" />
          Reset
        </button>
      </div>
    </div>
  );
}
