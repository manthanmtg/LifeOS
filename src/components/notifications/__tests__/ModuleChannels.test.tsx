import { fireEvent, render, screen } from "@testing-library/react";
import { it, vi, expect, afterEach } from "vitest";
import { ModuleChannels } from "../ModuleChannels";
afterEach(() => {
  vi.unstubAllGlobals();
});
it("shows paused delivery without expanding and retries failed summaries", async () => {
  const get = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(
      Response.json({
        data: { global_enabled: false, module_enabled: true, channels: [] },
      }),
    );
  vi.stubGlobal("fetch", get);
  render(<ModuleChannels source="reminder" showSummary />);
  fireEvent.click(await screen.findByText(/Open to retry/));
  fireEvent.click(screen.getByRole("button", { name: /Retry/ }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    /unavailable or paused/,
  );
  fireEvent.click(screen.getByRole("button", { name: /Delivery channels/ }));
  expect(screen.getByText(/unavailable or paused/)).toBeVisible();
  expect(get).toHaveBeenCalledTimes(2);
});
it("only loads destinations on demand and requires an explicit action to return to all channels", async () => {
  const change = vi.fn();
  const get = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      data: {
        global_enabled: true,
        module_enabled: true,
        channels: [
          { name: "Home", adapter_type: "telegram", enabled: true, id: "a" },
          { name: "Work", adapter_type: "slack", enabled: true, id: "b" },
        ],
      },
    }),
  });
  vi.stubGlobal("fetch", get);
  render(<ModuleChannels source="person" ids={["a"]} onChange={change} />);
  expect(get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /Delivery channels/ }));
  expect(await screen.findByText("Will send to Home.")).toBeVisible();
  expect(get).toHaveBeenCalledWith(
    "/api/notifications/channels?source=person",
    expect.anything(),
  );
  expect(screen.getByRole("checkbox", { name: /Home/ })).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /Work/ }));
  expect(change).toHaveBeenCalledWith(["a", "b"]);
  fireEvent.click(screen.getByText("Use all module channels"));
  expect(change).toHaveBeenLastCalledWith([]);
});
it("renders motion-safe shimmer loading states while channels load", async () => {
  let resolveFetch!: (value: Response) => void;
  const get = vi.fn().mockImplementation(
    () =>
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
  );
  vi.stubGlobal("fetch", get);
  render(<ModuleChannels source="reminder" showSummary />);
  const summaryLoader = screen.getByLabelText("Loading channels");
  expect(summaryLoader.tagName).toBe("SPAN");
  expect(summaryLoader).toHaveClass(
    "motion-safe:animate-pulse",
    "overflow-hidden",
  );
  expect(summaryLoader.querySelector('[aria-hidden="true"]')).toHaveClass(
    "motion-safe:animate-[shimmer_1.5s_infinite]",
  );
  fireEvent.click(screen.getByRole("button", { name: /Delivery channels/ }));
  const expandedLoader = screen.getByLabelText("Loading channels");
  expect(expandedLoader.tagName).toBe("DIV");
  expect(expandedLoader).toHaveClass("motion-safe:animate-pulse");
  resolveFetch(
    Response.json({
      data: { global_enabled: true, module_enabled: true, channels: [] },
    }),
  );
  expect(
    await screen.findByText(/No active destination matches/i),
  ).toBeVisible();
});
