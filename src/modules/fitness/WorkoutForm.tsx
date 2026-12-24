"use client";

import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { activities, type Workout } from "./model";
import { localFitnessDate } from "./history";
import {
  button,
  Field,
  FormActions,
  activityIcons,
  Notes,
  panel,
  readNumber,
  readText,
} from "./ui";

type ExerciseDraft = {
  key: number;
  name?: string;
  sets: { key: number; reps?: number; weight_kg?: number }[];
};

export function WorkoutForm({
  initial,
  date,
  save,
  close,
  busy,
}: {
  initial?: Workout;
  date?: string;
  save: (value: Record<string, unknown>) => void;
  close: () => void;
  busy: boolean;
}) {
  const [activity, setActivity] = useState(initial?.activity ?? "strength");
  const [exercises, setExercises] = useState<ExerciseDraft[]>(() =>
    (initial?.exercises ?? []).map((exercise, key) => ({
      key,
      name: exercise.name,
      sets: exercise.sets.map((set, index) => ({ ...set, key: index })),
    })),
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save({
      date: readText(data, "date"),
      title: readText(data, "title") ?? activities[activity],
      activity,
      duration_minutes: readNumber(data, "duration_minutes"),
      distance_km: readNumber(data, "distance_km"),
      notes: readText(data, "notes"),
      exercises: exercises.map(({ key, sets }) => ({
        name: readText(data, `exercise-${key}`),
        sets: sets.map((set) => ({
          reps: readNumber(data, `reps-${key}-${set.key}`),
          weight_kg: readNumber(data, `weight-${key}-${set.key}`),
        })),
      })),
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy} className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm text-zinc-300">Activity</legend>
          <div className="grid grid-cols-2 gap-1.5 min-[375px]:grid-cols-4 sm:grid-cols-8">
            {(Object.keys(activities) as Workout["activity"][]).map((key) => {
              const Icon = activityIcons[key];
              return (
                <label key={key} className="cursor-pointer">
                  <input
                    type="radio"
                    className="peer sr-only"
                    name="activity"
                    value={key}
                    checked={activity === key}
                    onChange={() => setActivity(key)}
                  />
                  <span className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-zinc-800 bg-(--surface) text-xs font-medium text-zinc-400 transition-colors peer-checked:border-accent peer-checked:bg-accent/10 peer-checked:text-zinc-100 peer-focus-visible:ring-2 peer-focus-visible:ring-accent hover:border-zinc-600">
                    <Icon size={20} />
                    {activities[key]}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 sm:col-span-1">
            <Field
              label="Date"
              name="date"
              type="date"
              required
              defaultValue={initial?.date ?? date ?? localFitnessDate()}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <Field
              label="Workout name (optional)"
              name="title"
              maxLength={160}
              placeholder={activities[activity]}
              defaultValue={initial?.title}
            />
          </div>
          <Field
            label="Duration (min)"
            name="duration_minutes"
            type="number"
            min="0.01"
            max="1440"
            step="any"
            defaultValue={initial?.duration_minutes}
          />
          <Field
            label="Distance (km)"
            name="distance_km"
            type="number"
            min="0.01"
            max="10000"
            step="any"
            defaultValue={initial?.distance_km}
          />
        </div>
        {(activity === "strength" || exercises.length > 0) && (
          <div className="space-y-3">
            {exercises.map(({ key, name, sets }, exerciseIndex) => (
              <div key={key} className={panel}>
                <div className="mb-3 flex items-end gap-2">
                  <div className="flex-1">
                    <Field
                      label={`Exercise ${exerciseIndex + 1}`}
                      name={`exercise-${key}`}
                      required
                      maxLength={160}
                      defaultValue={name}
                    />
                  </div>
                  <button
                    type="button"
                    className={button}
                    aria-label={`Remove exercise ${exerciseIndex + 1}`}
                    onClick={() =>
                      setExercises((values) =>
                        values.filter((exercise) => exercise.key !== key),
                      )
                    }
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="grid gap-2">
                  {sets.map((set, index) => (
                    <div
                      key={set.key}
                      className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2"
                    >
                      <Field
                        label={`Set ${index + 1} reps`}
                        name={`reps-${key}-${set.key}`}
                        type="number"
                        required
                        min="1"
                        max="999"
                        defaultValue={set.reps}
                      />
                      <Field
                        label="Weight (kg)"
                        name={`weight-${key}-${set.key}`}
                        type="number"
                        min="0"
                        max="1000"
                        step="any"
                        defaultValue={set.weight_kg}
                      />
                      <button
                        type="button"
                        className={button}
                        disabled={sets.length === 1}
                        aria-label={`Remove set ${index + 1}`}
                        onClick={() =>
                          setExercises((values) =>
                            values.map((exercise) =>
                              exercise.key === key
                                ? {
                                    ...exercise,
                                    sets: exercise.sets.filter(
                                      (entry) => entry.key !== set.key,
                                    ),
                                  }
                                : exercise,
                            ),
                          )
                        }
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className={`${button} mt-3`}
                  disabled={sets.length >= 50}
                  onClick={() =>
                    setExercises((values) =>
                      values.map((exercise) =>
                        exercise.key === key
                          ? {
                              ...exercise,
                              sets: [
                                ...exercise.sets,
                                { key: (exercise.sets.at(-1)?.key ?? -1) + 1 },
                              ],
                            }
                          : exercise,
                      ),
                    )
                  }
                >
                  <Plus size={16} /> Add set
                </button>
              </div>
            ))}
            <button
              type="button"
              className={button}
              disabled={exercises.length >= 50}
              onClick={() =>
                setExercises((values) => [
                  ...values,
                  { key: (values.at(-1)?.key ?? -1) + 1, sets: [{ key: 0 }] },
                ])
              }
            >
              <Plus size={16} /> Add exercise
            </button>
          </div>
        )}
        <Notes value={initial?.notes} />
      </fieldset>
      <FormActions close={close} busy={busy} />
    </form>
  );
}
