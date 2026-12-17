import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SnippetForm from "../components/SnippetForm";
import SnippetsFilters from "../components/SnippetsFilters";
import SnippetsSettings from "../components/SnippetsSettings";

const settings = {
  defaultLanguage: "javascript",
  languages: ["javascript", "typescript"],
  showLineNumbers: false,
};

describe("snippets component accessibility", () => {
  it("exposes the active filters as pressed buttons", () => {
    const props = {
      searchQuery: "",
      onSearchChange: vi.fn(),
      langFilter: "all",
      onLangFilterChange: vi.fn(),
      favoritesOnly: false,
      onFavoritesToggle: vi.fn(),
      languageChips: ["typescript"],
      filteredCount: 1,
      totalCount: 1,
    };
    const { rerender } = render(<SnippetsFilters {...props} />);

    expect(
      screen.getByRole("button", { name: "All", pressed: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Favorites", pressed: false }),
    ).toBeInTheDocument();
    rerender(
      <SnippetsFilters {...props} langFilter="typescript" favoritesOnly />,
    );
    expect(
      screen.getByRole("button", { name: "typescript", pressed: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "All", pressed: false }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Favorites", pressed: true }),
    ).toBeInTheDocument();
  });

  it("names settings icon buttons by their language action", () => {
    render(
      <SnippetsSettings
        visible
        settings={settings}
        saving={false}
        configuredLanguages={settings.languages}
        onUpdate={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Remove javascript language" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Remove typescript language" }),
    ).toBeInTheDocument();
  });

  it("keeps the default language available when it is removed", () => {
    const onUpdate = vi.fn();

    render(
      <SnippetsSettings
        visible
        settings={settings}
        saving={false}
        configuredLanguages={settings.languages}
        onUpdate={onUpdate}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Remove javascript language" }),
    );

    expect(onUpdate).toHaveBeenCalledWith({
      defaultLanguage: "typescript",
      languages: ["typescript"],
    });
  });

  it("does not allow the final configured language to be removed", () => {
    render(
      <SnippetsSettings
        visible
        settings={{ ...settings, languages: ["javascript"] }}
        saving={false}
        configuredLanguages={["javascript"]}
        onUpdate={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Remove javascript language" }),
    ).toBeDisabled();
  });

  it("names form icon buttons for assistive technology", () => {
    render(
      <SnippetForm
        visible
        editingSnippet={{
          _id: "snippet-1",
          created_at: "2026-05-16T00:00:00.000Z",
          payload: {
            title: "Fetch helper",
            code: "const load = () => fetch('/api');",
            language: "javascript",
            tags: [],
            is_favorite: false,
          },
        }}
        settings={settings}
        configuredLanguages={settings.languages}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Close snippet form" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy preview code" }),
    ).toBeInTheDocument();
  });
});
