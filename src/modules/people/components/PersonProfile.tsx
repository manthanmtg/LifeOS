"use client";
import { interactionIcons, interactionLabels } from "./interactions";

import Image from "next/image";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Heart,
  Edit3,
  Trash2,
  Phone,
  Mail,
  Cake,
  Clock,
  Building2,
  Plus,
  Tag as TagIcon,
  AlignLeft,
  Zap,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  INTERACTION_TYPES,
  type Person,
  type PersonDocument,
  type Interaction,
  type InteractionType,
} from "../types";
import PersonDocuments from "./PersonDocuments";
import PersonLoans from "@/modules/lending/PersonLoans";
import {
  localDateKey,
  getBirthdayDisplay,
  getBirthdayDetails,
  getDaysSinceDate,
  getDerivedLastContacted,
} from "../insights";

interface PersonProfileProps {
  person: Person;
  onBack: () => void;
  onEdit: (person: Person) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (person: Person) => void;
  onLogInteraction: (
    id: string,
    type: InteractionType,
    date: string,
    note?: string,
  ) => Promise<void>;
  onUpdateInteractions: (interactions: Interaction[]) => Promise<void>;
  onUpdateDocuments: (person: Person, docs: PersonDocument[]) => Promise<void>;
}

const inputCls =
  "w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-zinc-200 outline-none focus:border-accent/40 transition-colors";

