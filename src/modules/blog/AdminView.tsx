"use client";
import { useDashboardItem } from "@/hooks/useDashboardItem";

import { FileText, RefreshCw, Sparkles } from "lucide-react";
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
