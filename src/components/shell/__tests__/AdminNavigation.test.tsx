import { act, fireEvent, render, screen } from "@testing-library/react";
import { Suspense, use, useState, type ComponentProps } from "react";
import { it, expect, vi } from "vitest";
import { routerMocks } from "@/test/mocks/navigation";
import AdminLink, {
  AdminNavigation,
  useAdminNavigate,
} from "../AdminNavigation";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    onNavigate,
    onClick,
  }: ComponentProps<typeof import("next/link").default>) => (
    <a
      href={String(href)}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && !event.metaKey) onNavigate?.(event);
        event.preventDefault();
      }}
    >
      {children}
    </a>
  ),
}));

function Menu() {
  const navigate = useAdminNavigate();
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <>
      <AdminLink href="/admin/notes?id=123" onClick={() => setOpen(false)}>
        Notes
      </AdminLink>
      <button
        onClick={() => {
          setOpen(false);
          navigate("/admin/notes");
        }}
      >
        Go
      </button>
    </>
  );
}

it.each(["Notes", "Go"])(
  "keeps feedback after %s closes its menu, until the transition settles",
  async (trigger) => {
    let resolve!: (name: string) => void;
    const page = new Promise<string>((done) => {
      resolve = done;
    });
    function Router() {
      const [changed, change] = useState(false);
      routerMocks.push.mockImplementation(() => change(true));
      return (
        <AdminNavigation>
          <Menu />
          {changed ? use(page) : "Dashboard"}
        </AdminNavigation>
      );
    }
    render(
      <Suspense fallback="Loading">
        <Router />
      </Suspense>,
    );
    await act(async () => {
      fireEvent.click(screen.getByText(trigger));
    });
    expect(screen.queryByText(trigger)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Opening Notes…");
    expect(routerMocks.push).toHaveBeenCalledWith(
      trigger === "Notes" ? "/admin/notes?id=123" : "/admin/notes",
    );
    await act(async () => resolve("Ready"));
    expect(await screen.findByText("Ready")).toBeVisible();
    expect(screen.queryByRole("status")).toBeNull();
  },
);

it("leaves cancelled, new-tab and public links alone", () => {
  render(
    <AdminNavigation>
      <AdminLink
        href="/admin/bills"
        onClick={(event) => event.preventDefault()}
      >
        Blocked
      </AdminLink>
      <AdminLink href="/admin/slides">Slides</AdminLink>
      <AdminLink href="/?public=1">Public</AdminLink>
    </AdminNavigation>,
  );
  fireEvent.click(screen.getByText("Blocked"));
  fireEvent.click(screen.getByText("Slides"), { metaKey: true });
  fireEvent.click(screen.getByText("Public"));
  expect(routerMocks.push).not.toHaveBeenCalled();
  expect(screen.queryByRole("status")).toBeNull();
});
