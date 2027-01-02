import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PlacesAdmin from "../AdminView";
import { PlaceSchema } from "../model";
vi.unmock("framer-motion");
afterEach(() => {
  vi.unstubAllGlobals();
});

it("moves a saved restaurant into visit history and favourites only after saving", async () => {
  const entry = {
    _id: "one",
    payload: PlaceSchema.parse({
      name: "Garden Kitchen",
      category: "restaurants",
      priority: true,
    }),
    version: "first",
    created_at: "2026-02-01",
  };
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: [entry] }))
    .mockResolvedValueOnce(
      Response.json({ error: "Try again" }, { status: 500 }),
    )
    .mockResolvedValueOnce(Response.json({ data: { version: "second" } }));
  vi.stubGlobal("fetch", fetcher);
  render(<PlacesAdmin />);
  fireEvent.click(await screen.findByRole("button", { name: "Log visit" }));
  const logDialog = screen.getByRole("dialog", { name: "Log visit" });
  const ratingGroup = within(logDialog).getByRole("group", { name: "Rating" });
  fireEvent.click(screen.getByRole("button", { name: "Favourite" }));
  fireEvent.click(within(ratingGroup).getByRole("button", { name: "5 stars" }));
  fireEvent.change(screen.getByLabelText("Visit note"), {
    target: { value: "Great dosa" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save visit" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
  expect(screen.getByLabelText("Visit note")).toHaveValue("Great dosa");
  fireEvent.click(screen.getByRole("button", { name: "Save visit" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const [url, request] = fetcher.mock.calls[2];
  expect(url).toBe("/api/content/one");
  expect(request.headers["If-Match"]).toBe("first");
  expect(JSON.parse(request.body)).toMatchObject({
    is_public: false,
    payload: {
      rating: 5,
      priority: false,
      favourite: true,
      visits: [{ note: "Great dosa" }],
    },
  });
  expect(screen.getByRole("button", { name: /Visited 1/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  fireEvent.click(screen.getByRole("button", { name: /Favourites 1/ }));
  expect(screen.getByText("Garden Kitchen")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /To explore 0/ }));
  expect(screen.queryByText("Garden Kitchen")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Favourites 1/ }));
  const filtersButton = screen.getByRole("button", { name: "Filters" });
  const filtersPanelId = filtersButton.getAttribute("aria-controls");
  expect(filtersPanelId).toBeTruthy();
  fireEvent.click(filtersButton);
  expect(filtersButton).toHaveAttribute("aria-expanded", "true");
  expect(document.getElementById(filtersPanelId!)).toBeVisible();
  expect(
    screen.getByRole("region", { name: "Restaurants 1" }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("All categories"), {
    target: { value: "restaurants" },
  });
  expect(
    screen.getByRole("button", { name: "Filters (1 active)" }),
  ).toBeInTheDocument();
}, 20000);

it("lets users retry a failed initial load and add a place in the selected category", async () => {
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(Response.json({ data: [] }));
  vi.stubGlobal("fetch", fetcher);
  render(<PlacesAdmin />);
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(
    await screen.findByRole("region", { name: "Where do you want to go?" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Outdoors" }));
  const addDialog = screen.getByRole("dialog", { name: "Add place" });
  expect(
    within(addDialog).getByRole("group", { name: "Place status" }),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Category")).toHaveValue("nature");
  expect(screen.getByLabelText("Map link")).toHaveAccessibleDescription(
    "Leave blank to search Google Maps by name and location.",
  );
}, 20000);
