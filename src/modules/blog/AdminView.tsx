"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  Code2,
  FileText,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import BlogAdminHeader from "@/modules/blog/components/BlogAdminHeader";
import BlogAdminToolbar from "@/modules/blog/components/BlogAdminToolbar";
import BlogEditor from "@/modules/blog/components/BlogEditor";
import BlogPostGrid from "@/modules/blog/components/BlogPostGrid";
import {
  BlogPayload,
  BlogPost,
  EditorDraft,
  PostStatus,
  StatusFilter,
  ViewMode,
} from "@/modules/blog/types";
import {
  buildBlogSummary,
  parseTagInput,
  slugify,
  sortPostsByNewest,
} from "@/modules/blog/utils";

const EMPTY_EDITOR_DRAFT: EditorDraft = {
  title: "",
  slug: "",
  content: "",
  status: "draft",
  tagsInput: "",
  seoDesc: "",
  coverImageUrl: "",
  publishedAt: undefined,
};

const LOCAL_DRAFT_KEY = "lifeos-blog-editor-draft-v1";
const AUTOSAVE_DELAY_MS = 1200;

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export default function BlogAdminView() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditorDraft>(EMPTY_EDITOR_DRAFT);
  const [slugManual, setSlugManual] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("split");

  const [manualSaving, setManualSaving] = useState(false);
  const [autoSaveMessage, setAutoSaveMessage] = useState("Idle");
  const [autoSaveTone, setAutoSaveTone] = useState<
    "muted" | "success" | "danger"
  >("muted");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [hasConflict, setHasConflict] = useState(false);
  const [hasLocalDraft, setHasLocalDraft] = useState(false);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [isTogglingStatusId, setIsTogglingStatusId] = useState<string | null>(
    null,
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const versionRef = useRef<string | undefined>(undefined);
  const mutationRef = useRef(false);
  const conflictRef = useRef(false);
  const ambiguousCreateRef = useRef(false);
  const sessionRef = useRef(0);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const baselineSnapshotRef = useRef<string>(
    JSON.stringify(EMPTY_EDITOR_DRAFT),
  );

  const fetchPosts = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);

    try {
      const response = await fetch("/api/content?module_type=blog_post");
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || "Failed to fetch posts");
      }
      setPosts(sortPostsByNewest(payload.data || []));
      setLoadError(null);
    } catch (error) {
      console.error("fetchPosts failed:", error);
      setLoadError("Couldn't load your posts. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPosts(true);
  }, [fetchPosts]);

  useEffect(() => {
    if (!showEditor || slugManual) return;
    setDraft((previous) => {
      const nextSlug = slugify(previous.title);
      if (nextSlug === previous.slug) return previous;
      return { ...previous, slug: nextSlug };
    });
  }, [showEditor, slugManual, draft.title]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      setHasLocalDraft(
        Boolean(
          window.localStorage.getItem(`${LOCAL_DRAFT_KEY}:new`) ||
          window.localStorage.getItem(LOCAL_DRAFT_KEY),
        ),
      );
    } catch {
      setHasLocalDraft(false);
    }
  }, []);

  const openEditorWithDraft = useCallback(
    (nextDraft: EditorDraft, nextId: string | null, manualSlug: boolean) => {
      sessionRef.current += 1;
      conflictRef.current = false;
      setHasConflict(false);
      ambiguousCreateRef.current = false;
      versionRef.current = posts.find((post) => post._id === nextId)?.version;
      setDraft(nextDraft);
      setEditingId(nextId);
      setSlugManual(manualSlug);
      setShowEditor(true);
      setViewMode("split");
      setFormError("");
      setAutoSaveMessage("Idle");
      setAutoSaveTone("muted");
      baselineSnapshotRef.current = JSON.stringify(nextDraft);
    },
    [posts],
  );

  const isSlugTaken = useCallback(
    (slug: string) => {
      const normalized = slug.trim().toLowerCase();
      if (!normalized) return false;
      return posts.some(
        (post) =>
          post.payload.slug.toLowerCase() === normalized &&
          post._id !== editingId,
      );
    },
    [posts, editingId],
  );

  const slugConflict = showEditor && isSlugTaken(draft.slug);
  const draftSnapshot = JSON.stringify(draft);
  const isDirty = showEditor && draftSnapshot !== baselineSnapshotRef.current;
  const canPersistServer = Boolean(
    draft.title.trim() && draft.slug.trim() && draft.content.trim(),
  );

  const filteredPosts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return posts.filter((post) => {
      if (statusFilter !== "all" && post.payload.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      const haystack =
        `${post.payload.title} ${post.payload.slug} ${post.payload.tags.join(" ")}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [posts, search, statusFilter]);

  const stats = useMemo(() => buildBlogSummary(posts), [posts]);

  const upsertPostLocally = useCallback(
    (id: string, payload: BlogPayload, savedAt: string, version?: string) => {
      setPosts((previous) =>
        sortPostsByNewest(
          previous.map((post) =>
            post._id === id
              ? { ...post, payload, updated_at: savedAt, version }
              : post,
          ),
        ),
      );
    },
    [],
  );

  const persistDraftToServer = useCallback(
    async (mode: "manual" | "autosave") => {
      if (mutationRef.current) throw new Error("Save already in progress.");
      mutationRef.current = true;
      const session = sessionRef.current;
      try {
        const savedAt = new Date().toISOString();
        const payload: BlogPayload = {
          title: draft.title.trim(),
          slug: draft.slug.trim(),
          content: draft.content,
          status: draft.status,
          tags: parseTagInput(draft.tagsInput),
          estimated_reading_time: Math.max(
            1,
            Math.ceil(
              draft.content.trim().split(/\s+/).filter(Boolean).length / 200,
            ),
          ),
          seo_description: draft.seoDesc.trim() || undefined,
          excerpt: draft.excerpt?.trim() || undefined,
          cover_image_alt: draft.coverImageAlt?.trim() || undefined,
          cover_image_url: draft.coverImageUrl.trim() || undefined,
        };

        if (draft.publishedAt) {
          payload.published_at = draft.publishedAt;
        } else if (payload.status === "published") {
          payload.published_at = savedAt;
        }

        if (editingId) {
          if (!versionRef.current) {
            conflictRef.current = true;
            setHasConflict(true);
            throw new Error(
              "This post has no version. Copy your local text and reload before saving.",
            );
          }
          const response = await fetch(`/api/content/${editingId}`, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              ...(versionRef.current ? { "If-Match": versionRef.current } : {}),
            },
            body: JSON.stringify({ payload }),
          });
          if (response.status === 409) {
            conflictRef.current = true;
            setHasConflict(true);
          }
          if (!response.ok)
            throw new Error(
              response.status === 409
                ? "This post changed elsewhere. Copy your local text and reload the latest version."
                : "Save failed",
            );
          const data = await response.json();
          if (session !== sessionRef.current) throw new Error("Editor closed");
          versionRef.current = data.data?.version;
          upsertPostLocally(editingId, payload, savedAt, versionRef.current);
          return { id: editingId, payload, savedAt };
        }

        if (ambiguousCreateRef.current) {
          throw new Error(
            "A previous create may have succeeded. Reload the queue and check the slug before retrying.",
          );
        }
        // A lost response or a closed tab can leave the insert outcome unknown.
        // Persist that uncertainty before sending the non-idempotent request.
        try {
          window.localStorage.setItem(
            `${LOCAL_DRAFT_KEY}:new`,
            JSON.stringify({
              draft: draftRef.current,
              slugManual,
              ambiguousCreate: true,
              savedAt: new Date().toISOString(),
            }),
          );
        } catch {
          /* The editor buffer remains available while the page is open. */
        }
        let response: Response;
        try {
          response = await fetch("/api/content", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              module_type: "blog_post",
              is_public: true,
              payload,
            }),
          });
        } catch {
          ambiguousCreateRef.current = true;
          throw new Error(
            "The create response was lost. Reload the queue and check the slug before retrying.",
          );
        }
        if (!response.ok) {
          if (response.status >= 500 || response.status === 409)
            ambiguousCreateRef.current = true;
          throw new Error(
            response.status === 409
              ? "A post already uses this slug. Reload the queue before retrying."
              : "Save failed. Check the queue before retrying.",
          );
        }

        let data;
        try {
          data = await response.json();
        } catch {
          ambiguousCreateRef.current = true;
          throw new Error(
            "The create response was unreadable. Reload the queue and check the slug before retrying.",
          );
        }
        if (session !== sessionRef.current) throw new Error("Editor closed");
        versionRef.current = data.data?.version;
        const id = String(data.data?._id || data.data?.insertedId);
        const createdPost: BlogPost = {
          _id: id,
          payload,
          created_at: savedAt,
          updated_at: savedAt,
          version: versionRef.current,
          is_public: true,
        };

        if (mode === "manual") {
          await fetchPosts();
        } else {
          setPosts((previous) => sortPostsByNewest([createdPost, ...previous]));
        }

        return { id, payload, savedAt };
      } finally {
        mutationRef.current = false;
      }
    },
    [draft, editingId, fetchPosts, slugManual, upsertPostLocally],
  );

  const validateDraft = useCallback(
    (strict: boolean): string | null => {
      if (!draft.title.trim()) return "Title is required.";
      if (!draft.slug.trim()) return "Slug is required.";
      if (isSlugTaken(draft.slug)) return "Slug already exists.";
      if (strict && !draft.content.trim()) return "Content is required.";
      if (draft.seoDesc.length > 160) {
        return "SEO description should be 160 characters or less.";
      }
      if (
        draft.coverImageUrl.trim() &&
        !isValidHttpUrl(draft.coverImageUrl.trim())
      ) {
        return "Cover image URL must be valid.";
      }
      return null;
    },
    [draft, isSlugTaken],
  );

  const updateAutoSaveStatus = (
    text: string,
    tone: "muted" | "success" | "danger",
  ) => {
    setAutoSaveMessage(text);
    setAutoSaveTone(tone);
  };

  const recoveryKey = `${LOCAL_DRAFT_KEY}:${editingId || "new"}`;
  const saveLocalDraft = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        recoveryKey,
        JSON.stringify({
          draft: draftRef.current,
          slugManual,
          ambiguousCreate:
            ambiguousCreateRef.current || (!editingId && mutationRef.current),
          version: versionRef.current,
          savedAt: new Date().toISOString(),
        }),
      );
      setHasLocalDraft(true);
    } catch {
      setHasLocalDraft(false);
    }
  }, [editingId, slugManual, recoveryKey]);

  const clearLocalDraft = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(recoveryKey);
      setHasLocalDraft(false);
    } catch {}
  }, [recoveryKey]);

  const handleManualSave = useCallback(async () => {
    setFormError("");
    const validation = validateDraft(true);
    if (validation) {
      setFormError(validation);
      return;
    }

    if (!editingId && ambiguousCreateRef.current) {
      try {
        const response = await fetch("/api/content?module_type=blog_post");
        if (!response.ok) throw new Error("Could not reload the post queue.");
        const data = await response.json();
        const latest = (data.data || []) as BlogPost[];
        setPosts(sortPostsByNewest(latest));
        if (latest.some((post) => post.payload.slug === draft.slug.trim())) {
          setFormError(
            "A post with this slug already exists. Open it from the queue and reconcile your local text.",
          );
          return;
        }
        if (
          !window.confirm(
            "No post with this slug was found. Retry creating the recovered draft?",
          )
        )
          return;
        ambiguousCreateRef.current = false;
      } catch {
        setFormError(
          "Could not reload the post queue. Your local text is retained; retry after the connection is restored.",
        );
        return;
      }
    }

    const session = sessionRef.current;
    setManualSaving(true);
    updateAutoSaveStatus("Saving...", "muted");
    try {
      const result = await persistDraftToServer("manual");
      if (session !== sessionRef.current) return;
      const normalizedDraft: EditorDraft = {
        title: result.payload.title,
        slug: result.payload.slug,
        content: result.payload.content,
        status: result.payload.status,
        tagsInput: result.payload.tags.join(", "),
        seoDesc: result.payload.seo_description || "",
        excerpt: result.payload.excerpt || "",
        coverImageAlt: result.payload.cover_image_alt || "",
        coverImageUrl: result.payload.cover_image_url || "",
        publishedAt: result.payload.published_at,
      };
      if (JSON.stringify(draftRef.current) === JSON.stringify(draft)) {
        setDraft(normalizedDraft);
        clearLocalDraft();
      }
      setEditingId(result.id);
      setSlugManual(true);
      baselineSnapshotRef.current = JSON.stringify(normalizedDraft);
      setLastSavedAt(result.savedAt);
      updateAutoSaveStatus("Saved", "success");
    } catch (error) {
      if (session !== sessionRef.current) return;
      saveLocalDraft();
      setFormError(
        error instanceof Error ? error.message : "Failed to save post.",
      );
      updateAutoSaveStatus("Save failed", "danger");
    } finally {
      if (session === sessionRef.current) setManualSaving(false);
    }
  }, [
    clearLocalDraft,
    draft,
    editingId,
    persistDraftToServer,
    saveLocalDraft,
    validateDraft,
  ]);

  useEffect(() => {
    if (!showEditor || !isDirty || manualSaving) return;

    const timer = window.setTimeout(async () => {
      saveLocalDraft();
      if (
        conflictRef.current ||
        ambiguousCreateRef.current ||
        mutationRef.current ||
        draft.status !== "draft" ||
        (editingId &&
          posts.find((post) => post._id === editingId)?.payload.status !==
            "draft")
      ) {
        saveLocalDraft();
        baselineSnapshotRef.current = JSON.stringify(draft);
        setLastSavedAt(new Date().toISOString());
        updateAutoSaveStatus("Auto-saved locally", "success");
        return;
      }

      const validation = validateDraft(false);
      if (validation) {
        updateAutoSaveStatus(
          validation.includes("Slug")
            ? "Autosave paused: slug issue"
            : "Autosave waiting for required fields",
          "danger",
        );
        return;
      }

      if (!canPersistServer) {
        updateAutoSaveStatus(
          "Autosave waiting for title, slug, and content",
          "muted",
        );
        return;
      }

      const session = sessionRef.current;
      updateAutoSaveStatus("Autosaving...", "muted");
      try {
        const result = await persistDraftToServer("autosave");
        if (session !== sessionRef.current) return;
        const normalizedDraft: EditorDraft = {
          title: result.payload.title,
          slug: result.payload.slug,
          content: result.payload.content,
          status: result.payload.status,
          tagsInput: result.payload.tags.join(", "),
          seoDesc: result.payload.seo_description || "",
          excerpt: result.payload.excerpt || "",
          coverImageAlt: result.payload.cover_image_alt || "",
          coverImageUrl: result.payload.cover_image_url || "",
          publishedAt: result.payload.published_at,
        };
        const unchanged =
          JSON.stringify(draftRef.current) === JSON.stringify(draft);
        if (unchanged) {
          setDraft(normalizedDraft);
          clearLocalDraft();
        } else if (!editingId) {
          try {
            window.localStorage.setItem(
              `${LOCAL_DRAFT_KEY}:${result.id}`,
              JSON.stringify({
                draft: draftRef.current,
                slugManual: true,
                version: versionRef.current,
                savedAt: new Date().toISOString(),
              }),
            );
            window.localStorage.removeItem(`${LOCAL_DRAFT_KEY}:new`);
          } catch {
            /* The current editor buffer remains available. */
          }
        }
        setEditingId(result.id);
        setSlugManual(true);
        baselineSnapshotRef.current = JSON.stringify(normalizedDraft);
        setLastSavedAt(result.savedAt);
        updateAutoSaveStatus("Auto-saved", "success");
      } catch {
        if (session !== sessionRef.current) return;
        saveLocalDraft();
        if (ambiguousCreateRef.current) {
          setFormError(
            "The draft may have been created. Reload the queue and check its slug before retrying.",
          );
        }
        updateAutoSaveStatus(
          "Autosave failed. Local changes retained.",
          "danger",
        );
      }
    }, AUTOSAVE_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [
    canPersistServer,
    clearLocalDraft,
    draft,
    editingId,
    isDirty,
    manualSaving,
    persistDraftToServer,
    posts,
    saveLocalDraft,
    showEditor,
    validateDraft,
  ]);

  useEffect(() => {
    if (!showEditor) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        handleManualSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showEditor, handleManualSave]);

  const closeEditor = useCallback(() => {
    if (isDirty) saveLocalDraft();
    sessionRef.current += 1;
    setShowEditor(false);
    setManualSaving(false);
    setEditingId(null);
    setDraft(EMPTY_EDITOR_DRAFT);
    setSlugManual(false);
    setFormError("");
  }, [isDirty, saveLocalDraft]);

  const openNewPost = useCallback(() => {
    openEditorWithDraft(EMPTY_EDITOR_DRAFT, null, false);
  }, [openEditorWithDraft]);

  const restoreLocalDraft = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const newKey = `${LOCAL_DRAFT_KEY}:new`;
      const current = window.localStorage.getItem(newKey);
      const raw = current || window.localStorage.getItem(LOCAL_DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        draft?: EditorDraft;
        slugManual?: boolean;
        ambiguousCreate?: boolean;
      };
      if (!parsed?.draft) return;
      if (!current) {
        window.localStorage.setItem(newKey, raw);
        window.localStorage.removeItem(LOCAL_DRAFT_KEY);
      }
      openEditorWithDraft(parsed.draft, null, Boolean(parsed.slugManual));
      ambiguousCreateRef.current = Boolean(parsed.ambiguousCreate);
      setAutoSaveMessage("Restored local draft");
      setAutoSaveTone("success");
    } catch {
      setFormError("Could not restore local draft.");
    }
  }, [openEditorWithDraft, setFormError]);

  const handleEdit = useCallback(
    (post: BlogPost) => {
      try {
        const raw = window.localStorage.getItem(
          `${LOCAL_DRAFT_KEY}:${post._id}`,
        );
        if (
          raw &&
          window.confirm("Restore unsaved local changes for this post?")
        ) {
          const recovery = JSON.parse(raw) as {
            draft: EditorDraft;
            slugManual?: boolean;
            version?: string;
          };
          openEditorWithDraft(
            recovery.draft,
            post._id,
            Boolean(recovery.slugManual),
          );
          versionRef.current = recovery.version;
          return;
        }
      } catch {
        /* Keep the server copy available if recovery is unreadable. */
      }
      openEditorWithDraft(
        {
          title: post.payload.title,
          slug: post.payload.slug,
          content: post.payload.content,
          status: post.payload.status,
          tagsInput: (post.payload.tags || []).join(", "),
          seoDesc: post.payload.seo_description || "",
          excerpt: post.payload.excerpt || "",
          coverImageAlt: post.payload.cover_image_alt || "",
          coverImageUrl: post.payload.cover_image_url || "",
          publishedAt: post.payload.published_at,
        },
        post._id,
        true,
      );
    },
    [openEditorWithDraft],
  );

  const copyLocalMarkdown = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(draftRef.current.content);
      setAutoSaveMessage("Local Markdown copied");
    } catch {
      setFormError(
        "Could not copy automatically. Select and copy the Markdown from the editor.",
      );
    }
  }, []);

  const reloadLatest = useCallback(async () => {
    if (
      !editingId ||
      !window.confirm(
        "Reload the latest server copy? Copy any local edits you want to keep first.",
      )
    )
      return;
    const session = sessionRef.current;
    try {
      const response = await fetch(`/api/content/${editingId}`);
      if (!response.ok) throw new Error("Could not load the latest post.");
      const result = await response.json();
      if (session !== sessionRef.current) return;
      const latest = result.data as BlogPost;
      if (!latest?.version) throw new Error("The latest post has no version.");
      clearLocalDraft();
      setPosts((previous) =>
        sortPostsByNewest(
          previous.map((post) => (post._id === latest._id ? latest : post)),
        ),
      );
      openEditorWithDraft(
        {
          title: latest.payload.title,
          slug: latest.payload.slug,
          content: latest.payload.content,
          status: latest.payload.status,
          tagsInput: (latest.payload.tags || []).join(", "),
          seoDesc: latest.payload.seo_description || "",
          excerpt: latest.payload.excerpt || "",
          coverImageAlt: latest.payload.cover_image_alt || "",
          coverImageUrl: latest.payload.cover_image_url || "",
          publishedAt: latest.payload.published_at,
        },
        latest._id,
        true,
      );
      versionRef.current = latest.version;
    } catch (error) {
      if (session !== sessionRef.current) return;
      setFormError(
        error instanceof Error
          ? error.message
          : "Could not load the latest post.",
      );
    }
  }, [clearLocalDraft, editingId, openEditorWithDraft]);

  const handleDelete = useCallback(
    async (id: string) => {
      if (!window.confirm("Delete this post? This action cannot be undone.")) {
        return;
      }
      setIsDeletingId(id);
      try {
        const observed = posts.find((post) => post._id === id)?.version;
        if (!observed)
          throw new Error(
            "This post has no version. Reload the queue before deleting it.",
          );
        const response = await fetch(`/api/content/${id}`, {
          method: "DELETE",
          headers: { "If-Match": observed },
        });
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload.error || "Delete failed");
        }
        if (editingId === id) closeEditor();
        await fetchPosts();
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : "Failed to delete post";
        alert(message);
      } finally {
        setIsDeletingId(null);
      }
    },
    [closeEditor, editingId, fetchPosts, posts],
  );

  const handleStatusToggle = useCallback(
    async (post: BlogPost) => {
      setIsTogglingStatusId(post._id);
      try {
        if (!post.version)
          throw new Error(
            "This post has no version. Reload the queue before changing its status.",
          );
        const nextStatus: PostStatus =
          post.payload.status === "draft"
            ? "published"
            : post.payload.status === "published"
              ? "archived"
              : "draft";

        const payload = { ...post.payload, status: nextStatus };
        if (nextStatus === "published" && !post.payload.published_at) {
          payload.published_at = new Date().toISOString();
        }

        const response = await fetch(`/api/content/${post._id}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...(post.version ? { "If-Match": post.version } : {}),
          },
          body: JSON.stringify({ payload }),
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Status toggle failed");
        }

        setPosts((previous) =>
          sortPostsByNewest(
            previous.map((item) =>
              item._id === post._id
                ? { ...item, payload, version: data.data?.version }
                : item,
            ),
          ),
        );
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : "Failed to toggle status";
        alert(message);
      } finally {
        setIsTogglingStatusId(null);
      }
    },
    [setPosts],
  );

  const handleMakePublic = useCallback(
    async (post: BlogPost) => {
      try {
        if (!post.version)
          throw new Error(
            "This post has no version. Reload the queue before changing visibility.",
          );
        const response = await fetch(`/api/content/${post._id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(post.version ? { "If-Match": post.version } : {}),
          },
          body: JSON.stringify({ is_public: true }),
        });
        if (!response.ok)
          throw new Error(
            response.status === 409
              ? "This post changed. Reload it and try again."
              : "Could not change visibility.",
          );
        const result = await response.json();
        if (editingId === post._id && versionRef.current === post.version) {
          versionRef.current = result.data?.version;
        }
        await fetchPosts();
      } catch (error) {
        alert(
          error instanceof Error
            ? error.message
            : "Could not change visibility.",
        );
      }
    },
    [editingId, fetchPosts],
  );

  const applyInline = useCallback(
    (prefix: string, suffix = prefix, placeholder = "text") => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const current = textarea.value;
      const selected = current.slice(start, end) || placeholder;
      const next = `${current.slice(0, start)}${prefix}${selected}${suffix}${current.slice(end)}`;

      setDraft((previous) => ({ ...previous, content: next }));

      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + selected.length;
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(cursorStart, cursorEnd);
      });
    },
    [],
  );

  const insertSnippet = useCallback((snippet: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const current = textarea.value;
    const prefix =
      start > 0 && !current.slice(0, start).endsWith("\n") ? "\n" : "";
    const suffix = current.slice(end).startsWith("\n") ? "" : "\n";
    const next = `${current.slice(0, start)}${prefix}${snippet}${suffix}${current.slice(end)}`;

    setDraft((previous) => ({ ...previous, content: next }));
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + prefix.length,
        start + prefix.length + snippet.length,
      );
    });
  }, []);

  const toolbarItems = useMemo(
    () => [
      {
        label: "Bold",
        icon: Bold,
        action: () => applyInline("**", "**", "bold text"),
      },
      {
        label: "Italic",
        icon: Italic,
        action: () => applyInline("*", "*", "emphasis"),
      },
      {
        label: "Heading",
        icon: Heading2,
        action: () => insertSnippet("## Section heading"),
      },
      {
        label: "Quote",
        icon: Quote,
        action: () => insertSnippet("> Insightful quote"),
      },
      {
        label: "Code",
        icon: Code2,
        action: () => applyInline("\n```\n", "\n```\n", "const value = true;"),
      },
      {
        label: "Link",
        icon: Link2,
        action: () => applyInline("[", "](https://example.com)", "link label"),
      },
      {
        label: "List",
        icon: List,
        action: () =>
          insertSnippet("- First point\n- Second point\n- Third point"),
      },
      {
        label: "Numbered",
        icon: ListOrdered,
        action: () =>
          insertSnippet("1. First step\n2. Second step\n3. Third step"),
      },
    ],
    [applyInline, insertSnippet],
  );

  if (loading && !loadError) {
    return <AdminModuleSkeleton />;
  }

  return (
    <div className="animate-fade-in-up space-y-6">
      <BlogAdminHeader
        stats={{
          published: stats.published,
          drafts: stats.drafts,
          archived: stats.archived,
        }}
      />

      {loadError ? (
        <div
          role="alert"
          aria-labelledby="blog-load-error-message"
          className="flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger-muted/20 p-4 text-sm text-danger sm:flex-row sm:items-center sm:justify-between"
        >
          <span id="blog-load-error-message">{loadError}</span>
          <button
            type="button"
            onClick={() => void fetchPosts(true)}
            disabled={loading}
            aria-label={loading ? "Retrying posts" : "Retry loading posts"}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-danger/30 px-3 py-2 text-xs font-semibold transition-colors hover:bg-danger/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              aria-hidden="true"
              className={cn("h-4 w-4", loading && "animate-spin")}
            />
            {loading ? "Retrying…" : "Retry"}
          </button>
        </div>
      ) : null}

      <BlogAdminToolbar
        hasLocalDraft={hasLocalDraft}
        filteredCount={filteredPosts.length}
        search={search}
        showEditor={showEditor}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        onCreatePost={openNewPost}
        onRestoreLocalDraft={restoreLocalDraft}
        onSearchChange={setSearch}
      />

      <BlogEditor
        autoSaveMessage={autoSaveMessage}
        autoSaveTone={autoSaveTone}
        draft={draft}
        editingId={editingId}
        savedStatus={
          posts.find((post) => post._id === editingId)?.payload.status ||
          "draft"
        }
        conflict={hasConflict}
        onCopyLocal={copyLocalMarkdown}
        onReloadLatest={reloadLatest}
        formError={formError}
        lastSavedAt={lastSavedAt}
        manualSaving={manualSaving}
        showEditor={showEditor}
        slugConflict={slugConflict}
        slugManual={slugManual}
        textareaRef={textareaRef}
        toolbarItems={toolbarItems}
        viewMode={viewMode}
        onClose={closeEditor}
        onSave={handleManualSave}
        onSetDraft={setDraft}
        onSetSlugManual={setSlugManual}
        onSetViewMode={setViewMode}
      />

      {loadError && posts.length === 0 ? null : (
        <>
          <BlogPostGrid
            posts={filteredPosts}
            loading={loading}
            isDeletingId={isDeletingId}
            isTogglingStatusId={isTogglingStatusId}
            onDelete={handleDelete}
            onEdit={handleEdit}
            onToggleStatus={handleStatusToggle}
            onMakePublic={handleMakePublic}
          />
        </>
      )}

      {!showEditor && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 text-sm text-zinc-400">
          <p className="inline-flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            Valid drafts autosave to the server, with local recovery for unsaved
            changes.
          </p>
        </div>
      )}

      {!showEditor && !loadError && posts.length === 0 && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-8 text-center text-zinc-500">
          <FileText className="mx-auto mb-3 h-10 w-10 opacity-30" />
          <p>Start with a draft and build your first post here.</p>
        </div>
      )}
    </div>
  );
}
