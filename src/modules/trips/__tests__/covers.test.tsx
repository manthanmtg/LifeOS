import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { Editor } from "../Editor";
import { Cover } from "../ui";
import { TripSchema } from "../model";
import { unsplashImage } from "../unsplash";

const page =
  "https://unsplash.com/photos/mountain-lake-yZmHFF-g-W0?utm_source=share";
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
    expect(unsplashImage(direct)).toBe(direct);
    expect(unsplashImage(page)).toBe(
      "https://unsplash.com/photos/yZmHFF-g-W0/download?w=1600",
    );
    expect(unsplashImage("https://unsplash.com/photos/yZmHFF-g-W0")).toBe(
      unsplashImage(page),
    );
    for (const cover of ["alpine", direct, page])
      expect(TripSchema.parse({ ...trip, cover }).cover).toBe(cover);
  });
  it.each([
    "http://images.unsplash.com/photo-123",
    "https://images.unsplash.com.example.com/photo-123",
    "https://images.unsplash.com@other.com/photo-123",
    "https://user@images.unsplash.com/photo-123",
    "https://unsplash.com/s/photos/beach",
    "https://images.unsplash.com:8443/photo-123",
    "javascript:alert(1)",
    "https://example.com/photo-123",
  ])("rejects unsupported covers (%s)", (cover) => {
    expect(unsplashImage(cover)).toBeNull();
    expect(TripSchema.safeParse({ ...trip, cover }).success).toBe(false);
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
  it("validates the URL and previews the image before saving", () => {
    const submit = renderEditor("coast");
    fireEvent.click(screen.getByText("Unsplash URL"));
    const field = screen.getByLabelText("Unsplash photo URL");
    fireEvent.change(field, { target: { value: "https://example.com/other" } });
    expect(field).toBeInvalid();
    expect(screen.queryByAltText("Unsplash cover preview")).toBeNull();
    fireEvent.change(field, { target: { value: direct } });
    expect(screen.getByAltText("Unsplash cover preview")).toHaveAttribute(
      "src",
      direct,
    );
    fireEvent.click(screen.getByText("Save"));
    expect(submit).toHaveBeenCalledWith({ ...trip, cover: direct });
  });
  it("restores the saved URL and replaces it on preset selection", () => {
    const submit = renderEditor(direct);
    expect(screen.getByLabelText("Unsplash photo URL")).toHaveValue(direct);
    fireEvent.click(screen.getByText("Built-in covers"));
    fireEvent.click(screen.getByLabelText("City"));
    fireEvent.click(screen.getByText("Save"));
    expect(submit).toHaveBeenLastCalledWith({ ...trip, cover: "tokyo" });
  });
  it("falls back to the lake image if the photo cannot be loaded", () => {
    const { container } = render(<Cover cover={direct} />);
    const image = container.querySelector("img")!;
    expect(image).toHaveAttribute("referrerpolicy", "no-referrer");
    fireEvent.error(image);
    expect(decodeURIComponent(container.querySelector("img")!.src)).toContain(
      "/trips/alpine.webp",
    );
  });
});
