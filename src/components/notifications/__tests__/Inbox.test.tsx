import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InboxButton, InboxProvider } from "../Inbox";

vi.mock("@/components/shell/AdminNavigation", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Inbox", () => {
  it("shows a motion-safe status skeleton while loading notifications", async () => {
    let resolveInbox!: (value: Response) => void;
    const fetchMock = vi.fn().mockImplementation((input: string | URL) => {
      const url = String(input);
      if (url.includes("view=count")) {
        return Promise.resolve(Response.json({ data: { unread: 0 } }));
      }
      return new Promise<Response>((resolve) => {
        resolveInbox = resolve;
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <InboxProvider>
        <InboxButton />
      </InboxProvider>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Notifications inbox" }),
    );

    const skeleton = await screen.findByRole("status", {
      name: "Loading notifications",
    });
    expect(skeleton).toBeVisible();
    expect(skeleton).toHaveClass("motion-safe:animate-pulse");
    expect(skeleton).not.toHaveClass("animate-pulse");

    resolveInbox(
      Response.json({
        data: { items: [], unread: 0, next_cursor: null },
      }),
    );

    expect(
      await screen.findByText("Your notifications will appear here."),
    ).toBeVisible();
    expect(
      screen.queryByRole("status", { name: "Loading notifications" }),
    ).not.toBeInTheDocument();
  });

  it("keeps inbox header actions and filter tabs at 44px mobile touch targets", async () => {
    const fetchMock = vi.fn().mockImplementation((input: string | URL) => {
      const url = String(input);
      if (url.includes("view=count")) {
        return Promise.resolve(Response.json({ data: { unread: 0 } }));
      }
      return Promise.resolve(
        Response.json({ data: { items: [], unread: 0, next_cursor: null } }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <InboxProvider>
        <InboxButton />
      </InboxProvider>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Notifications inbox" }),
    );

    expect(
      await screen.findByText("Your notifications will appear here."),
    ).toBeVisible();

    for (const name of ["Refresh inbox", "Close inbox"]) {
      expect(screen.getByRole("button", { name })).toHaveClass(
        "min-h-11",
        "min-w-11",
      );
    }

    for (const name of ["All", "Unread"]) {
      expect(screen.getByRole("button", { name })).toHaveClass(
        "min-h-11",
        "min-w-11",
        "sm:min-w-0",
      );
    }
  });
});
