import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ConnectReader from "../connect/page";

afterEach(() => vi.unstubAllGlobals());

const path = "/shared/crop-history/" + "a".repeat(43);
it("only reconnects to recognized report paths on this origin", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetch);
  render(<ConnectReader />);
  const input = await screen.findByLabelText("Share link");
  const submit = (value: string) => {
    fireEvent.change(input, { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Open report" }));
  };
  expect(fetch).toHaveBeenCalledWith(
    "/shared/crop-history/open",
    expect.objectContaining({ method: "HEAD", cache: "no-store" }),
  );
  for (const value of [
    "https://other.example" + path + "/easy",
    window.location.origin + path + "/remember",
    window.location.origin + "/admin",
  ]) {
    submit(value);
    expect(screen.getByRole("alert")).toHaveTextContent("from this site");
  }
  expect(fetch).toHaveBeenCalledTimes(1);
  submit(window.location.origin + path + "/easy?season=2025-26");
  await screen.findByText(/This link is unavailable/);
  expect(fetch).toHaveBeenLastCalledWith(
    path + "/remember",
    expect.objectContaining({
      method: "HEAD",
      redirect: "error",
      headers: { "X-Reader-View": "easy", "X-Reader-Installed": "1" },
    }),
  );
  expect(screen.getByRole("button", { name: "Open report" })).toBeEnabled();
});
