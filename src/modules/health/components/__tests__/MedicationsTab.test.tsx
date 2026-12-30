import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MedicationsTab from "../MedicationsTab";
import type { HealthPayload, Medication } from "../types";

function makePayload(medications: Medication[]): HealthPayload {
  return {
    name: "Alex",
    type: "self",
    blood_group: "O+",
    allergies: [],
    conditions: [],
    medications,
    vaccinations: [],
    visits: [],
    lab_results: [],
    measurements: [],
    documents: [],
    tags: [],
  };
}

describe("MedicationsTab", () => {
  it("renders empty state and triggers add action", () => {
    const onAdd = vi.fn();

    render(
      <MedicationsTab
        payload={makePayload([])}
        onAdd={onAdd}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        renderModal={null}
      />,
    );

    expect(screen.getByText("0 medications")).toBeInTheDocument();
    expect(screen.getByText("No medications tracked")).toBeInTheDocument();

    const addButton = screen.getByRole("button", { name: "Add" });
    expect(addButton).toHaveAttribute("type", "button");
    fireEvent.click(addButton);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("sorts active medications first and exposes labeled, focus-visible edit/delete actions", () => {
    const discontinued: Medication = {
      id: "med-discontinued",
      name: "Old Med",
      status: "discontinued",
    };
    const active: Medication = {
      id: "med-active",
      name: "Vitamin D",
      dosage: "1000 IU",
      prescribed_by: "Dr. Patel",
      status: "active",
    };
    const onEdit = vi.fn();
    const onDelete = vi.fn();

    render(
      <MedicationsTab
        payload={makePayload([discontinued, active])}
        onAdd={vi.fn()}
        onEdit={onEdit}
        onDelete={onDelete}
        renderModal={null}
      />,
    );

    const names = screen
      .getAllByText(/Vitamin D|Old Med/)
      .map((el) => el.textContent);
    expect(names).toEqual(["Vitamin D", "Old Med"]);

    const editButton = screen.getByRole("button", { name: "Edit Vitamin D" });
    const deleteButton = screen.getByRole("button", {
      name: "Delete Vitamin D",
    });
    expect(editButton).toHaveAttribute("type", "button");
    expect(deleteButton).toHaveAttribute("type", "button");
    expect(editButton.parentElement).toHaveClass(
      "md:group-focus-within:opacity-100",
    );

    fireEvent.click(editButton);
    expect(onEdit).toHaveBeenCalledWith(active);

    fireEvent.click(deleteButton);
    expect(onDelete).toHaveBeenCalledWith("med-active");
  });
});
