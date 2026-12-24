"use client";

import { useState, type ReactNode } from "react";
import {
  Dumbbell,
  Pencil,
  RotateCcw,
  Search,
  Timer,
  Route,
  Trash2,
  History,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { activities, type Workout } from "./model";
import { formatFitnessDate } from "./history";
import { matchingWorkout, type FitnessRecord } from "./records";
import { activityIcons, deleteButton, button, input, panel } from "./ui";

const tones: Record<Workout["activity"], string> = {
  strength: "bg-(--series-primary)/10 text-(--series-primary)",
  run: "bg-(--series-third)/15 text-(--series-third)",
  cycle: "bg-(--series-secondary)/10 text-(--series-secondary)",
  walk: "bg-accent/10 text-accent",
  swim: "bg-accent/10 text-accent",
  mobility: "bg-(--series-fourth)/10 text-(--series-fourth)",
  sport: "bg-(--series-third)/15 text-(--series-third)",
  other: "bg-(--series-secondary)/10 text-(--series-secondary)",
};
function ActivityIcon({ activity }: { activity: Workout["activity"] }) {
  const Icon = activityIcons[activity];
  return (
    <span
      className={cn(
        "grid size-12 shrink-0 place-items-center rounded-2xl",
        tones[activity],
      )}
    >
      <Icon size={23} />
    </span>
  );
}

export function WorkoutSummary({
  workout,
  repeat,
  children,
}: {
  workout: Workout;
  repeat: (session: Workout) => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <ActivityIcon activity={workout.activity} />
        <div className="min-w-0">
          <h3 className="font-semibold wrap-anywhere text-zinc-100">
            {workout.title}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-zinc-400">
            <span className="rounded-lg bg-(--series-primary)/10 px-2 py-1 font-medium text-zinc-300">
              {activities[workout.activity]}
            </span>
            {formatFitnessDate(workout.date)}
            {workout.duration_minutes && (
              <span className="inline-flex items-center gap-1">
                <Timer size={14} className="text-(--series-third)" />
                {workout.duration_minutes} min
              </span>
            )}
            {workout.distance_km && (
              <span className="inline-flex items-center gap-1">
                <Route size={14} className="text-(--series-secondary)" />
                {workout.distance_km} km
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 [&>button]:px-2 @sm:[&>button]:px-3">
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
  add: (activity: Workout["activity"]) => void;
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
        <h2 className="mr-auto flex items-center gap-2 text-lg font-semibold tracking-tight">
          <History className="text-(--series-primary)" size={20} />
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
                className={cn(input, "pl-10")}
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
          {records.length === 0 ? (
            <>
              <p className="text-xl font-semibold tracking-tight">
                Log your first workout
              </p>
              <p className="text-sm text-zinc-400">
                Choose an activity to get started.
              </p>
              <div className="mt-2 grid w-full grid-cols-2 gap-2 @[23rem]:grid-cols-4 @4xl:grid-cols-8">
                {(Object.keys(activities) as Workout["activity"][]).map(
                  (key) => {
                    return (
                      <button
                        key={key}
                        onClick={() => add(key)}
                        className="flex flex-col items-center gap-3 rounded-2xl border border-(--hairline) bg-zinc-950/60 px-2 py-4 text-sm font-medium transition-colors hover:border-accent hover:bg-accent/10"
                      >
                        <ActivityIcon activity={key} />
                        {activities[key]}
                      </button>
                    );
                  },
                )}
              </div>
            </>
          ) : (
            <>
              <Dumbbell size={28} className="text-accent" />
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
              <Pencil size={15} />
              Edit
            </button>
            <button
              className={deleteButton}
              onClick={() => remove(_id, "workout")}
            >
              <Trash2 size={15} />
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
