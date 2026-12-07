"use client";

import { useState } from "react";
import { Plus, RotateCcw } from "lucide-react";
import { activities, type Workout } from "./model";
import { formatFitnessDate } from "./history";
import { matchingWorkout, type FitnessRecord } from "./records";
import { button, Field, input, panel, primary } from "./ui";

export function Workouts({
  records,
  add,
  repeat,
  edit,
  remove,
}: {
  records: FitnessRecord<Workout>[];
  add: () => void;
  repeat: (workout: Workout) => void;
  edit: (id: string) => void;
  remove: (id: string, label: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [activity, setActivity] = useState("");
  const visible = records.filter(
    (record) =>
      (!activity || record.payload.activity === activity) &&
      matchingWorkout(record, search),
  );

  return (
    <div className="space-y-4">
      <button className={primary} onClick={add}>
        <Plus size={16} /> Log workout
      </button>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Search workouts or exercises"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          type="search"
        />
        <label className="grid gap-1.5 text-sm text-zinc-300">
          Filter by activity
          <select
            className={input}
            value={activity}
            onChange={(event) => setActivity(event.target.value)}
          >
            <option value="">All activities</option>
            {Object.entries(activities).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {visible.length === 0 && (
        <p className={`${panel} text-sm text-zinc-400`}>
          {records.length === 0
            ? "No workouts recorded."
            : "No workouts match these filters."}
        </p>
      )}
      {visible.map(({ _id, payload }) => (
        <article className={panel} key={_id}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-zinc-100">{payload.title}</h2>
              <p className="mt-1 text-xs text-zinc-400">
                {[
                  formatFitnessDate(payload.date),
                  activities[payload.activity],
                  payload.duration_minutes && `${payload.duration_minutes} min`,
                  payload.distance_km && `${payload.distance_km} km`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={button} onClick={() => repeat(payload)}>
                <RotateCcw size={15} /> Repeat
              </button>
              <button className={button} onClick={() => edit(_id)}>
                Edit
              </button>
              <button className={button} onClick={() => remove(_id, "workout")}>
                Delete
              </button>
            </div>
          </div>
          {payload.exercises?.length ? (
            <dl className="mt-3 divide-y divide-zinc-800 border-t border-zinc-800">
              {payload.exercises.map((exercise, index) => (
                <div
                  key={index}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm"
                >
                  <dt className="text-zinc-200">{exercise.name}</dt>
                  <dd className="text-zinc-400">
                    {exercise.sets
                      .map(
                        ({ reps, weight_kg }) =>
                          `${reps} reps${weight_kg === undefined ? "" : ` × ${weight_kg} kg`}`,
                      )
                      .join(" · ")}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {payload.notes && (
            <p className="mt-3 whitespace-pre-wrap break-words text-sm text-zinc-300">
              {payload.notes}
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
