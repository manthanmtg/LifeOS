"use client";

import { useState, useCallback, useMemo } from "react";
import { Lightbulb } from "lucide-react";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import {
  DndContext,
  DragOverlay,
  defaultDropAnimationSideEffects,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Toast, { type ToastType } from "@/components/ui/Toast";
import { AdminModuleSkeleton, SkeletonBlock } from "@/components/ui/Skeletons";
import IdeaDetailsModal from "./IdeaDetailsModal";
import {
  IDEA_STATUS_LABELS,
  type IdeaRecord,
  type IdeaBoardStatus,
  type IdeaPriority,
} from "./shared";
import {
  DeleteZone,
  DragPreviewCard,
  DroppableColumn,
  SortableIdeaCard,
} from "./components/IdeaKanban";
import IdeaFormPanel from "./components/IdeaFormPanel";
import IdeaFilters from "./components/IdeaFilters";
import IdeaDashboardHeader from "./components/IdeaDashboardHeader";
import IdeaReviewQueue from "./components/IdeaReviewQueue";
import IdeaSettingsPanel from "./components/IdeaSettingsPanel";
import {
  filterIdeas,
  getIdeaCategoryOptions,
  getIdeaMetrics,
  getIdeaReviewQueue,
  getIdeaSpotlight,
  normalizeIdeaCategories,
  sortIdeasForReview,
} from "./insights";
import { IDEA_BOARD_STATUSES } from "./dnd";
import { useIdeaBoard } from "./hooks/useIdeaBoard";
import { useIdeaForm } from "./hooks/useIdeaForm";
import { useIdeaDragAndDrop } from "./hooks/useIdeaDragAndDrop";

const STATUSES = IDEA_BOARD_STATUSES;

const IDEAS_DEFAULTS = {
  defaultStatus: "raw",
  defaultPriority: "medium",
  categories: ["Product", "Personal", "Research", "Business", "Creative"],
};

function KanbanSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 animate-pulse md:grid-cols-2 xl:grid-cols-3">
      {[3, 2, 1].map((cardCount, col) => (
        <div
          key={col}
          className="min-h-[300px] rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4"
        >
          <div className="mb-4 flex items-center justify-between px-1">
            <SkeletonBlock className="h-2.5 w-20" />
            <SkeletonBlock className="h-5 w-5 rounded-full" />
          </div>
          <div className="space-y-2.5">
            {Array.from({ length: cardCount }).map((_, index) => (
              <div
                key={index}
                className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-3"
              >
                <SkeletonBlock className="h-3 w-full" />
                <SkeletonBlock className="h-3 w-2/3" />
                <SkeletonBlock className="h-3 w-12 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function IdeasAdminView() {
  const {
    settings,
    updateSettings,
    saving: settingsSaving,
    loaded: settingsLoaded,
  } = useModuleSettings("ideasSettings", IDEAS_DEFAULTS);

  const [showSettings, setShowSettings] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedIdea, setSelectedIdea] = useState<IdeaRecord | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: ToastType;
    isVisible: boolean;
    action?: { label: string; onClick: () => void };
  }>({ message: "", type: "success", isVisible: false });

  const showToast = useCallback(
    (
      message: string,
      type: ToastType = "success",
      action?: { label: string; onClick: () => void },
    ) => {
      setToast({ message, type, isVisible: true, action });
    },
    [],
  );

  const {
    ideas,
    setIdeas,
    loading,
    isPromotingId,
    confirmDeleteId,
    setConfirmDeleteId,
    fetchIdeas,
    handleReorder,
    handleDelete,
    handlePromote,
  } = useIdeaBoard({ showToast });

  const {
    showForm,
    setShowForm,
    editingId,
    title,
    setTitle,
    description,
    setDescription,
    notes,
    setNotes,
    category,
    setCategory,
    status,
    setStatus,
    priority,
    setPriority,
    tagsInput,
    setTagsInput,
    formError,
    isSubmitting,
    resetForm,
    handleEdit,
    handleSubmit,
  } = useIdeaForm({
    ideas,
    defaultStatus: settings.defaultStatus as IdeaBoardStatus,
    defaultPriority: settings.defaultPriority as IdeaPriority,
    fetchIdeas,
    showToast,
  });

  const clearFilters = useCallback(() => {
    setSearchQuery("");
    setStatusFilter("all");
    setPriorityFilter("all");
    setCategoryFilter("all");
  }, []);

  const filtered = useMemo(
    () =>
      filterIdeas(ideas, {
        searchQuery,
        statusFilter,
        priorityFilter,
        categoryFilter,
      }),
    [categoryFilter, ideas, priorityFilter, searchQuery, statusFilter],
  );

  const grouped = useMemo(() => {
    const result = STATUSES.reduce<Record<string, IdeaRecord[]>>(
      (acc, statusKey) => {
        acc[statusKey] = filtered.filter(
          (idea) => idea.payload.status === statusKey,
        );
        return acc;
      },
      {},
    );

    Object.keys(result).forEach((key) => {
      result[key] = [...result[key]].sort(
        (a, b) => (a.payload.order || 0) - (b.payload.order || 0),
      );
    });

    return result;
  }, [filtered]);

  const {
    activeId,
    activeIdea,
    sensors,
    collisionDetectionStrategy,
    handleDragStart,
    handleDragOver,
    handleDragCancel,
    handleDragEnd,
  } = useIdeaDragAndDrop({
    ideas,
    setIdeas,
    grouped,
    statusFilter,
    handleReorder,
    setConfirmDeleteId,
  });

  const stats = useMemo(() => getIdeaMetrics(ideas), [ideas]);
  const spotlight = useMemo(() => getIdeaSpotlight(ideas), [ideas]);
  const reviewQueue = useMemo(() => getIdeaReviewQueue(ideas), [ideas]);
  const categoryOptions = useMemo(
    () => getIdeaCategoryOptions(ideas, settings.categories),
    [ideas, settings.categories],
  );
  const sortedFiltered = useMemo(
    () => sortIdeasForReview(filtered),
    [filtered],
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "all" ||
    priorityFilter !== "all" ||
    categoryFilter !== "all";

  if (!settingsLoaded) {
    return <AdminModuleSkeleton />;
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetectionStrategy}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragCancel={handleDragCancel}
      onDragEnd={handleDragEnd}
    >
      <div className="relative space-y-6">
        <IdeaDashboardHeader
          showSettings={showSettings}
          stats={stats}
          spotlight={spotlight}
          onToggleSettings={() => setShowSettings((prev) => !prev)}
          onCreateIdea={() => {
            resetForm();
            setShowForm(true);
          }}
        />

        {showSettings ? (
          <IdeaSettingsPanel
            categories={settings.categories}
            defaultPriority={settings.defaultPriority}
            defaultStatus={settings.defaultStatus}
            newCategory={newCategory}
            saving={settingsSaving}
            onDefaultPriorityChange={(value) =>
              updateSettings({ defaultPriority: value })
            }
            onDefaultStatusChange={(value) =>
              updateSettings({ defaultStatus: value })
            }
            onNewCategoryChange={setNewCategory}
            onCategoriesChange={(categories) =>
              updateSettings({
                categories: normalizeIdeaCategories(categories),
              })
            }
          />
        ) : null}

        {showForm ? (
          <IdeaFormPanel
            editingId={editingId}
            title={title}
            setTitle={setTitle}
            description={description}
            setDescription={setDescription}
            notes={notes}
            setNotes={setNotes}
            category={category}
            setCategory={setCategory}
            status={status}
            setStatus={setStatus}
            priority={priority}
            setPriority={setPriority}
            tagsInput={tagsInput}
            setTagsInput={setTagsInput}
            isSubmitting={isSubmitting}
            formError={formError}
            categories={categoryOptions}
            onSubmit={handleSubmit}
            onCancel={resetForm}
          />
        ) : null}

        <IdeaReviewQueue
          reviewQueue={reviewQueue}
          reviewCount={stats.reviewCount}
          onSelectIdea={setSelectedIdea}
        />

        <IdeaFilters
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusFilter={statusFilter}
          onStatusChange={setStatusFilter}
          priorityFilter={priorityFilter}
          onPriorityChange={setPriorityFilter}
          categoryFilter={categoryFilter}
          onCategoryChange={setCategoryFilter}
          categoryOptions={categoryOptions}
          onClearFilters={clearFilters}
          hasActiveFilters={hasActiveFilters}
        />

        {loading ? (
          <KanbanSkeleton />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 py-14 text-center text-zinc-500">
            <Lightbulb className="mx-auto mb-3 h-10 w-10 opacity-30" />
            <p>
              {ideas.length === 0 && !hasActiveFilters
                ? "No ideas captured yet."
                : "No ideas match the current filters."}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-50"
              >
                Reset filters
              </button>
            ) : ideas.length === 0 ? (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="mt-4 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-zinc-50 transition-colors hover:bg-accent-hover"
              >
                New Idea
              </button>
            ) : null}
          </div>
        ) : statusFilter === "all" ? (
          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
            {STATUSES.map((statusItem) => (
              <DroppableColumn
                key={statusItem}
                id={statusItem}
                title={IDEA_STATUS_LABELS[statusItem]}
                count={grouped[statusItem]?.length || 0}
                isDragging={!!activeId}
              >
                <SortableContext
                  id={statusItem}
                  items={(grouped[statusItem] || []).map((idea) => idea._id)}
                  strategy={verticalListSortingStrategy}
                >
                  {(grouped[statusItem] || []).map((idea) => (
                    <SortableIdeaCard
                      key={idea._id}
                      idea={idea}
                      isAnyDragging={!!activeId}
                      isPromotingId={isPromotingId}
                      onOpen={setSelectedIdea}
                      onPromote={handlePromote}
                      onEdit={handleEdit}
                      onDelete={handleDelete}
                    />
                  ))}
                </SortableContext>
              </DroppableColumn>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sortedFiltered.map((idea) => (
              <SortableIdeaCard
                key={idea._id}
                idea={idea}
                isAnyDragging={false}
                isPromotingId={isPromotingId}
                onOpen={setSelectedIdea}
                onPromote={handlePromote}
                onEdit={handleEdit}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}

        <DragOverlay
          zIndex={1000}
          dropAnimation={{
            sideEffects: defaultDropAnimationSideEffects({
              styles: { active: { opacity: "0.5" } },
            }),
          }}
        >
          {activeIdea ? <DragPreviewCard idea={activeIdea} /> : null}
        </DragOverlay>

        <DeleteZone isDragging={!!activeId} />

        <ConfirmDialog
          isOpen={!!confirmDeleteId}
          title="Delete Idea?"
          description="This action cannot be undone. This idea will be permanently removed."
          confirmLabel="Delete"
          onConfirm={() => confirmDeleteId && handleDelete(confirmDeleteId)}
          onClose={() => setConfirmDeleteId(null)}
          variant="danger"
        />

        <Toast
          message={toast.message}
          type={toast.type}
          isVisible={toast.isVisible}
          action={toast.action}
          onClose={() => setToast((prev) => ({ ...prev, isVisible: false }))}
        />

        <IdeaDetailsModal
          idea={selectedIdea}
          isOpen={!!selectedIdea}
          onClose={() => setSelectedIdea(null)}
        />
      </div>
    </DndContext>
  );
}
