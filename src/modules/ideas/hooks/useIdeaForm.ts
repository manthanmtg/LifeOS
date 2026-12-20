"use client";

import { useState, useEffect, useCallback, type FormEvent } from "react";
import {
  type IdeaRecord,
  type IdeaBoardStatus,
  type IdeaPriority,
} from "../shared";
import type { ShowIdeaToast } from "./useIdeaBoard";

interface UseIdeaFormOptions {
  getIdea: (id: string) => IdeaRecord | undefined;
  defaultStatus: IdeaBoardStatus;
  defaultPriority: IdeaPriority;
  onSaved: (item: IdeaRecord) => void;
  nextOrder: (status: IdeaBoardStatus) => number;
  showToast: ShowIdeaToast;
}

/**
 * Manages Ideas create/edit form state, validation, and submission lifecycle.
 */
export function useIdeaForm({
  getIdea,
  defaultStatus,
  defaultPriority,
  onSaved,
  nextOrder,
  showToast,
}: UseIdeaFormOptions) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<IdeaBoardStatus>(defaultStatus);
  const [priority, setPriority] = useState<IdeaPriority>(defaultPriority);
  const [tagsInput, setTagsInput] = useState("");
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setStatus(defaultStatus);
    setPriority(defaultPriority);
  }, [defaultPriority, defaultStatus]);

  const resetForm = useCallback(() => {
    setTitle("");
    setDescription("");
    setNotes("");
    setCategory("");
    setStatus(defaultStatus);
    setPriority(defaultPriority);
    setTagsInput("");
    setEditingId(null);
    setFormError("");
    setShowForm(false);
  }, [defaultPriority, defaultStatus]);

  const handleEdit = useCallback((idea: IdeaRecord) => {
    setFormError("");
    setTitle(idea.payload.title);
    setDescription(idea.payload.description || "");
    setNotes(idea.payload.notes || "");
    setCategory(idea.payload.category || "");
    setStatus(idea.payload.status);
    setPriority(idea.payload.priority);
    setTagsInput(idea.payload.tags.join(", "));
    setEditingId(idea._id);
    setShowForm(true);
  }, []);

  const handleSubmit = useCallback(
    async (event: FormEvent, quickTitle?: string) => {
      const name = quickTitle ?? title;
      event.preventDefault();
      if (!name.trim()) {
        setFormError("Title required");
        return;
      }

      if (isSubmitting) return;
      const tags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      if (tags.length > 20 || tags.some((t) => t.length > 50)) {
        setFormError("Use up to 20 tags of 50 characters each.");
        return;
      }
      const original = editingId ? getIdea(editingId) : undefined;
      const payload = {
        ...original?.payload,
        order:
          original?.payload.status === status
            ? original.payload.order
            : nextOrder(status),
        title: name.trim(),
        description: description.trim() || undefined,
        notes: notes.trim() || undefined,
        category: category.trim() || undefined,
        status,
        priority,
        tags,
        promoted_to_portfolio: original?.payload.promoted_to_portfolio ?? false,
      };

      setIsSubmitting(true);
      setFormError("");

      try {
        const response = editingId
          ? await fetch(`/api/content/${editingId}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ payload }),
            })
          : await fetch("/api/content", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                module_type: "idea",
                is_public: false,
                payload,
              }),
            });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to save idea");

        const saved = original
          ? { ...original, payload, updated_at: new Date().toISOString() }
          : data.data;
        if (!saved?._id)
          throw new Error("Couldn’t confirm the save. Please retry.");
        onSaved(saved);
        resetForm();
        showToast(editingId ? "Idea updated" : "Idea added", "success");
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : "Failed to save";
        setFormError(message);
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      category,
      isSubmitting,
      description,
      editingId,
      onSaved,
      nextOrder,
      getIdea,
      notes,
      priority,
      resetForm,
      showToast,
      status,
      tagsInput,
      title,
    ],
  );

  return {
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
  };
}
