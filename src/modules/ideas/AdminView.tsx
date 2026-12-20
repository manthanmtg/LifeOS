"use client";
import { useState, useRef, useMemo, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { Lightbulb } from "lucide-react";
import { DndContext, DragOverlay } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useModuleSettings } from "@/hooks/useModuleSettings";
import { useDashboardItem } from "@/hooks/useDashboardItem";
import Toast, { type ToastType } from "@/components/ui/Toast";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import { cn } from "@/lib/utils";
import { panel, primary, type View } from "./ui";
import {
  IDEA_STATUS_LABELS,
  type IdeaRecord,
  type IdeaBoardStatus,
  type IdeaPriority,
} from "./shared";
import { IDEA_BOARD_STATUSES } from "./dnd";
import {
  filterIdeas,
  getIdeaCategoryOptions,
  getIdeaMetrics,
  getIdeaReviewQueue,
  sortIdeasForReview,
} from "./insights";
import { useIdeaBoard, type IdeaToastAction } from "./hooks/useIdeaBoard";
import { useIdeaForm } from "./hooks/useIdeaForm";
import { useIdeaDragAndDrop } from "./hooks/useIdeaDragAndDrop";
import IdeaDashboardHeader from "./components/IdeaDashboardHeader";
import IdeaDetailsModal from "./IdeaDetailsModal";
import IdeaSettingsPanel from "./components/IdeaSettingsPanel";
import IdeaFormPanel from "./components/IdeaFormPanel";
import IdeaFilters, { initialFilters } from "./components/IdeaFilters";
import IdeaReviewQueue from "./components/IdeaReviewQueue";
import {
  SortableIdeaCard,
  DragPreviewCard,
  DroppableColumn,
  DeleteZone,
  CardBody,
} from "./components/IdeaKanban";

