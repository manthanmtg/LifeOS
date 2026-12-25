"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  Dumbbell,
  LayoutDashboard,
  HeartPulse,
  Plus,
  Scale,
  ScanLine,
  Activity,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import {
  FITNESS_BCA,
  FITNESS_WEIGH_IN,
  FITNESS_WORKOUT,
  type Bca,
  type BcaAttachment,
  type BcaSummary,
  type WeighIn,
  type Workout,
} from "./model";
import {
  formatFitnessDate,
  localFitnessDate,
  type WeightReading,
  type WeightHistory,
} from "./history";
import { newestFirst, type FitnessRecord } from "./records";
import styles from "./Fitness.module.css";
import { TrainingWeek } from "./TrainingWeek";
import { FitnessDashboard } from "./Dashboard";
import { HealthTracker } from "./Tracker";
import { Workouts } from "./Workouts";
import { WorkoutForm } from "./WorkoutForm";
import BcaForm from "./BcaForm";
import {
  button,
  primary,
  Field,
  FormActions,
  FormDialog,
  Notes,
  readNumber,
  readText,
} from "./ui";

const tabs = {
  dashboard: "Dashboard",
  workout: "Workout",
  health: "Health Tracker",
} as const;
const tabIcons = {
  dashboard: LayoutDashboard,
  workout: Dumbbell,
  health: HeartPulse,
};
type Tab = keyof typeof tabs;
const tabOrder: Tab[] = ["dashboard", "workout", "health"];

type Editor =
  | {
      type: typeof FITNESS_WORKOUT;
      initial?: Workout;
      date?: string;
      id?: string;
      version?: string;
    }
  | {
      type: typeof FITNESS_WEIGH_IN;
      initial?: WeighIn;
      id?: string;
      version?: string;
    }
  | { type: typeof FITNESS_BCA; initial?: Bca; id?: string; version?: string };

type FitnessData = {
  workouts: FitnessRecord<Workout>[];
  scans: FitnessRecord<BcaSummary>[];
  weights: WeightHistory;
};
const titles = {
  [FITNESS_WORKOUT]: { create: "Log workout", update: "Edit workout" },
  [FITNESS_WEIGH_IN]: { create: "Log weight", update: "Edit weigh-in" },
  [FITNESS_BCA]: {
    create: "Add BCA scan",
    update: "Edit BCA scan",
  },
};

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Try again.";
}

function firstIssue(value: unknown, path: string[] = []): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const fields = value as Record<string, unknown>;
  if (Array.isArray(fields._errors) && typeof fields._errors[0] === "string") {
    return [
      ...path.map((key) => key.replaceAll("_", " ")),
      fields._errors[0],
    ].join(" · ");
  }
  for (const [key, field] of Object.entries(fields)) {
    const issue = firstIssue(field, [...path, key]);
    if (issue) return issue;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success !== true) {
    throw new Error(
      firstIssue(body.details) ??
        body.error ??
        "Unable to complete the request.",
    );
  }
  return body.data as T;
}

async function loadFitness(signal?: AbortSignal): Promise<FitnessData> {
  const [workouts, scans, weights] = await Promise.all([
    request<FitnessRecord<Workout>[]>(
      `/api/content?module_type=${FITNESS_WORKOUT}`,
      { signal },
    ),
    request<FitnessRecord<BcaSummary>[]>(
      `/api/content?module_type=${FITNESS_BCA}`,
      {
        signal,
      },
    ),
    request<WeightHistory>("/api/fitness/weight-history", { signal }),
  ]);
  return {
    workouts: newestFirst(workouts),
    scans: newestFirst(scans),
    weights,
  };
}

