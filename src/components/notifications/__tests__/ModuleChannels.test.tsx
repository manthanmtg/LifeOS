import { fireEvent, render, screen } from "@testing-library/react";
import { it, vi, expect, afterEach } from "vitest";
import { ModuleChannels } from "../ModuleChannels";
afterEach(() => {
  vi.unstubAllGlobals();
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
