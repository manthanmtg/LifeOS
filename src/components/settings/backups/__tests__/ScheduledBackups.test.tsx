import { afterEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { defaults } from "@/lib/backups/schedule";
import { ScheduledBackups } from "../ScheduledBackups";

const overview = {
  schedule: { ...defaults, enabled: true, destination: "test" },
  channels: [{ id: "test", label: "Test chat" }],
  globalEnabled: true,
  workerEnabled: true,
  busy: false,
  revision: "saved",
  history: [],
};
const response = (data: object, status = 200) =>
  Response.json({ success: true, data }, { status });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("polls the accepted manual run until completion without resending", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(response(overview))
    .mockResolvedValueOnce(response({ ...overview, busy: true }, 202))
    .mockResolvedValueOnce(
      response({
        ...overview,
        history: [
          {
            at: new Date().toISOString(),
            status: "sent",
            message: "Delivered to Telegram.",
          },
        ],
      }),
    );
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("confirm", () => true);
  render(<ScheduledBackups />);
  const send = await screen.findByRole("button", { name: "Send Backup Now" });
  vi.useFakeTimers();
  await act(async () => {
    fireEvent.click(send);
  });
  expect(send).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent(/background/i);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(6000);
  });
  expect(screen.getByRole("status")).toHaveTextContent(
    "Delivered to Telegram.",
  );
  expect(send).toBeEnabled();
  expect(fetch.mock.calls.map(([, options]) => options.method)).toEqual([
    "GET",
    "POST",
    "GET",
  ]);
});
it("warns to check delivery on a gateway timeout instead of showing a JSON error", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(response(overview))
    .mockResolvedValueOnce(
      new Response("<html>504 Gateway Time-out</html>", { status: 504 }),
    );
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("confirm", () => true);
  render(<ScheduledBackups />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Send Backup Now" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /check Telegram.*history/i,
  );
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("renders an accessible loading skeleton while initial backup settings load", async () => {
  let resolveFetch!: (value: Response) => void;
  const fetch = vi.fn().mockReturnValueOnce(
    new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    }),
  );
  vi.stubGlobal("fetch", fetch);
  render(<ScheduledBackups />);
  const status = screen.getByRole("status", {
    name: "Loading scheduled backups",
  });
  expect(status).toHaveAttribute("aria-busy", "true");
  expect(status.querySelectorAll("[class*='shimmer']").length).toBeGreaterThan(
    0,
  );
  await act(async () => {
    resolveFetch(response(overview));
  });
  expect(
    screen.queryByRole("status", { name: "Loading scheduled backups" }),
  ).not.toBeInTheDocument();
});
