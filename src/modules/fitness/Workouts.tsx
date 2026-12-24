"use client";

import { useState, type ReactNode } from "react";
import { Dumbbell, Plus, RotateCcw, Search } from "lucide-react";
import { activities, type Workout } from "./model";
import { formatFitnessDate } from "./history";
import { matchingWorkout, type FitnessRecord } from "./records";
import {
  activityIcons,
  deleteButton,
  button,
  input,
  panel,
  primary,
} from "./ui";

export function WorkoutSummary({
  workout,
  repeat,
  children,
}: {
  workout: Workout;
  repeat: (session: Workout) => void;
  children?: ReactNode;
}) {
  const Icon = activityIcons[workout.activity];
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <Icon size={21} />
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold wrap-anywhere text-zinc-100">
            {workout.title}
          </h3>
          <p className="mt-1 text-xs text-zinc-400">
            {[
              formatFitnessDate(workout.date),
              activities[workout.activity],
              workout.duration_minutes && `${workout.duration_minutes} min`,
              workout.distance_km && `${workout.distance_km} km`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={button} onClick={() => repeat(workout)}>
          <RotateCcw size={15} />
          Repeat
        </button>
        {children}
      </div>
    </div>
  );
}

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
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-lg font-semibold tracking-tight">
          Workout history{" "}
          <span className="ml-1 text-sm text-zinc-400">{visible.length}</span>
        </h2>
        {records.length > 0 && (
          <>
            <label className="relative w-full @2xl:w-72">
              <Search
                className="absolute left-3 top-3.5 text-zinc-400"
                size={16}
              />
              <input
                aria-label="Search workouts or exercises"
                placeholder="Search workouts or exercises"
                className={input + " pl-10"}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                type="search"
              />
            </label>
            <label className="w-full @2xl:w-auto">
              <span className="sr-only">Filter by activity</span>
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
          </>
        )}
      </div>
      {visible.length === 0 && (
        <div
          className={
            panel + " flex flex-col items-center gap-3 py-8 text-center"
          }
        >
          <Dumbbell size={28} className="text-accent" />
          {records.length === 0 ? (
            <>
              <p className="font-semibold">Your first workout starts here</p>
              <p className="text-sm text-zinc-400">
                Track time, distance or strength sets. Repeat a session from
                your history anytime.
              </p>
              <button onClick={add} className={primary}>
                <Plus size={16} />
                Log workout
              </button>
            </>
          ) : (
            <>
              <p>No workouts match these filters.</p>
              <button
                className={button}
                onClick={() => {
                  setSearch("");
                  setActivity("");
                }}
              >
                Clear filters
              </button>
            </>
          )}
        </div>
      )}
      {visible.map(({ _id, payload }) => (
        <article className={panel + " wrap-anywhere"} key={_id}>
          <WorkoutSummary workout={payload} repeat={repeat}>
            <button className={button} onClick={() => edit(_id)}>
              Edit
            </button>
            <button
              className={deleteButton}
              onClick={() => remove(_id, "workout")}
            >
              Delete
            </button>
          </WorkoutSummary>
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
