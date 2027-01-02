"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Search, Users } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useModuleSettings } from "@/hooks/useModuleSettings";

import type {
  Person,
  PersonPayload,
  PersonDocument,
  Interaction,
  InteractionType,
} from "./types";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";

import PeopleHeader from "./components/PeopleHeader";
import Dialog from "@/components/ui/Dialog";
import Toast, { type ToastType } from "@/components/ui/Toast";
import { INTERACTION_TYPES, type Relationship } from "./types";
import { interactionIcons, interactionLabels } from "./components/interactions";
import PeopleFilters from "./components/PeopleFilters";

import PersonCard from "./components/PersonCard";
import PersonProfile from "./components/PersonProfile";
import PersonForm from "./components/PersonForm";
import PeopleNotificationSettingsDialog from "./components/PeopleNotificationSettingsDialog";
import { DEFAULT_PEOPLE_SETTINGS, type PeopleSettings } from "./config";
import {
  filterPeople,
  getPeopleCounts,
  localDateKey,
  toPersonDocument,
  type PeopleFilterType,
} from "./insights";

export default function PeopleAdminView() {
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"list" | "profile">("list");
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingPerson, setEditingPerson] = useState<Person | undefined>(
    undefined,
  );
  const [showNotificationSettings, setShowNotificationSettings] =
    useState(false);

  const {
    settings: peopleSettings,
    loaded: peopleSettingsLoaded,
    updateSettings: updatePeopleSettings,
  } = useModuleSettings<PeopleSettings>(
    "peopleSettings",
    DEFAULT_PEOPLE_SETTINGS,
  );

  // Filters
  const [activeBucket, setActiveBucket] = useState<PeopleFilterType>("all");
  const [relationshipFilter, setRelationshipFilter] = useState<
    Relationship | "all"
  >("all");
  const [compactCircle, setCompactCircle] = useState(true);
  const [circleIndex, setCircleIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");

  const [loadError, setLoadError] = useState(false);
  const [logError, setLogError] = useState(false);
  const [logPerson, setLogPerson] = useState<Person | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: ToastType;
  } | null>(null);

  const fetchPeople = async () => {
    setLoadError(false);
    setLoading(true);
    try {
      const res = await fetch("/api/content?module_type=person");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch contacts");
      setPeople((data.data || []).map(toPersonDocument));
    } catch (err) {
      setLoadError(true);
      console.error("fetchPeople failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const upsertPersonInState = useCallback((updatedPerson: Person) => {
    setPeople((current) => {
      const exists = current.some((person) => person._id === updatedPerson._id);
      const next = exists
        ? current.map((person) =>
            person._id === updatedPerson._id ? updatedPerson : person,
          )
        : [updatedPerson, ...current];
      return next;
    });
    setSelectedPerson((current) =>
      current?._id === updatedPerson._id ? updatedPerson : current,
    );
  }, []);

  const removePersonFromState = useCallback((id: string) => {
    setPeople((current) => current.filter((person) => person._id !== id));
    setSelectedPerson((current) => (current?._id === id ? null : current));
  }, []);

  useEffect(() => {
    fetchPeople();
  }, []);

  // CRUD Operations
  const handleSave = async (payload: PersonPayload) => {
    const isEditing = !!editingPerson;
    const url = isEditing
      ? `/api/content/${editingPerson?._id}`
      : "/api/content";
    const method = isEditing ? "PUT" : "POST";

    const body = isEditing
      ? { payload }
      : { module_type: "person", is_public: false, payload };

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || "Failed to save contact");
    }

    if (isEditing && editingPerson) {
      upsertPersonInState({
        ...editingPerson,
        updated_at: new Date().toISOString(),
        payload,
      });
    } else {
      const data = await res.json();
      upsertPersonInState(toPersonDocument(data.data));
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this connection?")) return;

    try {
      const res = await fetch(`/api/content/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");

      if (selectedPerson?._id === id) {
        setView("list");
      }
      removePersonFromState(id);
    } catch (err) {
      console.error(err);
      alert("Failed to delete contact");
    }
  };

  const handleToggleFavorite = useCallback(
    async (person: Person) => {
      try {
        const res = await fetch(`/api/content/${person._id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            payload: {
              ...person.payload,
              is_favorite: !person.payload.is_favorite,
            },
          }),
        });
        if (!res.ok) throw new Error("Toggle failed");
        upsertPersonInState({
          ...person,
          updated_at: new Date().toISOString(),
          payload: {
            ...person.payload,
            is_favorite: !person.payload.is_favorite,
          },
        });
      } catch (err) {
        setToast({ type: "error", message: "Could not update inner circle" });
        console.error(err);
      }
    },
    [upsertPersonInState],
  );

  const handleUpdateInteractions = useCallback(
    async (person: Person, interactions: Interaction[]) => {
      // Calculate last_contacted as the max date from all interactions
      const last_contacted =
        interactions.length > 0
          ? [...interactions].sort(
              (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
            )[0].date
          : undefined;

      const res = await fetch(`/api/content/${person._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload: {
            ...person.payload,
            interactions,
            last_contacted,
          },
        }),
      });

      if (!res.ok) throw new Error("Failed to update interactions");
      upsertPersonInState({
        ...person,
        updated_at: new Date().toISOString(),
        payload: {
          ...person.payload,
          interactions,
          last_contacted,
        },
      });
    },
    [upsertPersonInState],
  );

  const handleLogInteraction = useCallback(
    async (
      person: Person,
      type: InteractionType,
      date: string,
      note?: string,
    ) => {
      const newInteraction = { date, type, note };
      const updatedInteractions = [
        ...(person.payload.interactions || []),
        newInteraction,
      ];

      await handleUpdateInteractions(person, updatedInteractions);
    },
    [handleUpdateInteractions],
  );

  const handleQuickLog = async (type: InteractionType) => {
    if (!logPerson || saving) return;
    setSaving(true);
    try {
      await handleLogInteraction(logPerson, type, localDateKey());
      setToast({
        type: "success",
        message:
          interactionLabels[type] + " logged for " + logPerson.payload.name,
      });
      setLogPerson(null);
    } catch {
      setLogError(true);
    } finally {
      setSaving(false);
    }
  };

  const handleView = useCallback((p: Person) => {
    setSelectedPerson(p);
    setCircleIndex(0);
    setView("profile");
  }, []);

  const handleUpdateDocuments = async (
    person: Person,
    docs: PersonDocument[],
  ) => {
    try {
      const res = await fetch(`/api/content/${person._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload: { ...person.payload, documents: docs },
        }),
      });
      if (!res.ok) throw new Error("Failed to update documents");
      upsertPersonInState({
        ...person,
        updated_at: new Date().toISOString(),
        payload: { ...person.payload, documents: docs },
      });
    } catch (err) {
      console.error(err);
    }
  };

  // Processing Functions
  const filteredPeople = useMemo(() => {
    return filterPeople(people, {
      searchQuery,
      activeBucket,
      relationshipFilter,
    });
  }, [people, searchQuery, activeBucket, relationshipFilter]);

  const counts = useMemo<Record<PeopleFilterType, number>>(
    () => getPeopleCounts(people),
    [people],
  );
  const showFavorites = activeBucket === "all" || activeBucket === "favorites";
  const favorites = showFavorites
    ? filteredPeople.filter((p) => p.payload.is_favorite)
    : [];
  const directory = showFavorites
    ? filteredPeople.filter((p) => !p.payload.is_favorite)
    : filteredPeople;
  const handleOpenQuickLog = useCallback((person: Person) => {
    setLogError(false);
    setLogPerson(person);
  }, []);

  const cardActions = {
    onView: handleView,
    onToggleFavorite: handleToggleFavorite,
    onQuickLog: handleOpenQuickLog,
  };
  const filtered = !!searchQuery.trim() || relationshipFilter !== "all";
  const addPerson = () => {
    setEditingPerson(undefined);
    setShowForm(true);
  };

  const handleSavePeopleNotificationSettings = async (next: PeopleSettings) => {
    return updatePeopleSettings({
      birthdayNotifications: next.birthdayNotifications,
      contactNotifications: next.contactNotifications,
    });
  };

  if (loading) return <AdminModuleSkeleton />;

  if (loadError)
    return (
      <div className="py-16 text-center" role="alert">
        Couldn’t load people.{" "}
        <button className="underline" onClick={fetchPeople}>
          Try again
        </button>
      </div>
    );
  return (
    <div className="pb-24">
      {view === "list" && (
        <PeopleHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenNotificationSettings={() => setShowNotificationSettings(true)}
          peopleSettingsLoading={!peopleSettingsLoaded}
          onAddPerson={addPerson}
        />
      )}
      {view === "list" ? (
        <>
          {people.length > 0 && (
            <PeopleFilters
              activeFilter={activeBucket}
              onFilterChange={(bucket) => {
                setCircleIndex(0);
                setActiveBucket(bucket);
              }}
              relationshipFilter={relationshipFilter}
              onRelationshipChange={setRelationshipFilter}
              counts={counts}
            />
          )}
          {favorites.length > 0 && (
            <section className="mt-2 sm:mt-6">
              <div className="mb-2 flex items-center gap-3 sm:mb-4">
                <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                  Inner circle
                </h2>
                {activeBucket === "all" && favorites.length > 1 && (
                  <span className="text-sm tabular-nums text-zinc-400 sm:hidden">
                    {Math.max(1, Math.min(circleIndex + 1, favorites.length))}{" "}
                    of {favorites.length}
                  </span>
                )}
                <button
                  type="button"
                  aria-label="Compact inner circle cards"
                  aria-pressed={compactCircle}
                  onClick={() => setCompactCircle(!compactCircle)}
                  className="ml-auto min-h-11 rounded-xl px-2 text-sm text-zinc-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:bg-accent/10 aria-pressed:text-accent sm:hidden"
                >
                  Compact
                </button>
              </div>
              <div
                onScroll={({ currentTarget }) => {
                  const first = currentTarget.children[0] as HTMLElement;
                  const second = currentTarget.children[1] as
                    | HTMLElement
                    | undefined;
                  if (second && second.offsetLeft > first.offsetLeft) {
                    setCircleIndex(
                      Math.round(
                        currentTarget.scrollLeft /
                          (second.offsetLeft - first.offsetLeft),
                      ),
                    );
                  }
                }}
                className={cn(
                  "relative grid gap-4 sm:grid-cols-2 lg:grid-cols-3",
                  favorites.length > 1 &&
                    activeBucket === "all" &&
                    "max-sm:snap-x max-sm:snap-mandatory max-sm:auto-cols-[85%] max-sm:grid-flow-col max-sm:overflow-x-auto max-sm:pb-2",
                )}
              >
                {favorites.map((person) => (
                  <PersonCard
                    key={person._id}
                    person={person}
                    featured
                    compact={compactCircle}
                    {...cardActions}
                  />
                ))}
              </div>
            </section>
          )}
          {directory.length > 0 && (
            <section className="mt-3 sm:mt-8">
              <h2 className="mb-4 text-lg font-semibold tracking-tight text-zinc-100">
                {activeBucket === "upcoming"
                  ? "Birthdays in the next 30 days"
                  : activeBucket === "stale"
                    ? "Last contact over 90 days ago"
                    : favorites.length
                      ? "Other contacts"
                      : "Contacts"}
              </h2>
              <div className="divide-y divide-zinc-800 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
                {directory.map((person) => (
                  <PersonCard
                    key={person._id}
                    person={person}
                    featured={false}
                    showBirthday={activeBucket !== "stale"}
                    {...cardActions}
                  />
                ))}
              </div>
            </section>
          )}
          {!filteredPeople.length && (
            <div className="py-20 text-center text-zinc-300">
              {filtered ? (
                <Search className="mx-auto mb-4" />
              ) : (
                <Users className="mx-auto mb-4" />
              )}
              <h2 className="font-semibold">
                {!people.length
                  ? "Add your first contact"
                  : filtered
                    ? "No matching contacts"
                    : activeBucket === "favorites"
                      ? "Tap a heart to add someone to your inner circle"
                      : activeBucket === "upcoming"
                        ? "No birthdays in the next 30 days"
                        : "No logged contacts older than 90 days"}
              </h2>
              <button
                className="mt-3 text-sm underline"
                onClick={
                  !people.length
                    ? addPerson
                    : () => {
                        setActiveBucket("all");
                        setRelationshipFilter("all");
                        setSearchQuery("");
                      }
                }
              >
                {!people.length ? "Add person" : "Show everyone"}
              </button>
            </div>
          )}
        </>
      ) : (
        <motion.div
          key="profile-view"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
        >
          {selectedPerson && (
            <PersonProfile
              person={selectedPerson}
              onBack={() => setView("list")}
              onEdit={(p) => {
                setEditingPerson(p);
                setShowForm(true);
              }}
              onDelete={handleDelete}
              onToggleFavorite={handleToggleFavorite}
              onLogInteraction={(_, type, date, note) =>
                handleLogInteraction(selectedPerson, type, date, note)
              }
              onUpdateInteractions={(interactions) =>
                handleUpdateInteractions(selectedPerson, interactions)
              }
              onUpdateDocuments={handleUpdateDocuments}
            />
          )}
        </motion.div>
      )}
      <Dialog
        isOpen={!!logPerson}
        onClose={() => {
          if (!saving) setLogPerson(null);
        }}
        aria-label="Log interaction"
        className="max-w-sm p-5"
      >
        <h2 className="text-xl font-semibold break-words text-zinc-50">
          {logPerson?.payload.name}
        </h2>
        <p className="mt-1 mb-4 text-sm text-zinc-400">
          Choose an interaction to log for today.
        </p>
        {logError && (
          <p role="alert" className="mb-3 text-sm text-danger">
            Couldn’t save the interaction. Try again.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          {INTERACTION_TYPES.map((type) => {
            const Icon = interactionIcons[type];
            return (
              <button
                key={type}
                type="button"
                disabled={saving}
                className="flex min-h-11 items-center gap-2 rounded-xl bg-zinc-800 px-3 text-sm text-zinc-100 transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                onClick={() => handleQuickLog(type)}
              >
                <Icon className="size-4" />
                {interactionLabels[type]}
              </button>
            );
          })}
          <button
            type="button"
            disabled={saving}
            className="min-h-11 rounded-xl border border-zinc-700/60 px-3 text-sm font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
            onClick={() => setLogPerson(null)}
          >
            Cancel
          </button>
        </div>
      </Dialog>
      {toast && (
        <Toast
          isVisible
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
      <AnimatePresence>
        {showForm && (
          <PersonForm
            person={editingPerson}
            peopleSettings={peopleSettings}
            onClose={() => setShowForm(false)}
            onSave={handleSave}
          />
        )}

        {showNotificationSettings && (
          <PeopleNotificationSettingsDialog
            settings={peopleSettings}
            onSave={handleSavePeopleNotificationSettings}
            onClose={() => setShowNotificationSettings(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
