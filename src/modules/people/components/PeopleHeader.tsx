"use client";

import { Bell, Plus, Search } from "lucide-react";

interface PeopleHeaderProps {
  onAddPerson: () => void;
  onOpenNotificationSettings: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  peopleSettingsLoading: boolean;
}

export default function PeopleHeader({
  onAddPerson,
  onOpenNotificationSettings,
  searchQuery,
  onSearchChange,
  peopleSettingsLoading,
}: PeopleHeaderProps) {
  return (
    <header className="flex flex-wrap items-center gap-2 sm:gap-3">
      <h1 className="mr-auto text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
        People
      </h1>
      <label className="relative order-last mt-3 w-full md:order-none md:mt-0 md:w-72">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
        <input
          type="search"
          aria-label="Search people"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search names, notes, tags…"
          className="h-11 w-full rounded-xl border border-zinc-700/60 bg-zinc-900 pl-10 pr-3 text-base text-zinc-100 placeholder:text-zinc-400 focus:outline-accent sm:text-sm"
        />
      </label>
      <button
        aria-label="People reminders"
        title="People reminders"
        disabled={peopleSettingsLoading}
        onClick={onOpenNotificationSettings}
        className="inline-flex h-11 items-center gap-2 rounded-xl border border-zinc-700/60 px-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
      >
        <Bell className="size-4" />
        <span className="hidden lg:inline">Reminders</span>
      </button>
      <button
        onClick={onAddPerson}
        className="inline-flex h-11 items-center gap-2 rounded-xl bg-zinc-50 px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200"
      >
        <Plus className="size-4" />
        Add person
      </button>
    </header>
  );
}
