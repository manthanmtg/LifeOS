"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { Plus, RotateCw } from "lucide-react";
import Toast, { type ToastType } from "@/components/ui/Toast";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { SkeletonBlock } from "@/components/ui/Skeletons";
import { Garage, primary, subtle } from "./GarageView";
import VehicleDetails from "./VehicleDetails";
import VehicleEditor from "./VehicleEditor";
import { singular, type Editor, type Vehicle, type Payload } from "./garage";

async function write(vehicle?: Vehicle, payload?: Payload) {
  const path = vehicle ? "/api/content/" + vehicle._id : "/api/content";
  const body = vehicle
    ? { payload }
    : { module_type: "vehicle", is_public: false, payload };
  const res = await fetch(
    path,
    payload
      ? {
          method: vehicle ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { method: "DELETE" },
  );
  const result = await res.json();
  if (!res.ok || (vehicle ? !result.data?.success : !result.data?._id))
    throw new Error(
      result.error || "Could not save changes. Please try again.",
    );
  return result.data;
}

export default function VehicleAdminView() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyDue, setOnlyDue] = useState(false);
  const lastVehicle = useRef<string | null>(null);
  const [selectedId, select] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [deleting, setDeleting] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, notify] = useState<{ message: string; type: ToastType } | null>(
    null,
  );
  const today = new Date().toLocaleDateString("sv-SE");
  const selected = vehicles.find((v) => v._id === selectedId);

  useEffect(() => {
    if (selectedId) {
      lastVehicle.current = selectedId;
      const heading = document.getElementById("vehicle-title");
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: "start" });
    } else if (lastVehicle.current) {
      const card = document.getElementById("vehicle-" + lastVehicle.current);
      card?.focus({ preventScroll: true });
      card?.scrollIntoView?.({ block: "center" });
      lastVehicle.current = null;
    }
  }, [selectedId]);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const r = await fetch("/api/content?module_type=vehicle", { signal });
      const result = await r.json();
      if (!r.ok || !Array.isArray(result.data)) throw new Error();
      if (signal?.aborted) return;
      setVehicles(
        result.data.map((v: Vehicle) => ({
          ...v,
          payload: {
            ...v.payload,
            documents: v.payload.documents ?? [],
            service_records: v.payload.service_records ?? [],
            fuel_logs: v.payload.fuel_logs ?? [],
          },
        })),
      );
      setFailed(false);
    } catch {
      if (!signal?.aborted) setFailed(true);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function persist(change: Editor, payload?: Payload) {
    if (busy) return;
    const { vehicle, kind } = change;
    const removing = !payload;
    if (!payload && kind !== "vehicle") {
      const p = vehicle.payload;
      payload = {
        ...p,
        [kind]: p[kind].filter((item) => item.id !== change.record?.id),
      };
    }
    setBusy(true);
    setError("");
    try {
      const data = await write(vehicle, payload);
      if (!vehicle) {
        setVehicles((prev) => [data, ...prev]);
        setSearch("");
        setOnlyDue(false);
      } else if (!payload) {
        setVehicles((prev) => prev.filter((v) => v._id !== vehicle._id));
        select(null);
      } else {
        const updated = { ...vehicle, payload };
        setVehicles((prev) =>
          prev.map((v) => (v._id === vehicle._id ? updated : v)),
        );
      }
      setEditor(null);
      notify({
        message: singular[kind] + (removing ? " deleted" : " saved"),
        type: "success",
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not save changes. Please try again.";
      if (removing) notify({ message, type: "error" });
      else setError(message);
    } finally {
      setBusy(false);
    }
  }
  const actions = {
    edit: (next: Editor) => {
      if (!busy) {
        setError("");
        setEditor(next);
      }
    },
    remove: (next: Editor) => {
      if (!busy) setDeleting(next);
    },
  };
  if (loading)
    return (
      <div className="space-y-5">
        <SkeletonBlock className="h-11 w-44 rounded-xl" />
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonBlock className="h-56 rounded-2xl" />
          <SkeletonBlock className="h-56 rounded-2xl" />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <SkeletonBlock key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  if (failed)
    return (
      <div role="alert" className="space-y-3 text-center">
        <p>Couldn’t load your garage.</p>
        <button className={subtle} onClick={() => load()}>
          <RotateCw className="size-4" />
          Try again
        </button>
      </div>
    );

  return (
    <div className="@container space-y-5 text-zinc-50 sm:space-y-6">
      {selected ? (
        <VehicleDetails
          {...actions}
          vehicle={selected}
          today={today}
          back={() => select(null)}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Vehicles
            </h1>
            <button
              aria-label="Add Vehicle"
              aria-haspopup="dialog"
              className={primary}
              disabled={busy}
              onClick={() => actions.edit({ kind: "vehicle" })}
            >
              <Plus className="size-4" />
              Add vehicle
            </button>
          </div>
          <Garage
            search={search}
            setSearch={setSearch}
            onlyDue={onlyDue}
            setOnlyDue={setOnlyDue}
            {...actions}
            vehicles={vehicles}
            today={today}
            open={(v) => select(v._id)}
          />
        </>
      )}
      {editor && (
        <VehicleEditor
          editor={editor}
          saving={busy}
          error={error}
          today={today}
          close={() => setEditor(null)}
          save={(payload) => persist(editor, payload)}
        />
      )}
      {deleting &&
        createPortal(
          <ConfirmDialog
            isOpen
            title={"Delete " + singular[deleting.kind].toLowerCase() + "?"}
            description={
              deleting.kind === "vehicle"
                ? "This will permanently delete " +
                  deleting.vehicle?.payload.name +
                  " and all its service records, fuel logs and documents."
                : "This will permanently remove the " +
                  singular[deleting.kind].toLowerCase() +
                  " from " +
                  deleting.vehicle.payload.name +
                  "."
            }
            confirmLabel="Delete"
            onConfirm={() => persist(deleting)}
            onClose={() => setDeleting(null)}
          />,
          document.body,
        )}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          isVisible
          onClose={() => notify(null)}
        />
      )}
    </div>
  );
}
