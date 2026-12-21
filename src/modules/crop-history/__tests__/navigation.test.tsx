import { renderHook } from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import { useUnsavedChanges, canNavigate } from "@/hooks/useUnsavedChanges";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("asks once on history traversal, keeps a canceled draft, and releases the guard after saving", () => {
  const navigation = new EventTarget();
  vi.stubGlobal("navigation", navigation);
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const { rerender } = renderHook(
    (dirty: boolean) => useUnsavedChanges(dirty),
    { initialProps: true },
  );
  function back() {
    return navigation.dispatchEvent(
      Object.assign(new Event("navigate", { cancelable: true }), {
        navigationType: "traverse",
        destination: {
          sameDocument: true,
          url: new URL("/admin/notes", location.href).href,
        },
      }),
    );
  }
  expect(back()).toBe(false);
  expect(confirm).toHaveBeenCalledTimes(1);
  confirm.mockReturnValue(true);
  expect(back()).toBe(true);
  const original = location.href;
  try {
    history.replaceState(null, "", "/admin/notes");
    expect(
      window.dispatchEvent(
        new Event("lifeos:history-traversal", { cancelable: true }),
      ),
    ).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(2);
  } finally {
    history.replaceState(null, "", original);
  }
  rerender(false);
  expect(back()).toBe(true);
  expect(canNavigate()).toBe(true);
  expect(confirm).toHaveBeenCalledTimes(2);
});

it("guards same-tab links without blocking a new tab or downloads", () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  renderHook(() => useUnsavedChanges(true));
  const link = document.createElement("a");
  link.href = "/admin/expenses";
  document.body.append(link);
  const click = () =>
    link.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
  try {
    expect(click()).toBe(false);
    link.onclick = (e) => e.preventDefault();
    link.target = "_blank";
    click();
    link.target = "_self";
    link.download = "data";
    click();
    expect(confirm).toHaveBeenCalledTimes(1);
  } finally {
    link.remove();
  }
});
