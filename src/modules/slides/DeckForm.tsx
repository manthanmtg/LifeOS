"use client";

import { useState } from "react";
import { X, RefreshCw, Check, Upload, Link as LinkIcon } from "lucide-react";
import {
  DeckItem,
  FORMATS,
  VISIBILITIES,
  FORMAT_LABELS,
  VISIBILITY_LABELS,
} from "./types";

interface DeckFormProps {
  editingDeck: DeckItem | null;
  onCancel: () => void;
  onSaved: () => void;
}

const ALLOWED_UPLOAD_EXTENSIONS = ["pdf", "ppt", "pptx", "html", "htm"];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export function DeckForm({ editingDeck, onCancel, onSaved }: DeckFormProps) {
  const [title, setTitle] = useState(editingDeck?.payload.title ?? "");
  const [description, setDescription] = useState(
    editingDeck?.payload.description ?? "",
  );
  const [format, setFormat] = useState<string>(
    editingDeck?.payload.format ?? "url",
  );
  const [visibility, setVisibility] = useState<string>(
    editingDeck?.payload.visibility ?? "private",
  );
  const [tagsInput, setTagsInput] = useState(
    (editingDeck?.payload.tags ?? []).join(", "),
  );
  const [author, setAuthor] = useState(editingDeck?.payload.author ?? "");
  const [topic, setTopic] = useState(editingDeck?.payload.topic ?? "");
  const [folder, setFolder] = useState(editingDeck?.payload.folder ?? "");
  const [embedEnabled, setEmbedEnabled] = useState(
    editingDeck?.payload.embed_enabled ?? false,
  );
  const [deckUrl, setDeckUrl] = useState(editingDeck?.payload.deck_url ?? "");
  const [thumbnailUrl, setThumbnailUrl] = useState(
    editingDeck?.payload.thumbnail_url ?? "",
  );
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase();

    if (!ext || !ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) {
      setFormError("Please upload a PDF, PowerPoint, or HTML file");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setFormError("File too large (max 10MB)");
      e.target.value = "";
      return;
    }

    setUploadedFile(file);

    if (ext === "pdf") setFormat("pdf");
    else if (ext === "pptx" || ext === "ppt") setFormat("pptx");
    else if (ext === "html" || ext === "htm") setFormat("html");

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      setDeckUrl(base64);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError("");

    if (!title.trim()) {
      setFormError("Title is required");
      return;
    }

    if (!deckUrl.trim()) {
      setFormError("Please provide a URL or upload a file");
      return;
    }

    const tags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    if (tags.length > 20) {
      setFormError("Use 20 tags or fewer.");
      return;
    }

    if (tags.some((tag) => tag.length > 50)) {
      setFormError("Keep each tag to 50 characters or fewer.");
      return;
    }

    const finalDeckUrl = deckUrl.trim();
    const fileName = uploadedFile?.name;
    const fileSize = uploadedFile?.size;

    const payload: Record<string, unknown> = {
      title: title.trim(),
      description: description.trim() || undefined,
      format,
      visibility,
      tags,
      author: author.trim() || undefined,
      topic: topic.trim() || undefined,
      folder: folder.trim() || undefined,
      deck_url: finalDeckUrl || undefined,
      file_name: fileName || undefined,
      file_size: fileSize || undefined,
      thumbnail_url: thumbnailUrl.trim() || undefined,
      embed_enabled: embedEnabled,
    };

    setIsSubmitting(true);
    try {
      const res = editingDeck
        ? await fetch(`/api/content/${editingDeck._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              is_public: visibility === "public",
              payload,
            }),
          })
        : await fetch("/api/content", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              module_type: "deck",
              is_public: visibility === "public",
              payload,
            }),
          });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");

      onSaved();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 animate-fade-in-up space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-zinc-50">
          {editingDeck ? "Edit" : "Create"} Deck
        </h2>
        <button
          onClick={onCancel}
          className="text-zinc-500 hover:text-zinc-300"
          aria-label="Close form"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        <div className="md:col-span-2">
          <label
            htmlFor="deck-title"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Title <span className="text-danger">*</span>
          </label>
          <input
            id="deck-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="My Presentation"
            maxLength={200}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
            autoFocus
            disabled={isSubmitting}
          />
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="deck-desc"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Description
          </label>
          <textarea
            id="deck-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Brief description..."
            maxLength={1000}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40 resize-y"
            disabled={isSubmitting}
          />
        </div>

        <div>
          <label
            htmlFor="deck-format"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Format
          </label>
          <select
            id="deck-format"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent/40"
            disabled={isSubmitting}
          >
            {FORMATS.map((f) => (
              <option key={f} value={f}>
                {FORMAT_LABELS[f]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="deck-visibility"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Visibility
          </label>
          <select
            id="deck-visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent/40"
            disabled={isSubmitting}
          >
            {VISIBILITIES.map((v) => (
              <option key={v} value={v}>
                {VISIBILITY_LABELS[v]}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="deck-url"
            className="block text-xs text-zinc-500 mb-1.5 flex items-center gap-1.5"
          >
            <LinkIcon className="w-3 h-3" /> Deck URL
          </label>
          <input
            id="deck-url"
            type="url"
            value={deckUrl}
            onChange={(e) => setDeckUrl(e.target.value)}
            placeholder="https://docs.google.com/presentation/..."
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
            disabled={isSubmitting}
          />
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="deck-file"
            className="block text-xs text-zinc-500 mb-1.5 flex items-center gap-1.5"
          >
            <Upload className="w-3 h-3" /> Or Upload File
          </label>
          <input
            id="deck-file"
            type="file"
            accept=".pdf,.ppt,.pptx,.html,.htm"
            onChange={handleFileChange}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:bg-accent file:text-zinc-50 hover:file:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent/40"
            disabled={isSubmitting}
          />
          {uploadedFile && (
            <p className="text-xs text-zinc-400 mt-1.5">
              Selected: {uploadedFile.name} (
              {(uploadedFile.size / 1024).toFixed(2)} KB)
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="deck-author"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Author
          </label>
          <input
            id="deck-author"
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Author name"
            maxLength={100}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
            disabled={isSubmitting}
          />
        </div>

        <div>
          <label
            htmlFor="deck-topic"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Topic
          </label>
          <input
            id="deck-topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. JavaScript, Design"
            maxLength={100}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
            disabled={isSubmitting}
          />
        </div>

        <div>
          <label
            htmlFor="deck-folder"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Folder
          </label>
          <input
            id="deck-folder"
            type="text"
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            placeholder="e.g. Work, Courses"
            maxLength={100}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
            disabled={isSubmitting}
          />
        </div>

        <div>
          <label
            htmlFor="deck-tags"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Tags (comma-separated)
          </label>
          <input
            id="deck-tags"
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="react, design, tutorial"
            maxLength={1038}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
            disabled={isSubmitting}
          />
        </div>

        <div>
          <label
            htmlFor="deck-thumb-url"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Thumbnail URL
          </label>
          <input
            id="deck-thumb-url"
            type="url"
            value={thumbnailUrl}
            onChange={(e) => setThumbnailUrl(e.target.value)}
            placeholder="https://..."
            maxLength={500}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
            disabled={isSubmitting}
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={embedEnabled}
              onChange={(e) => setEmbedEnabled(e.target.checked)}
              disabled={isSubmitting}
              className="w-4 h-4 rounded accent-accent"
            />
            <span className="text-sm text-zinc-300">Enable embedding</span>
          </label>
        </div>

        <div className="md:col-span-2 flex justify-end gap-3">
          {formError && (
            <span className="text-danger text-xs self-center">{formError}</span>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-lg text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="bg-accent hover:bg-accent-hover text-zinc-50 font-medium px-5 py-2.5 rounded-lg text-sm transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {isSubmitting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            {isSubmitting ? "Saving..." : editingDeck ? "Update" : "Create"}
          </button>
        </div>
      </form>
    </div>
  );
}
