"use client";
import { useDashboardItem } from "@/hooks/useDashboardItem";

import { useMemo, useState } from "react";
import type { PostSort } from "./components/BlogAdminToolbar";
import { FileText, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";
import BlogAdminHeader from "@/modules/blog/components/BlogAdminHeader";
import BlogAdminToolbar from "@/modules/blog/components/BlogAdminToolbar";
import BlogEditor from "@/modules/blog/components/BlogEditor";
import BlogPostGrid from "@/modules/blog/components/BlogPostGrid";
import { useBlogEditor } from "@/modules/blog/useBlogEditor";

export default function BlogAdminView() {
  const {
    posts,
    loading,
    loadError,
    search,
    statusFilter,
    showEditor,
    editingId,
    draft,
    slugManual,
    viewMode,
    manualSaving,
    autoSaveMessage,
    autoSaveTone,
    lastSavedAt,
    formError,
    hasConflict,
    hasLocalDraft,
    isDeletingId,
    isTogglingStatusId,
    textareaRef,
    slugConflict,
    filteredPosts,
    stats,
    fetchPosts,
    setStatusFilter,
    openNewPost,
    restoreLocalDraft,
    setSearch,
    copyLocalMarkdown,
    reloadLatest,
    toolbarItems,
    closeEditor,
    handleManualSave,
    setDraft,
    setSlugManual,
    setViewMode,
    handleDelete,
    handleEdit,
    handleStatusToggle,
    handleMakePublic,
  } = useBlogEditor();
  useDashboardItem(posts, handleEdit);

  const [sort, setSort] = useState<PostSort>("updated");
  const sorted = useMemo(
    () =>
      [...filteredPosts].sort((a, b) => {
        if (sort === "title")
          return a.payload.title.localeCompare(b.payload.title);
        const date = (post: typeof a) =>
          sort === "updated"
            ? post.updated_at || post.created_at
            : post.created_at;
        return date(b).localeCompare(date(a));
      }),
    [filteredPosts, sort],
  );
  const current = posts.find((post) => post._id === editingId);

  if (loading && !loadError) {
    return <AdminModuleSkeleton />;
  }

  return (
    <div className="animate-fade-in-up space-y-6">
      <BlogAdminHeader
        hasLocalDraft={hasLocalDraft}
        onCreatePost={openNewPost}
        onRestoreLocalDraft={restoreLocalDraft}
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

      {showEditor && (
        <BlogEditor
          autoSaveMessage={autoSaveMessage}
          autoSaveTone={autoSaveTone}
          draft={draft}
          editingId={editingId}
          savedStatus={current?.payload.status || "draft"}
          conflict={hasConflict}
          onCopyLocal={copyLocalMarkdown}
          onReloadLatest={reloadLatest}
          formError={formError}
          lastSavedAt={lastSavedAt}
          manualSaving={manualSaving}
          isPrivate={current?.is_public === false}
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
      )}
      {!showEditor && formError && (
        <p role="alert" className="text-danger">
          {formError}
        </p>
      )}
      {(!loadError || posts.length > 0) && (
        <section aria-label="Posts" className="surface min-w-0">
          <BlogAdminToolbar
            stats={stats}
            sort={sort}
            onSort={setSort}
            search={search}
            statusFilter={statusFilter}
            onStatusChange={setStatusFilter}
            onSearchChange={setSearch}
          />
          {sorted.length || loading ? (
            <BlogPostGrid
              posts={sorted}
              loading={loading}
              isDeletingId={isDeletingId}
              isTogglingStatusId={isTogglingStatusId}
              onDelete={handleDelete}
              onEdit={handleEdit}
              onToggleStatus={handleStatusToggle}
              onMakePublic={handleMakePublic}
            />
          ) : (
            <div className="py-16 text-center text-sm text-zinc-400">
              <FileText className="mx-auto mb-3 size-8" />
              {search || statusFilter !== "all" ? (
                <>
                  <p>No posts match the current filters.</p>
                  <button
                    type="button"
                    className="mt-2 rounded text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("all");
                    }}
                  >
                    Clear filters
                  </button>
                </>
              ) : (
                <p>Start with a draft and build your first post here.</p>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
