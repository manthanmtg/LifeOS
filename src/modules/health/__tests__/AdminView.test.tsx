import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";

// Mock react-easy-crop (used by ImageCropper, not installed in test env)
vi.mock("react-easy-crop", () => ({
  default: () => React.createElement("div", { "data-testid": "mock-cropper" }),
}));

// Mock react-pdf (used by PdfThumbnail, not installed in test env)
vi.mock("react-pdf", () => ({
  Document: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("div", {}, children),
  Page: () => React.createElement("div"),
  pdfjs: { GlobalWorkerOptions: {} },
}));

import { emptyPayload } from "../components/helpers";
import HealthAdminView from "../AdminView";

describe("HealthAdminView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/api/content")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
    // Mock crypto.randomUUID
    vi.stubGlobal("crypto", { randomUUID: () => "test-uuid" });
  });

  it("renders the Health view header", async () => {
    render(<HealthAdminView />);
    await waitFor(
      () => {
        expect(screen.queryByText(/Loading/i)).toBeNull();
      },
      { timeout: 3000 },
    );
    expect(screen.getByRole("heading", { name: /Health/i })).toBeDefined();
  });

  it("shows empty state when no profiles exist", async () => {
    render(<HealthAdminView />);
    await waitFor(
      () => {
        expect(screen.getByText(/No health profiles yet/i)).toBeDefined();
      },
      { timeout: 3000 },
    );
  });

  it("shows Add Profile button", async () => {
    render(<HealthAdminView />);
    await waitFor(
      () => {
        expect(screen.getByText(/Add.*Profile/i)).toBeDefined();
      },
      { timeout: 3000 },
    );
  });

  it("groups profiles, labels vaccination counts and clears a combined search and filter", async () => {
    const data = [
      { _id: "1", payload: { ...emptyPayload(), name: "Sam" } },
      {
        _id: "2",
        payload: {
          ...emptyPayload(),
          name: "Milo",
          type: "pet",
          relation: "Pet",
          vaccinations: [
            { id: "v", name: "Example", date_administered: "2025-01-01" },
          ],
        },
      },
    ];
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ data }));
    render(<HealthAdminView />);
    expect(
      await screen.findByRole("region", { name: "My family" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Pets" })).toBeInTheDocument();
    expect(screen.getByText("1 vaccination")).toBeInTheDocument();
    expect(screen.queryByText("Pet")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Filter health profiles" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Pets · 1" }));
    expect(screen.queryByText("Sam")).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Sam" },
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Clear filters" }),
    );
    expect(
      await screen.findByRole("button", { name: "Open Milo" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open Sam" }),
    ).toBeInTheDocument();
  });

  it("orders care across profiles and opens the matching refill", async () => {
    const date = (days: number) =>
      new Date(Date.now() + days * 86400000).toISOString();
    const data = [
      {
        _id: "1",
        payload: {
          ...emptyPayload(),
          name: "Sam",
          vaccinations: [
            {
              id: "v",
              name: "Example",
              date_administered: date(-365),
              next_due: date(12),
            },
          ],
        },
      },
      {
        _id: "2",
        payload: {
          ...emptyPayload(),
          name: "Robin",
          medications: [
            { id: "a", name: "Later", status: "active", refill_date: date(40) },
            {
              id: "b",
              name: "Earlier",
              status: "active",
              refill_date: date(-2),
            },
          ],
        },
      },
    ];
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ data }));
    render(<HealthAdminView />);
    const panel = await screen.findByRole("region", { name: "Upcoming care" });
    const reminders = within(panel).getAllByRole("button");
    expect(reminders).toHaveLength(2);
    expect(reminders[0]).toHaveTextContent("Earlier refill");
    expect(reminders[1]).toHaveTextContent("Example vaccination");
    fireEvent.click(reminders[0]);
    const dialog = await screen.findByRole("dialog", {
      name: "Edit Medication",
    });
    expect(within(dialog).getByDisplayValue("Earlier")).toBeInTheDocument();
  });

  it.each(["Vaccination", "Medication", "Visit"])(
    "opens Add %s for the chosen profile",
    async (kind) => {
      const data = [
        { _id: "1", payload: { ...emptyPayload(), name: "Milo", type: "pet" } },
      ];
      vi.mocked(fetch).mockResolvedValueOnce(Response.json({ data }));
      render(<HealthAdminView />);
      const trigger = await screen.findByRole("button", {
        name: "Quick actions for Milo",
      });
      fireEvent.click(trigger);
      fireEvent.click(
        screen.getByRole("button", { name: `Add ${kind.toLowerCase()}` }),
      );
      expect(
        await screen.findByRole("dialog", { name: `Add ${kind}` }),
      ).toBeInTheDocument();
    },
  );

  it("shows a private thumbnail and retains its bytes when editing a compact profile", async () => {
    const profile = {
      _id: "profile-1",
      updated_at: "v1",
      payload: {
        ...emptyPayload(),
        name: "Sam",
        profile_pic: { content_type: "image/png" },
      },
    };
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ data: [profile] }))
      .mockResolvedValueOnce(Response.json({ success: true }))
      .mockResolvedValueOnce(Response.json({ data: [profile] }));
    const { container } = render(<HealthAdminView />);
    const open = await screen.findByRole("button", { name: "Open Sam" });
    expect(fetch).toHaveBeenCalledWith(
      "/api/content?module_type=health_profile&view=compact",
    );
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "/api/health/profile-1/photo?size=avatar&v=v1",
    );
    fireEvent.click(open);
    fireEvent.click(screen.getByRole("button", { name: "Profile actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.click(screen.getByRole("button", { name: /Update Profile/i }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    const init = vi.mocked(fetch).mock.calls[1][1];
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      keepProfilePhoto: true,
    });
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/content?module_type=health_profile&view=compact",
    );
  });
  it("saves only the pet cover position and keeps photo preview inside the profile", async () => {
    const profile = {
      _id: "pet-1",
      payload: {
        ...emptyPayload(),
        type: "pet",
        name: "Milo",
        profile_pic: { data: "aaaa", content_type: "image/png" },
      },
    };
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ data: [profile] }))
      .mockResolvedValueOnce(Response.json({}, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ success: true }));
    render(<HealthAdminView />);
    const menu = await screen.findByRole("button", {
      name: "Quick actions for Milo",
    });
    expect(
      screen.queryByRole("button", { name: "Preview photo of Milo" }),
    ).toBeNull();
    const edit = () => {
      fireEvent.click(menu);
      fireEvent.click(screen.getByRole("button", { name: "Reposition cover" }));
      return screen.getByRole("slider", { name: "Cover position" });
    };
    const slider = edit();
    expect(slider).toHaveValue("50");
    fireEvent.change(slider, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText(/couldn’t save the cover position/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/content/pet-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ payload: { cover_position: 0 } }),
      }),
    );
    expect(edit()).toHaveValue("0");
    fireEvent.click(screen.getByRole("button", { name: "Center" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(edit()).toHaveValue("0");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Milo" }));
    expect(
      screen.getByRole("button", { name: "Preview photo of Milo" }),
    ).toBeInTheDocument();
  });

  it("prioritizes the next follow-up and opens the exact history entry on a pet profile", async () => {
    const profile = {
      _id: "pet",
      payload: {
        ...emptyPayload(),
        type: "pet",
        name: "Milo",
        measurements: [
          { id: "m", date: "2024-05-01", weight_kg: 12, height_cm: 35 },
        ],
        vaccinations: [
          { id: "old", name: "Earlier", date_administered: "2025-01-01" },
          {
            id: "new",
            name: "Recent",
            date_administered: "2025-03-01",
            next_due: "2099-03-01",
          },
        ],
      },
    };
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ data: [profile] }));
    render(<HealthAdminView />);
    fireEvent.click(await screen.findByRole("button", { name: "Open Milo" }));
    expect(
      screen.getByRole("button", { name: /Next follow-up/ }),
    ).toHaveTextContent("Recent");
    expect(screen.queryByText("BMI")).toBeNull();
    expect(screen.getByText("12 kg", { selector: "dd" })).toBeInTheDocument();
    const history = within(
      screen.getByRole("region", { name: "Record history" }),
    ).getAllByRole("button");
    expect(history[0]).toHaveTextContent("Recent");
    expect(history[1]).toHaveTextContent("Earlier");
    fireEvent.click(history[1]);
    expect(
      within(
        await screen.findByRole("dialog", { name: "Edit Vaccination" }),
      ).getByDisplayValue("Earlier"),
    ).toBeInTheDocument();
  });

  it("offers first record creation without empty metric panels", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({
        data: [{ _id: "1", payload: { ...emptyPayload(), name: "Sam" } }],
      }),
    );
    render(<HealthAdminView />);
    fireEvent.click(await screen.findByRole("button", { name: "Open Sam" }));
    expect(screen.queryByText("Profile details")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add record" }));
    fireEvent.click(screen.getByRole("button", { name: "Condition" }));
    expect(
      await screen.findByRole("dialog", { name: "Add Condition" }),
    ).toBeInTheDocument();
  });

  it("keeps vaccination editors accessible to keyboard users", async () => {
    const profile = {
      _id: "profile-1",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      payload: {
        name: "Milo",
        type: "pet",
        blood_group: "unknown",
        allergies: [],
        conditions: [],
        medications: [],
        vaccinations: [],
        visits: [],
        lab_results: [],
        measurements: [],
        documents: [],
        tags: [],
      },
    };
    global.fetch = vi.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: [profile] }),
      }),
    );

    render(<HealthAdminView />);
    fireEvent.click(await screen.findByText("Milo"));
    fireEvent.click(await screen.findByRole("button", { name: "Vaccines" }));

    const opener = screen.getByRole("button", { name: /Add vaccine/i });
    opener.focus();
    fireEvent.click(opener);

    const dialog = await screen.findByRole("dialog", {
      name: "Add Vaccination",
    });
    const closeButton = screen.getByRole("button", {
      name: "Close Add Vaccination",
    });
    const cancelButton = screen.getByRole("button", { name: "Cancel" });
    const saveButton = screen.getByRole("button", { name: "Save" });

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(cancelButton).toHaveFocus();

    saveButton.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(closeButton).toHaveFocus();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a saving state and prevents a second vaccination save", async () => {
    const profile = {
      _id: "profile-1",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      payload: {
        name: "Milo",
        type: "pet",
        blood_group: "unknown",
        allergies: [],
        conditions: [],
        medications: [],
        vaccinations: [],
        visits: [],
        lab_results: [],
        measurements: [],
        documents: [],
        tags: [],
      },
    };
    global.fetch = vi
      .fn()
      .mockImplementation((url: string, init?: RequestInit) => {
        if (init?.method === "PATCH") {
          return new Promise(() => undefined);
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [profile] }),
        });
      });

    render(<HealthAdminView />);
    await screen.findByText("Milo");
    fireEvent.click(screen.getByText("Milo"));
    fireEvent.click(await screen.findByRole("button", { name: "Vaccines" }));
    fireEvent.click(screen.getByRole("button", { name: /Add vaccine/i }));
    fireEvent.change(screen.getByPlaceholderText("e.g., COVID-19 Booster"), {
      target: { value: "Rabies" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Saving..." })).toHaveProperty(
        "disabled",
        true,
      );
    });
    fireEvent.click(screen.getByRole("button", { name: "Saving..." }));
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("saves custom reminder days when the due date enables reminders implicitly", async () => {
    const profile = { _id: "1", payload: { ...emptyPayload(), name: "Milo" } };
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ data: [profile] }))
      .mockResolvedValueOnce(Response.json({ success: true }))
      .mockResolvedValueOnce(Response.json({ data: [profile] }));
    render(<HealthAdminView />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Quick actions for Milo" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add vaccination" }));
    fireEvent.change(
      await screen.findByPlaceholderText("e.g., COVID-19 Booster"),
      {
        target: { value: "Rabies" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "12m" }));
    expect(
      screen.getByRole("checkbox", { name: "Vaccine reminders" }),
    ).toBeChecked();
    const getDays = () => screen.getByLabelText(/days before due/i);
    fireEvent.change(getDays(), { target: { value: "14, " } });
    expect(getDays()).toHaveValue("14, ");
    fireEvent.change(getDays(), { target: { value: "14, 3651" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(getDays()).toBeInvalid();
    fireEvent.change(getDays(), { target: { value: "14, 3, 0, " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const write = vi
      .mocked(fetch)
      .mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(
      JSON.parse(String(write?.[1]?.body)).payload.vaccinations[0],
    ).toMatchObject({
      reminder_enabled: true,
      reminder_offsets_days: [14, 3, 0],
    });
  });

  it("saves a vaccination repeat without resending the profile picture", async () => {
    const profile = {
      _id: "profile-1",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      payload: {
        name: "Cookie",
        type: "pet",
        blood_group: "unknown",
        profile_pic: {
          data: "large-base64-profile-picture",
          content_type: "image/jpeg",
        },
        allergies: [],
        conditions: [],
        medications: [],
        vaccinations: [
          {
            id: "vaccination-1",
            name: "Rabies",
            date_administered: "2026-01-01T00:00:00.000Z",
            next_due: "2099-01-01T00:00:00.000Z",
            repeat_interval_months: 12,
          },
        ],
        visits: [],
        lab_results: [],
        measurements: [],
        documents: [],
        tags: [],
      },
    };
    global.fetch = vi
      .fn()
      .mockImplementation((url: string, init?: RequestInit) => {
        if (init?.method) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: { success: true } }),
          });
        }
        if (url === "/api/content/profile-1") {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: profile }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [profile] }),
        });
      });

    render(<HealthAdminView />);
    fireEvent.click(await screen.findByText("Cookie"));
    fireEvent.click(await screen.findByRole("button", { name: "Vaccines" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Mark repeat done/i, hidden: true }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(
        vi
          .mocked(global.fetch)
          .mock.calls.some(
            ([, init]) => init?.method === "PATCH" || init?.method === "PUT",
          ),
      ).toBe(true);
    });
    const writeCall = vi
      .mocked(global.fetch)
      .mock.calls.find(
        ([, init]) => init?.method === "PATCH" || init?.method === "PUT",
      );
    expect(writeCall?.[1]?.method).toBe("PATCH");
    const body = JSON.parse(String(writeCall?.[1]?.body));
    expect(Object.keys(body.payload)).toEqual(["vaccinations"]);
    expect(body.payload).not.toHaveProperty("profile_pic");
  });

  it("exposes accessible labels and button semantics for health attachments", async () => {
    const profile = {
      _id: "profile-1",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      payload: {
        ...emptyPayload(),
        name: "Sam",
        vaccinations: [
          {
            id: "vac-1",
            name: "Flu",
            date_administered: "2026-01-01T00:00:00.000Z",
            attachments: [
              {
                id: "vac-att-1",
                filename: "flu-card.pdf",
                content_type: "application/pdf",
                data: "AAAA",
                size: 1024,
                uploaded_at: "2026-01-01T00:00:00.000Z",
              },
            ],
          },
        ],
        documents: [
          {
            id: "doc-1",
            type: "other",
            title: "Lab Report",
            attachments: [
              {
                id: "doc-att-1",
                filename: "lab-report.pdf",
                content_type: "application/pdf",
                data: "AAAA",
                size: 2048,
                uploaded_at: "2026-01-01T00:00:00.000Z",
              },
            ],
          },
        ],
      },
    };
    global.fetch = vi.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: [profile] }),
      }),
    );

    render(<HealthAdminView />);
    fireEvent.click(await screen.findByText("Sam"));

    // Document attachment remove button + empty dropzone button
    fireEvent.click(await screen.findByRole("button", { name: "Documents" }));
    fireEvent.click(screen.getByRole("button", { name: /Edit/i }));
    const removeDocAtt = await screen.findByRole("button", {
      name: "Remove lab-report.pdf",
    });
    expect(removeDocAtt).toBeInTheDocument();
    fireEvent.click(removeDocAtt);
    expect(
      await screen.findByRole("button", { name: /No files attached/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // Vaccination attachment remove button
    fireEvent.click(await screen.findByRole("button", { name: "Vaccines" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Edit/i, hidden: true }),
    );
    expect(
      await screen.findByRole("button", { name: "Remove flu-card.pdf" }),
    ).toBeInTheDocument();
  });
});