function downloadAttachment(report: BcaAttachment) {
  const bytes = Uint8Array.from(atob(report.data), (character) =>
    character.charCodeAt(0),
  );
  const url = URL.createObjectURL(
    new Blob([bytes], { type: report.content_type }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = report.filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function FitnessAdminView() {
  const search = useSearchParams();
  const requestedTab = search.get("tab");
  const tab = tabOrder.find((value) => value === requestedTab) ?? "dashboard";
  const [data, setData] = useState<FitnessData>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor>();
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    label: string;
  }>();
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);

  const refresh = useCallback(async () => {
    setData(await loadFitness());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadFitness(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(errorMessage(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  function selectTab(next: Tab) {
    const url = new URL(window.location.href);
    if (next === "dashboard") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  function moveTab(event: KeyboardEvent<HTMLButtonElement>) {
    const index = tabOrder.indexOf(tab);
    const next = {
      ArrowRight: tabOrder[(index + 1) % tabOrder.length],
      ArrowLeft: tabOrder[(index + tabOrder.length - 1) % tabOrder.length],
      Home: tabOrder[0],
      End: tabOrder.at(-1),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    selectTab(next);
    document.getElementById(`fitness-tab-${next}`)?.focus();
  }

  function open(next: Editor) {
    setFormError(null);
    setEditor(next);
  }

  async function act(action: () => Promise<void>, onError = setError) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    onError(null);
    try {
      await action();
    } catch (failure) {
      onError(errorMessage(failure));
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  function edit(id: string, type: Editor["type"]) {
    void act(async () => {
      const record = await request<
        FitnessRecord<Workout | WeighIn | Bca> & { module_type: Editor["type"] }
      >(`/api/content/${id}`);
      if (record.module_type !== type || !record.version)
        throw new Error("Unable to open the Fitness record.");
      const common = { id, version: record.version };
      if (type === FITNESS_WORKOUT)
        open({ ...common, type, initial: record.payload as Workout });
      if (type === FITNESS_WEIGH_IN)
        open({ ...common, type, initial: record.payload as WeighIn });
      if (type === FITNESS_BCA)
        open({ ...common, type, initial: record.payload as Bca });
    });
  }

  function save(payload: Record<string, unknown>) {
    if (!editor) return;
    void act(async () => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (editor.version) headers["If-Match"] = editor.version;
      await request(editor.id ? `/api/content/${editor.id}` : "/api/content", {
        method: editor.id ? "PUT" : "POST",
        headers,
        body: JSON.stringify({ module_type: editor.type, payload }),
      });
      setEditor(undefined);
      try {
        await refresh();
      } catch (error) {
        setError(`Saved. ${errorMessage(error)}`);
      }
    }, setFormError);
  }

  function remove(id: string) {
    void act(async () => {
      const { version } = await request<FitnessRecord<unknown>>(
        `/api/content/${id}`,
      );
      if (!version) throw new Error("Unable to verify the Fitness record.");
      await request(`/api/content/${id}`, {
        method: "DELETE",
        headers: { "If-Match": version },
      });
      await refresh();
    });
  }

  function download(id: string) {
    void act(async () => {
      const { payload } = await request<FitnessRecord<Bca>>(
        `/api/content/${id}`,
      );
      if (!payload.attachment)
        throw new Error("That scan has no attached report.");
      downloadAttachment(payload.attachment);
    });
  }

  if (loading) return <AdminModuleSkeleton />;

  const addWorkout = () => open({ type: FITNESS_WORKOUT });
  const repeat = (workout: Workout) =>
    open({
      type: FITNESS_WORKOUT,
      initial: { ...workout, date: localFitnessDate() },
    });
  const addWeight = () => open({ type: FITNESS_WEIGH_IN });
  const addBca = () => open({ type: FITNESS_BCA });
  const confirmRemove = (id: string, label: string) =>
    setPendingDelete({ id, label });
  const close = () => setEditor(undefined);
  const formProps = { save, close, busy };

  return (
    <div className="@container mx-auto max-w-6xl space-y-5 pb-8 text-zinc-100 sm:px-4">
      <header className="flex flex-wrap items-center justify-between gap-y-4">
        <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight @[19rem]:text-2xl @md:text-3xl">
          <span
            className={cn(
              styles.brand,
              "hidden size-10 place-items-center rounded-[14px] @[20rem]:grid",
            )}
          >
            <Activity
              size={24}
              strokeWidth={2.5}
              className="text-(--ink-chart)"
            />
          </span>
          Fitness
        </h1>
        <div
          role="tablist"
          aria-label="Fitness"
          className="order-last flex w-full rounded-2xl bg-zinc-800/55 p-1 @[56rem]:order-none @[56rem]:w-auto"
        >
          {tabOrder.map((key) => {
            const Icon = tabIcons[key];
            return (
              <button
                key={key}
                id={`fitness-tab-${key}`}
                role="tab"
                aria-selected={tab === key}
                aria-controls={`fitness-panel-${key}`}
                tabIndex={tab === key ? 0 : -1}
                onKeyDown={moveTab}
                onClick={() => selectTab(key)}
                className={cn(
                  "flex min-h-11 grow items-center justify-center gap-2 rounded-xl px-1 text-xs font-semibold transition-colors @md:px-4 @md:text-sm @[56rem]:min-h-10",
                  tab === key
                    ? "bg-(--surface) text-zinc-100 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-100",
                )}
              >
                <Icon
                  size={16}
                  className={cn(
                    "hidden @md:block",
                    tab === key && "text-accent",
                  )}
                />
                {tabs[key]}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <button
            className={button}
            aria-label="Log weight"
            title="Log weight"
            onClick={addWeight}
          >
            <Scale size={17} />
            <span className="hidden @md:inline">Log weight</span>
          </button>
          {tab === "health" ? (
            <button className={primary} onClick={addBca}>
              <ScanLine size={17} />
              Add BCA
            </button>
          ) : (
            <button className={primary} onClick={addWorkout}>
              <Plus size={17} />
              Log workout
            </button>
          )}
        </div>
      </header>
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-xl bg-danger-muted p-3 text-sm text-danger"
        >
          <span>{error}</span>
          <button
            className={button}
            disabled={busy}
            onClick={() => void act(refresh)}
          >
            Reload data
          </button>
        </div>
      )}
      {busy && !editor && (
        <p role="status" className="text-sm text-zinc-400">
          Working…
        </p>
      )}
      {tabOrder
        .filter((key) => key !== tab)
        .map((key) => (
          <div
            key={key}
            role="tabpanel"
            id={`fitness-panel-${key}`}
            aria-labelledby={`fitness-tab-${key}`}
            hidden
          />
        ))}
      <div
        role="tabpanel"
        id={`fitness-panel-${tab}`}
        aria-labelledby={`fitness-tab-${tab}`}
        tabIndex={0}
        className="space-y-4"
        aria-busy={busy}
      >
        {data && tab !== "health" && (
          <TrainingWeek
            workouts={data.workouts}
            logDay={(date) => open({ type: FITNESS_WORKOUT, date })}
          />
        )}
        {data && tab === "dashboard" && (
          <FitnessDashboard
            workouts={data.workouts}
            scans={data.scans}
            readings={data.weights.readings}
            {...{ addWorkout, addWeight, addBca, repeat }}
            viewWorkouts={() => selectTab("workout")}
            viewHealth={() => selectTab("health")}
          />
        )}
        {data && tab === "workout" && (
          <Workouts
            records={data.workouts}
            add={(activity) =>
              open({
                type: FITNESS_WORKOUT,
                initial: { date: localFitnessDate(), title: "", activity },
              })
            }
            edit={(id) => edit(id, FITNESS_WORKOUT)}
            repeat={repeat}
            remove={confirmRemove}
          />
        )}
        {data && tab === "health" && (
          <HealthTracker
            scans={data.scans}
            readings={data.weights.readings}
            addWeight={addWeight}
            addBca={addBca}
            download={download}
            editWeight={(id) => edit(id, FITNESS_WEIGH_IN)}
            editBca={(id) => edit(id, FITNESS_BCA)}
            remove={confirmRemove}
          />
        )}
      </div>

      {editor && (
        <FormDialog
          icon={
            editor.type === FITNESS_WEIGH_IN
              ? Scale
              : editor.type === FITNESS_BCA
                ? ScanLine
                : Dumbbell
          }
          compact={editor.type === FITNESS_WEIGH_IN}
          title={titles[editor.type][editor.id ? "update" : "create"]}
          error={formError}
          {...{ busy, close }}
        >
          {editor.type === FITNESS_WORKOUT && (
            <WorkoutForm
              initial={editor.initial}
              date={editor.date}
              {...formProps}
            />
          )}
          {editor.type === FITNESS_BCA && (
            <BcaForm initial={editor.initial} {...formProps} />
          )}
          {editor.type === FITNESS_WEIGH_IN && (
            <WeighInForm
              latest={data?.weights.readings[0]}
              initial={editor.initial}
              {...formProps}
            />
          )}
        </FormDialog>
      )}
      {pendingDelete && (
        <ConfirmDialog
          isOpen
          title={`Delete ${pendingDelete.label}?`}
          description="This removes the reading or workout from your history."
          confirmLabel="Delete"
          onConfirm={() => remove(pendingDelete.id)}
          onClose={() => setPendingDelete(undefined)}
        />
      )}
    </div>
  );
}

function WeighInForm({
  initial,
  latest,
  save,
  close,
  busy,
}: {
  initial?: WeighIn;
  latest?: WeightReading;
  save: (payload: Record<string, unknown>) => void;
  close: () => void;
  busy: boolean;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save({
      date: readText(data, "date"),
      weight_kg: readNumber(data, "weight_kg"),
      notes: readText(data, "notes"),
    });
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <fieldset className="space-y-3" disabled={busy}>
        <div className="rounded-2xl border border-(--series-primary)/15 bg-(--series-primary)/5 p-4 text-center">
          <label className="flex flex-col items-center gap-2 text-sm font-medium text-zinc-300">
            Weight (kg)
            <span className="flex items-baseline justify-center gap-2">
              <input
                className="w-36 rounded-xl border-b-2 border-(--series-primary)/40 bg-transparent text-center text-4xl font-semibold tracking-tight text-zinc-100 tabular-nums focus:border-accent"
                name="weight_kg"
                type="number"
                inputMode="decimal"
                min="0.01"
                max="1000"
                step="any"
                required
                defaultValue={initial?.weight_kg}
                placeholder="0.0"
              />
              <span className="text-lg">kg</span>
            </span>
          </label>
          {!initial && latest && (
            <p className="mt-3 text-xs font-medium text-zinc-400">
              Last reading · {latest.weight_kg} kg on{" "}
              {formatFitnessDate(latest.date)}
            </p>
          )}
        </div>
        <Field
          label="Date"
          name="date"
          type="date"
          required
          defaultValue={initial?.date ?? localFitnessDate()}
        />
        <Notes value={initial?.notes} />
      </fieldset>
      <FormActions close={close} busy={busy} />
    </form>
  );
}
