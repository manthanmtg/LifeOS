import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import FolderCard from "../components/FolderCard";
import type { BillFolder } from "../types";

vi.mock("framer-motion", () => {
  const cache = new Map<
    string,
    React.FC<{ children?: React.ReactNode } & Record<string, unknown>>
  >();
  const motion = new Proxy(
    {},
    {
      get: (_target, key) => {
        const tag = String(key);
        if (!cache.has(tag)) {
          const Component: React.FC<
            { children?: React.ReactNode } & Record<string, unknown>
          > = ({ children, ...props }) => {
            const {
              initial: _initial,
              animate: _animate,
              exit: _exit,
              transition: _transition,
              ...rest
            } = props;
            void _initial;
            void _animate;
            void _exit;
            void _transition;
            return React.createElement(tag, rest, children);
          };
          Component.displayName = `motion.${tag}`;
          cache.set(tag, Component);
        }
        return cache.get(tag);
      },
    },
  );
  return {
    motion,
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => children,
  };
});

const folder: BillFolder = {
  _id: "folder-1",
  module_type: "bill_folder",
  is_public: false,
  created_at: "2026-08-28T09:00:00.000Z",
  updated_at: "2026-08-28T09:00:00.000Z",
  payload: {
    name: "Utilities",
  },
};

function renderFolderCard(
  overrides: Partial<Parameters<typeof FolderCard>[0]> = {},
) {
  return render(
    <FolderCard
      folder={folder}
      billCount={3}
      subfolderCount={1}
      onClick={vi.fn()}
      onRename={vi.fn()}
      onMove={vi.fn()}
      onDelete={vi.fn()}
      isDragOver={false}
      onDragOver={vi.fn()}
      onDragLeave={vi.fn()}
      onDrop={vi.fn()}
      {...overrides}
    />,
  );
}

describe("FolderCard accessibility", () => {
  it("opens the folder with Enter and Space when focused directly", () => {
    const onClick = vi.fn();
    renderFolderCard({ onClick });

    const card = screen.getByRole("button", { name: "Open folder Utilities" });
    card.focus();

    fireEvent.keyDown(card, { key: "Enter" });
    fireEvent.keyDown(card, { key: " " });

    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("does not open the folder from keyboard events on the more options button", () => {
    const onClick = vi.fn();
    renderFolderCard({ onClick });

    const menuButton = screen.getByRole("button", {
      name: "More options for Utilities",
    });
    expect(menuButton).toHaveAttribute("aria-haspopup", "menu");
    expect(menuButton).toHaveAttribute("aria-expanded", "false");

    fireEvent.keyDown(menuButton, { key: "Enter" });
    fireEvent.keyDown(menuButton, { key: " " });

    expect(onClick).not.toHaveBeenCalled();
  });

  it("exposes menu semantics and restores focus to the trigger on Escape", async () => {
    renderFolderCard();

    const menuButton = screen.getByRole("button", {
      name: "More options for Utilities",
    });
    fireEvent.click(menuButton);

    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("menu", { name: "Actions for Utilities" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Rename" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() =>
      expect(
        screen.queryByRole("menu", { name: "Actions for Utilities" }),
      ).not.toBeInTheDocument(),
    );
    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    expect(menuButton).toHaveFocus();
  });
});
