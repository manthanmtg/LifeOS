"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { ReadingSettings, ReadingType, Priority } from "../types";

const PRIORITIES: Priority[] = ["high", "medium", "low"];
const READING_TYPE_PATTERN = /^[a-z0-9]+(?:[_-][a-z0-9]+)*$/;
const READING_TYPE_MAX_LENGTH = 50;

function normalizeReadingType(input: string) {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "")
    .replace(/[-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, READING_TYPE_MAX_LENGTH);
}

interface ReadingSettingsViewProps {
  settings: ReadingSettings;
  updateSettings: (newSettings: Partial<ReadingSettings>) => Promise<boolean>;
  saving: boolean;
  allTypes: ReadingType[];
}

export function ReadingSettingsView({
  settings,
  updateSettings,
  saving,
  allTypes,
}: ReadingSettingsViewProps) {
  const [newType, setNewType] = useState("");
  const normalizedType = normalizeReadingType(newType);
  const isTypeValid =
    Boolean(normalizedType) &&
    READING_TYPE_PATTERN.test(normalizedType) &&
    !allTypes.includes(normalizedType);

  const handleAddType = () => {
    if (!isTypeValid) return;
    if (!allTypes.includes(normalizedType)) {
      updateSettings({ types: [...allTypes, normalizedType] });
      setNewType("");
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-5">
      <div className="flex items-center justify-between pr-9">
        <h2 className="text-lg font-semibold text-zinc-50">Reading Settings</h2>
        {saving && (
          <span className="text-xs text-accent flex items-center gap-1">
            Saving…
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label
            htmlFor="reading-default-priority"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Default Priority
          </label>
          <select
            id="reading-default-priority"
            value={settings.defaultPriority}
            onChange={(event) =>
              updateSettings({
                defaultPriority: event.target.value as Priority,
              })
            }
            className="w-full min-h-11 bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent/40"
          >
            {PRIORITIES.map((item) => (
              <option key={item} value={item}>
                {item.charAt(0).toUpperCase() + item.slice(1)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="reading-default-type"
            className="block text-xs text-zinc-500 mb-1.5"
          >
            Default Type
          </label>
          <select
            id="reading-default-type"
            value={settings.defaultType}
            onChange={(event) =>
              updateSettings({ defaultType: event.target.value })
            }
            className="w-full min-h-11 bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-50 focus:outline-none focus:ring-2 focus:ring-accent/40"
          >
            {allTypes.map((item) => (
              <option key={item} value={item}>
                {item.charAt(0).toUpperCase() + item.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="block text-xs text-zinc-500 mb-2">
          Content Types
        </label>
        <div className="flex flex-wrap gap-2 mb-3">
          {allTypes.map((item) => (
            <span
              key={item}
              className="flex max-w-full items-center gap-1 pl-3 bg-zinc-800 border border-zinc-700 rounded-lg text-xs text-zinc-300 capitalize"
            >
              <span className="truncate">{item}</span>
              <button
                onClick={() =>
                  updateSettings({
                    types: allTypes.filter((typeItem) => typeItem !== item),
                  })
                }
                aria-label={`Remove ${item} type`}
                className="grid size-11 place-items-center text-zinc-400 hover:text-danger"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            id="new-type-input"
            type="text"
            value={newType}
            onChange={(event) => setNewType(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleAddType();
              }
            }}
            placeholder="New type"
            aria-label="New content type"
            maxLength={READING_TYPE_MAX_LENGTH}
            className="min-w-0 flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          <button
            onClick={handleAddType}
            disabled={!isTypeValid}
            className="min-h-11 px-4 py-2 bg-zinc-50 hover:bg-zinc-200 disabled:opacity-40 text-zinc-950 rounded-lg text-sm font-medium transition-colors"
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}
