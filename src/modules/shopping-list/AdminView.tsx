"use client";

import { useMemo, useState } from "react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Toast from "@/components/ui/Toast";
import ShoppingListGridView from "./components/ShoppingListGridView";
import ShoppingListDetailView from "./components/ShoppingListDetailView";
import { useShoppingLists } from "./hooks/useShoppingLists";
import { buildSuggestionNames } from "./helpers";
import type { ShoppingListDocument, ShoppingListTab } from "./types";

export default function ShoppingListAdminView() {
  const shopping = useShoppingLists();
  const { lists, loading, isSaving, toast, hideToast } = shopping;
  const [activeTab, setActiveTab] = useState<ShoppingListTab>("active");
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const selectedList = lists.find((list) => list._id === selectedListId);
  const suggestionNames = useMemo(
    () => buildSuggestionNames(lists, selectedListId),
    [lists, selectedListId],
  );
  async function openNew(request: Promise<ShoppingListDocument | undefined>) {
    const list = await request;
    if (!list) return false;
    setActiveTab("active");
    setSearchQuery("");
    setSelectedListId(list._id);
    return true;
  }
  const duplicate = (list: ShoppingListDocument) =>
    openNew(shopping.handleDuplicateList(list));

  return (
    <div className="@container space-y-5 pb-8 [overflow-wrap:anywhere]">
      {!selectedList ? (
        <ShoppingListGridView
          lists={lists}
          loading={loading}
          loadFailed={shopping.loadFailed}
          onRetry={() => void shopping.fetchLists()}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onCreateList={(title, items) =>
            openNew(shopping.handleCreateList(title, items))
          }
          onSelectList={setSelectedListId}
          onDuplicateList={duplicate}
          onDeleteList={setConfirmDeleteId}
          isSaving={isSaving}
        />
      ) : (
        <ShoppingListDetailView
          key={selectedList._id}
          list={selectedList}
          isSaving={isSaving}
          onBack={() => {
            setActiveTab(
              selectedList.payload.is_completed ? "completed" : "active",
            );
            setSelectedListId(null);
          }}
          onToggleComplete={shopping.handleToggleListComplete}
          onDuplicate={duplicate}
          onDelete={setConfirmDeleteId}
          onAddItem={shopping.handleAddItem}
          onToggleItem={shopping.handleToggleItem}
          onRename={shopping.handleRename}
          onEditItem={shopping.handleEditItem}
          onDeleteItem={shopping.handleDeleteItem}
          onClearPurchased={shopping.handleClearPurchased}
          suggestions={suggestionNames}
        />
      )}
      <ConfirmDialog
        isOpen={!!confirmDeleteId}
        title="Delete list"
        description="This will permanently delete the shopping list and all its items."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (
            confirmDeleteId &&
            (await shopping.handleDeleteList(confirmDeleteId))
          )
            setSelectedListId((id) => (id === confirmDeleteId ? null : id));
        }}
        onClose={() => setConfirmDeleteId(null)}
      />
      <div
        className={
          selectedList
            ? "contents max-lg:[&>div]:bottom-[calc(5rem+env(safe-area-inset-bottom))]"
            : "contents"
        }
      >
        <Toast {...toast} onClose={hideToast} />
      </div>
    </div>
  );
}