export default function PersonProfile({
  person,
  onBack,
  onEdit,
  onDelete,
  onToggleFavorite,
  onLogInteraction,
  onUpdateInteractions,
  onUpdateDocuments,
}: PersonProfileProps) {
  const [showLogForm, setShowLogForm] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [logType, setLogType] = useState<InteractionType>("message");
  const [logNote, setLogNote] = useState("");
  const [today] = useState(() => new Date());
  const [logDate, setLogDate] = useState(() => localDateKey());
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    name,
    notes,
    interests,
    tags,
    relationship,
    phone,
    email,
    birthday,
    company,
    role,
    interactions,
    is_favorite,
    avatar_url,
  } = person.payload;

  const safeInteractions = useMemo(() => interactions ?? [], [interactions]);
  const sortedInteractions = useMemo(
    () =>
      safeInteractions
        .map((it, originalIndex) => ({ ...it, originalIndex }))
        .sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
        ),
    [safeInteractions],
  );
  const lastContacted = getDerivedLastContacted(person);
  const daysSinceContact = useMemo(
    () => getDaysSinceDate(lastContacted, today.getTime()),
    [lastContacted, today],
  );
  const birthdayDetails = useMemo(
    () => getBirthdayDetails(birthday, today),
    [birthday, today],
  );
  const birthdayDisplay = useMemo(
    () => (birthday ? getBirthdayDisplay(birthday, today) : null),
    [birthday, today],
  );
  const interactionRows = useMemo(
    () =>
      sortedInteractions.map((it) => ({
        ...it,
        formattedDate: new Date(it.date).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
      })),
    [sortedInteractions],
  );

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (editingIndex !== null) {
        const updated = [...(interactions || [])];
        updated[editingIndex] = {
          date: logDate,
          type: logType,
          note: logNote.trim() || undefined,
        };
        await onUpdateInteractions(updated);
        setEditingIndex(null);
      } else {
        await onLogInteraction(person._id, logType, logDate, logNote);
      }
      setLogNote("");
      setShowLogForm(false);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteInteraction = async (index: number) => {
    if (!confirm("Are you sure you want to delete this moment?")) return;
    try {
      const updated = [...(interactions || [])];
      updated.splice(index, 1);
      await onUpdateInteractions(updated);
    } catch (err) {
      console.error(err);
    }
  };

  const startEditing = (index: number) => {
    const it = safeInteractions[index];
    if (!it) return;
    setLogType(it.type);
    setLogDate(it.date);
    setLogNote(it.note || "");
    setEditingIndex(index);
    setShowLogForm(true);
  };

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-200 px-4 py-2 rounded-lg bg-zinc-900 border border-zinc-800 transition-all"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back
      </button>

      {/* Profile Header */}
      <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
        <div className="flex flex-col md:flex-row gap-5 items-center md:items-start text-center md:text-left">
          {/* Avatar */}
          <div className="shrink-0 relative">
            {person.payload.profile_pic ? (
              <div className="relative h-20 w-20 overflow-hidden rounded-2xl border border-zinc-700">
                <Image
                  src={`data:${person.payload.profile_pic.content_type};base64,${person.payload.profile_pic.data}`}
                  alt={name}
                  fill
                  className="object-cover"
                />
              </div>
            ) : avatar_url ? (
              <div className="relative h-20 w-20 overflow-hidden rounded-2xl border border-zinc-700">
                <Image
                  src={avatar_url}
                  alt={name}
                  fill
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center">
                <span className="text-2xl font-bold text-zinc-600">
                  {name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
              </div>
            )}
            {is_favorite && (
              <div className="absolute -top-1.5 -right-1.5 w-7 h-7 bg-accent text-zinc-950 rounded-lg flex items-center justify-center border-2 border-zinc-900">
                <Heart className="w-3.5 h-3.5 fill-current" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-zinc-50 tracking-tight mb-1.5">
                  {name}
                </h1>
                <div className="flex flex-wrap justify-center md:justify-start items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-zinc-950/40 text-zinc-400 border border-zinc-800/50">
                    {relationship}
                  </span>
                  {company && (
                    <span className="text-xs font-medium text-zinc-500 flex items-center gap-1 bg-zinc-950/40 px-2.5 py-1 rounded-lg border border-zinc-800/40">
                      <Building2 className="w-3 h-3" />
                      {role ? `${role} @ ` : ""}
                      {company}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={
                    is_favorite
                      ? `Remove ${name} from inner circle`
                      : `Add ${name} to inner circle`
                  }
                  aria-pressed={!!is_favorite}
                  title={
                    is_favorite
                      ? "Remove from inner circle"
                      : "Add to inner circle"
                  }
                  onClick={() => onToggleFavorite(person)}
                  className={cn(
                    "p-2.5 rounded-xl transition-all border",
                    is_favorite
                      ? "bg-accent/15 border-accent/30 text-accent"
                      : "bg-zinc-800/50 border-zinc-700/50 text-zinc-500 hover:text-zinc-200",
                  )}
                >
                  <Heart
                    className={cn("w-4 h-4", is_favorite && "fill-current")}
                  />
                </button>
                <button
                  type="button"
                  aria-label={`Edit ${name}`}
                  title="Edit contact"
                  onClick={() => onEdit(person)}
                  className="p-2.5 rounded-xl bg-zinc-800/50 border border-zinc-700/50 text-zinc-500 hover:text-accent hover:bg-accent/10 transition-all"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${name}`}
                  title="Delete contact"
                  onClick={() => onDelete(person._id)}
                  className="p-2.5 rounded-xl bg-zinc-800/50 border border-zinc-700/50 text-zinc-500 hover:text-danger hover:bg-danger/10 transition-all"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick info row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
              <div className="p-3 bg-zinc-950/20 rounded-xl border border-zinc-800/30">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Last Seen
                </span>
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      "w-2 h-2 rounded-full",
                      daysSinceContact !== null && daysSinceContact < 30
                        ? "bg-success"
                        : "bg-warning",
                    )}
                  />
                  <span className="text-xs font-semibold text-zinc-300">
                    {daysSinceContact === null
                      ? "Not yet"
                      : daysSinceContact === 0
                        ? "Today"
                        : `${daysSinceContact} days ago`}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-zinc-950/20 rounded-xl border border-zinc-800/30">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Contact
                </span>
                <div className="flex items-center gap-2">
                  {phone && <Phone className="w-3 h-3 text-zinc-500" />}
                  {email && <Mail className="w-3 h-3 text-zinc-500" />}
                  <span className="text-xs font-medium text-zinc-400 truncate">
                    {email || phone || "No info yet"}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-zinc-950/20 rounded-xl border border-zinc-800/30">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Birthday
                </span>
                <div className="flex items-center gap-2">
                  <Cake className="w-3 h-3 text-zinc-500" />
                  {birthdayDisplay ? (
                    <span className="text-xs font-semibold text-zinc-300">
                      {birthdayDisplay.formatted}
                      {birthdayDetails?.ageTurning !== null &&
                        birthdayDetails?.ageTurning !== undefined && (
                          <span className="ml-1.5 rounded-md border border-zinc-700/50 bg-zinc-800 px-1.5 py-0.5 text-xs font-bold text-zinc-400">
                            turns {birthdayDetails.ageTurning}
                          </span>
                        )}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-zinc-300">
                      Not set
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pb-10">
        {/* About */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-zinc-900/40 border border-zinc-800/40 rounded-2xl p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-600 mb-4 flex items-center gap-2">
              <AlignLeft className="w-3.5 h-3.5" /> About
            </h3>

            <div className="space-y-5">
              {notes && (
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 mb-2 block">
                    Notes
                  </span>
                  <p className="text-xs text-zinc-300 leading-relaxed bg-zinc-950/30 p-3 rounded-xl border border-zinc-800/40">
                    {notes}
                  </p>
                </div>
              )}

              {(interests || []).length > 0 && (
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 mb-2 block flex items-center gap-1.5">
                    <Zap className="w-3 h-3" /> Interests
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {interests?.map((i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-400"
                      >
                        {i}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(tags || []).length > 0 && (
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 mb-2 block flex items-center gap-1.5">
                    <TagIcon className="w-3 h-3" /> Tags
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {tags?.map((t) => (
                      <span
                        key={t}
                        className="px-2.5 py-1 rounded-lg bg-accent/5 border border-accent/20 text-xs font-medium text-accent"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {!notes && !(interests || []).length && !(tags || []).length && (
                <p className="text-xs text-zinc-600 py-6 text-center">
                  No details added yet
                </p>
              )}
            </div>
          </div>

          {/* Documents */}
          <PersonDocuments person={person} onUpdate={onUpdateDocuments} />
        </div>

        {/* Moments */}
        <div className="lg:col-span-2 space-y-4">
          <PersonLoans key={person._id} personId={person._id} />
          <div className="bg-zinc-900/40 border border-zinc-800/40 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                  Moments Together
                </h3>
                <span className="text-xs font-medium text-zinc-700">
                  {sortedInteractions.length} logged
                </span>
              </div>
              {!showLogForm && (
                <button
                  onClick={() => setShowLogForm(true)}
                  className="flex items-center gap-1.5 px-3 py-2 bg-accent text-zinc-950 text-xs font-semibold rounded-xl hover:bg-accent-hover transition-all active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Moment
                </button>
              )}
            </div>

            <AnimatePresence>
              {showLogForm && (
                <motion.form
                  initial={{ opacity: 0, y: -12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  onSubmit={handleLog}
                  className="bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-4 mb-5 space-y-3"
                >
                  <div className="flex items-center justify-between mb-3 px-1">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-accent flex items-center gap-2">
                      {editingIndex !== null ? (
                        <>
                          <Edit3 className="w-3 h-3" /> Edit Moment
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" /> Log Moment
                        </>
                      )}
                    </h4>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                        Type
                      </label>
                      <select
                        value={logType}
                        onChange={(e) =>
                          setLogType(e.target.value as InteractionType)
                        }
                        className={inputCls}
                      >
                        {INTERACTION_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {interactionLabels[t]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                        Date
                      </label>
                      <input
                        type="date"
                        value={logDate}
                        onChange={(e) => setLogDate(e.target.value)}
                        className={cn(inputCls, "[color-scheme:dark]")}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                      Note
                    </label>
                    <textarea
                      value={logNote}
                      onChange={(e) => setLogNote(e.target.value)}
                      placeholder="What happened? How did it go?"
                      rows={2}
                      className={cn(inputCls, "resize-none leading-relaxed")}
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="flex-[2] bg-accent text-zinc-950 py-2.5 rounded-xl text-xs font-semibold disabled:opacity-50 transition-all hover:bg-accent-hover"
                    >
                      {isSubmitting ? "Saving..." : "Save Changes"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowLogForm(false);
                        setEditingIndex(null);
                        setLogNote("");
                        setLogDate(localDateKey());
                        setLogType("message");
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-zinc-900 text-zinc-500 text-xs font-medium border border-zinc-800 hover:text-zinc-200 transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            <div className="space-y-2.5">
              {sortedInteractions.length > 0 ? (
                interactionRows.map((it) => {
                  const Icon = interactionIcons[it.type] || Clock;

                  return (
                    <div
                      key={`${it.date}-${it.type}-${it.originalIndex}`}
                      className="group flex items-start gap-3 p-3 bg-zinc-950/20 border border-zinc-900/40 rounded-xl transition-all hover:bg-zinc-900/40 hover:border-accent/10"
                    >
                      <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 group-hover:border-accent/40 transition-all">
                        <Icon className="w-3.5 h-3.5 text-zinc-500 group-hover:text-accent transition-colors" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-zinc-200 group-hover:text-accent transition-colors">
                              {interactionLabels[it.type]}
                            </span>
                            <div className="flex items-center gap-1 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                              <button
                                type="button"
                                aria-label="Edit moment"
                                onClick={() => startEditing(it.originalIndex)}
                                className="p-1 text-zinc-500 hover:text-accent transition-colors"
                                title="Edit moment"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete moment"
                                onClick={() =>
                                  handleDeleteInteraction(it.originalIndex)
                                }
                                className="p-1 text-zinc-500 hover:text-danger transition-colors"
                                title="Delete moment"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <span className="text-xs font-medium text-zinc-600">
                            {it.formattedDate}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 leading-relaxed group-hover:text-zinc-400 transition-colors">
                          {it.note || "No notes added"}
                        </p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-12 flex flex-col items-center text-center">
                  <Clock className="w-10 h-10 text-zinc-700 mb-3" />
                  <span className="text-sm text-zinc-600 font-medium">
                    No moments yet
                  </span>
                  <span className="text-xs text-zinc-700 mt-1">
                    Log a call, message, or meeting to get started
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