const defaults = {
  defaultStatus: "raw",
  defaultPriority: "medium",
  categories: ["Product", "Personal", "Research", "Business", "Creative"],
};
export default function IdeasAdminView() {
  const { settings, loaded, updateSettings, saving } = useModuleSettings(
    "ideasSettings",
    defaults,
  );
  const [preferences, configure] = useState(false);
  const [filters, filter] = useState(initialFilters);
  const params = useSearchParams();
  const [view, setView] = useState<View>(
    params.get("view") === "review" ? "review" : "board",
  );
  const [selected, open] = useState<IdeaRecord | null>(null);
  const sequence = useRef(0);
  const [toast, notify] = useState<{
    id: number;
    message: string;
    type: ToastType;
    action?: IdeaToastAction;
  }>();
  const showToast = useCallback(
    (message: string, type: ToastType = "success", action?: IdeaToastAction) =>
      notify({ id: ++sequence.current, message, type, action }),
    [],
  );
  const dismiss = useCallback(() => notify(undefined), []);
  const board = useIdeaBoard({ showToast });
  const { ideas, setIdeas, busy, setConfirmDeleteId, confirmDeleteId } = board;
  useDashboardItem(ideas, open);
  const [quick, setQuick] = useState("");
  const form = useIdeaForm({
    getIdea: board.getIdea,
    defaultStatus: settings.defaultStatus as IdeaBoardStatus,
    defaultPriority: settings.defaultPriority as IdeaPriority,
    nextOrder: board.nextOrder,
    showToast,
    onSaved: (idea) => {
      board.saved(idea);
      if (!form.editingId) setQuick("");
      if (!filterIdeas([idea], filters).length) filter(initialFilters);
      if (
        view === "review" &&
        idea.payload.status === "archived" &&
        !form.editingId
      )
        setView("board");
    },
  });
  const stats = useMemo(() => getIdeaMetrics(ideas), [ideas]);
  const categories = useMemo(
    () => getIdeaCategoryOptions(ideas, settings.categories),
    [ideas, settings.categories],
  );
  const filtered = useMemo(() => filterIdeas(ideas, filters), [ideas, filters]);
  const rows = useMemo(
    () =>
      view === "review"
        ? getIdeaReviewQueue(filtered, filtered.length)
        : view === "list"
          ? sortIdeasForReview(filtered)
          : filtered,
    [view, filtered],
  );
  const grouped = useMemo(
    () =>
      Object.fromEntries(
        IDEA_BOARD_STATUSES.map((key) => [
          key,
          rows.filter((row) => row.payload.status === key),
        ]),
      ),
    [rows],
  );
  const dnd = useIdeaDragAndDrop({
    ideas,
    setIdeas,
    grouped,
    statusFilter: filters.statusFilter,
    handleReorder: board.handleReorder,
    setConfirmDeleteId,
  });
  const actions = {
    open,
    edit: (idea: IdeaRecord) => {
      open(null);
      form.handleEdit(idea);
    },
    move: board.change,
    busy: busy || form.isSubmitting,
  };
  function create(status?: IdeaBoardStatus) {
    form.resetForm();
    form.setTitle(quick);
    if (status) form.setStatus(status);
    form.setShowForm(true);
  }
  function choose(next: View) {
    if (next === "review" && filters.statusFilter === "archived")
      filter({ ...filters, statusFilter: "all" });
    setView(next);
  }
  if (!loaded || board.loading) return <AdminModuleSkeleton />;
  if (board.failed)
    return (
      <div className={cn(panel, "space-y-4 p-8 text-center")} role="alert">
        <p>Couldn’t load your ideas.</p>
        <button className={primary} onClick={() => void board.fetchIdeas()}>
          Retry
        </button>
      </div>
    );
  const empty = !ideas.length;
  const reviewed = view === "review" && !stats.reviewCount;
  return (
    <section className="@container space-y-5 text-zinc-50">
      <IdeaDashboardHeader
        stats={stats}
        title={quick}
        setTitle={setQuick}
        error={!form.showForm ? form.formError : ""}
        busy={actions.busy}
        defaults={
          IDEA_STATUS_LABELS[settings.defaultStatus] +
          " · " +
          settings.defaultPriority +
          " priority"
        }
        submit={(e) => {
          if (!actions.busy) void form.handleSubmit(e, quick);
          else e.preventDefault();
        }}
        create={() => create()}
        settings={() => configure(true)}
      />
      <IdeaFilters
        view={view}
        setView={choose}
        categories={categories}
        filters={filters}
        change={filter}
        count={rows.length}
        reviewCount={stats.reviewCount}
      />
      {!rows.length ? (
        <div className={cn(panel, "space-y-3 p-10 text-center")}>
          <Lightbulb className="mx-auto size-8 text-accent" />
          <p>
            {empty
              ? "No ideas captured yet."
              : reviewed
                ? "Your review queue is clear."
                : "No ideas match the current filters."}
          </p>
          {(empty || reviewed) && (
            <button className={primary} onClick={() => create("raw")}>
              Capture a new idea
            </button>
          )}
        </div>
      ) : view === "review" ? (
        <IdeaReviewQueue
          reviewQueue={rows}
          reviewCount={stats.reviewCount}
          actions={actions}
        />
      ) : view === "list" ? (
        <div className={cn(panel, "divide-y divide-zinc-800 overflow-hidden")}>
          {rows.map((idea) => (
            <article
              key={idea._id}
              className="min-w-0 py-3 @2xl:flex @2xl:items-center"
            >
              <CardBody idea={idea} actions={actions} compact />
            </article>
          ))}
        </div>
      ) : (
        <DndContext
          sensors={dnd.sensors}
          collisionDetection={dnd.collisionDetectionStrategy}
          onDragStart={dnd.handleDragStart}
          onDragOver={dnd.handleDragOver}
          onDragCancel={dnd.handleDragCancel}
          onDragEnd={dnd.handleDragEnd}
        >
          <div
            className={cn(
              "grid items-start gap-4",
              filters.statusFilter === "all"
                ? "@3xl:grid-cols-3"
                : "mx-auto max-w-2xl",
            )}
          >
            {IDEA_BOARD_STATUSES.filter(
              (s) =>
                filters.statusFilter === "all" || filters.statusFilter === s,
            ).map((s) => (
              <DroppableColumn
                key={s}
                id={s}
                count={grouped[s].length}
                add={() => create(s)}
              >
                <SortableContext
                  id={s}
                  items={grouped[s].map((idea) => idea._id)}
                  strategy={verticalListSortingStrategy}
                >
                  {grouped[s].map((idea) => (
                    <SortableIdeaCard
                      key={idea._id}
                      idea={idea}
                      actions={actions}
                      draggable={filters.statusFilter === "all"}
                    />
                  ))}
                </SortableContext>
              </DroppableColumn>
            ))}
          </div>
          <DragOverlay zIndex={1000}>
            {dnd.activeIdea ? <DragPreviewCard idea={dnd.activeIdea} /> : null}
          </DragOverlay>
          <DeleteZone isDragging={!!dnd.activeId} />
        </DndContext>
      )}
      {selected && (
        <IdeaDetailsModal
          idea={selected}
          isOpen
          onClose={() => open(null)}
          admin={{
            busy,
            edit: () => actions.edit(selected),
            remove: () => {
              open(null);
              setConfirmDeleteId(selected._id);
            },
            promote: async () => {
              if (await board.handlePromote(selected)) open(null);
            },
          }}
        />
      )}
      {preferences &&
        createPortal(
          <IdeaSettingsPanel
            settings={settings}
            save={updateSettings}
            saving={saving}
            close={() => configure(false)}
          />,
          document.body,
        )}
      {form.showForm &&
        createPortal(
          <IdeaFormPanel
            {...form}
            categories={categories}
            onSubmit={form.handleSubmit}
            onCancel={form.resetForm}
          />,
          document.body,
        )}
      {confirmDeleteId &&
        createPortal(
          <ConfirmDialog
            isOpen
            title="Delete idea?"
            description="You’ll have five seconds to undo this deletion."
            confirmLabel="Delete"
            onConfirm={() => board.handleDelete(confirmDeleteId)}
            onClose={() => setConfirmDeleteId(null)}
          />,
          document.body,
        )}
      {toast &&
        createPortal(
          <div
            hidden={
              toast.type === "success" &&
              !!(form.showForm || selected || preferences || confirmDeleteId)
            }
          >
            <Toast
              key={toast.id}
              {...toast}
              duration={toast.action ? 5000 : 3500}
              isVisible
              onClose={dismiss}
            />
          </div>,
          document.body,
        )}
    </section>
  );
}
