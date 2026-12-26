import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { Editor } from "../Editor";
import { Cover } from "../ui";
import { TripSchema } from "../model";
import { coverImageUrl } from "../cover-image";

const page =
  "https://unsplash.com/photos/mountain-lake-yZmHFF-g-W0?utm_source=share";
const custom = "https://photos.example.com/media/42?signature=abc%2B1&size=800";
const direct =
  "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=1200&q=85";
const trip = TripSchema.parse({
  title: "Lakes",
  destination: "Italy",
  cover: "coast",
  start: "2027-03-20",
  end: "2027-03-22",
  entries: [],
  companions: "",
  notes: "",
  budget: 0,
  currency: "INR",
});
describe("Trip cover photos", () => {
  it("keeps presets and accepts direct links and shared photo pages", () => {
    expect(coverImageUrl(direct)).toBe(direct);
    expect(coverImageUrl(page)).toBe(
      "https://unsplash.com/photos/yZmHFF-g-W0/download?w=1600",
    );
    expect(coverImageUrl("https://unsplash.com/photos/yZmHFF-g-W0")).toBe(
      coverImageUrl(page),
    );
    for (const cover of ["alpine", direct, page])
      expect(TripSchema.parse({ ...trip, cover }).cover).toBe(cover);
  });
  it.each([
    "data:image/svg+xml,test",
    "file:///tmp/photo.jpg",
    "https://images.unsplash.com@other.com/photo-123",
    "https://user@images.unsplash.com/photo-123",
    "https://unsplash.com/s/photos/beach",
    "//example.com/photo.jpg",
    "javascript:alert(1)",
    "https://",
  ])("rejects unsupported covers (%s)", (cover) => {
    expect(coverImageUrl(cover)).toBeNull();
    expect(TripSchema.safeParse({ ...trip, cover }).success).toBe(false);
  });
  it.each([
    custom,
    "http://localhost:8080/image.jpg",
    "https://images.example.org/pic.webp",
    "https://images.unsplash.com:8443/photo-123",
    "https://example.com/photo-123",
  ])("preserves direct image links from any host (%s)", (cover) => {
    expect(coverImageUrl(cover)).toBe(cover);
    expect(TripSchema.parse({ ...trip, cover }).cover).toBe(cover);
  });
  function renderEditor(cover: string) {
    const submit = vi.fn();
    const props = {
      editor: { kind: "Trip" as const },
      onChange: vi.fn(),
      close: vi.fn(),
      submit,
      busy: false,
      error: "",
    };
    render(<Editor {...props} trip={{ ...trip, cover }} />);
    return submit;
  }
  it("validates the URL and previews the image before saving", async () => {
    const submit = renderEditor("coast");
    fireEvent.click(screen.getByText("Image URL"));
    const field = screen.getByLabelText("Cover image URL");
    fireEvent.change(field, { target: { value: "javascript:alert(1)" } });
    expect(field).toBeInvalid();
    expect(screen.queryByAltText("Trip cover preview")).toBeNull();
    fireEvent.change(field, { target: { value: custom } });
    const preview = screen.getByAltText("Trip cover preview");
    expect(preview).toHaveAttribute("src", custom);
    expect(screen.getByLabelText("Loading cover preview")).toBeInTheDocument();
    fireEvent.load(preview);
    await waitFor(() =>
      expect(screen.queryByLabelText("Loading cover preview")).toBeNull(),
    );
    fireEvent.click(screen.getByText("Save"));
    expect(submit).toHaveBeenCalledWith({ ...trip, cover: custom });
  });
  it("restores the saved URL and replaces it on preset selection", () => {
    const submit = renderEditor(custom);
    expect(screen.getByLabelText("Cover image URL")).toHaveValue(custom);
    fireEvent.click(screen.getByText("Built-in covers"));
    fireEvent.click(screen.getByLabelText("City"));
    fireEvent.click(screen.getByText("Save"));
    expect(submit).toHaveBeenLastCalledWith({ ...trip, cover: "tokyo" });
  });
  it("falls back to the lake image if the photo cannot be loaded", () => {
    const { container } = render(<Cover cover={custom} />);
    const image = container.querySelector("img")!;
    expect(image).toHaveAttribute("src", custom);
    expect(image).not.toHaveAttribute("srcset");
    expect(image).toHaveAttribute("referrerpolicy", "no-referrer");
    fireEvent.error(image);
    expect(decodeURIComponent(container.querySelector("img")!.src)).toContain(
      "/trips/alpine.webp",
    );
  });
});
