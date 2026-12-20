"use client";

import {
  useState,
  useCallback,
  useMemo,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  closestCenter,
  getFirstCollision,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { type IdeaRecord } from "../shared";
import {
  getIdeaBoardStatus,
  isIdeaBoardStatus,
  projectIdeaBoardMove,
} from "../dnd";

interface UseIdeaDragAndDropOptions {
  ideas: IdeaRecord[];
  setIdeas: Dispatch<SetStateAction<IdeaRecord[]>>;
  grouped: Record<string, IdeaRecord[]>;
  statusFilter: string;
  handleReorder: (
    nextIdeas: IdeaRecord[],
    before: IdeaRecord[],
  ) => Promise<void>;
  setConfirmDeleteId: (id: string | null) => void;
}

/**
 * Encapsulates dnd-kit sensors, collision detection, and drag handlers for the Ideas Kanban board.
 */
export function useIdeaDragAndDrop({
  ideas,
  setIdeas,
  grouped,
  statusFilter,
  handleReorder,
  setConfirmDeleteId,
}: UseIdeaDragAndDropOptions) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const dragSnapshotRef = useRef<IdeaRecord[] | null>(null);
  const lastOverId = useRef<string | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 10 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const collisionDetectionStrategy = useCallback<CollisionDetection>(
    (args) => {
      if (statusFilter !== "all") {
        return closestCenter(args);
      }

      const pointerIntersections = pointerWithin(args);
      const intersections =
        pointerIntersections.length > 0
          ? pointerIntersections
          : rectIntersection(args);
      let overId = getFirstCollision(intersections, "id");

      if (!overId) {
        return lastOverId.current ? [{ id: lastOverId.current }] : [];
      }

      if (String(overId) === "delete") {
        lastOverId.current = String(overId);
        return [{ id: overId }];
      }

      const overStatus = getIdeaBoardStatus(String(overId), ideas);
      if (
        overStatus &&
        isIdeaBoardStatus(String(overId)) &&
        grouped[overStatus]?.length
      ) {
        const columnItemIds = new Set(
          grouped[overStatus].map((idea) => idea._id),
        );
        const closestIdea = closestCenter({
          ...args,
          droppableContainers: args.droppableContainers.filter((container) =>
            columnItemIds.has(String(container.id)),
          ),
        });
        const closestIdeaId = getFirstCollision(closestIdea, "id");

        if (closestIdeaId) {
          overId = closestIdeaId;
        }
      }

      lastOverId.current = String(overId);
      return [{ id: overId }];
    },
    [grouped, ideas, statusFilter],
  );

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      dragSnapshotRef.current = ideas;
      lastOverId.current = null;
      setActiveId(String(event.active.id));
    },
    [ideas],
  );

  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      const { active, over } = event;
      if (!over) return;

      if (active.id === over.id || over.id === "delete") return;
      const translatedTop = active.rect.current.translated?.top;
      const insertAfter =
        translatedTop !== undefined
          ? translatedTop > over.rect.top + over.rect.height / 2
          : false;

      setIdeas((prev) => {
        const nextIdeas = projectIdeaBoardMove({
          ideas: prev,
          activeId: String(active.id),
          overId: String(over.id),
          insertAfter,
        });

        const didChange =
          nextIdeas.length !== prev.length ||
          nextIdeas.some(
            (idea, index) =>
              idea._id !== prev[index]?._id ||
              idea.payload.status !== prev[index]?.payload.status ||
              idea.payload.order !== prev[index]?.payload.order,
          );

        return didChange ? nextIdeas : prev;
      });
    },
    [setIdeas],
  );

  const handleDragCancel = useCallback(() => {
    setActiveId(null);
    lastOverId.current = null;

    if (dragSnapshotRef.current) {
      setIdeas(dragSnapshotRef.current);
    }

    dragSnapshotRef.current = null;
  }, [setIdeas]);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveId(null);
      lastOverId.current = null;

      if (!over) {
        if (dragSnapshotRef.current) {
          setIdeas(dragSnapshotRef.current);
        }
        dragSnapshotRef.current = null;
        return;
      }

      const activeIdStr = String(active.id);
      const overIdStr = String(over.id);

      if (overIdStr === "delete") {
        if (dragSnapshotRef.current) {
          setIdeas(dragSnapshotRef.current);
        }
        dragSnapshotRef.current = null;
        setConfirmDeleteId(activeIdStr);
        return;
      }

      const snapshot = dragSnapshotRef.current ?? ideas;
      const top = active.rect.current.translated?.top;
      const next =
        activeIdStr === overIdStr
          ? ideas
          : projectIdeaBoardMove({
              ideas,
              activeId: activeIdStr,
              overId: overIdStr,
              insertAfter:
                top !== undefined && top > over.rect.top + over.rect.height / 2,
            });
      setIdeas(next);
      void handleReorder(next, snapshot);
      dragSnapshotRef.current = null;
    },
    [handleReorder, ideas, setConfirmDeleteId, setIdeas],
  );

  const activeIdea = useMemo(
    () => (activeId ? ideas.find((idea) => idea._id === activeId) : null),
    [activeId, ideas],
  );

  return {
    activeId,
    activeIdea,
    sensors,
    collisionDetectionStrategy,
    handleDragStart,
    handleDragOver,
    handleDragCancel,
    handleDragEnd,
  };
}
