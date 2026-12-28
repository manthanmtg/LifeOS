import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationSettingsTab } from "../NotificationSettingsTab";

const overview = {
  settings: {
    enabled: false,
    timezone: "UTC",
    deliveryHour: 9,
    catchUpHours: 36,
  },
  encryption_ready: false,
  channels: [],
  sources: [
    {
      module_type: "recurring_expense",
      label: "Recurring Expenses",
      eligible_count: 12,
      explicit_count: 3,
      inherited_count: 9,
    },
  ],
  delivery_counts: { sent: 0, failed: 0, dead_letter: 0 },
  recent_deliveries: [],
};

const response = (data: unknown, ok = true, status = 200) =>
  ({
    ok,
    status,
    json: () => Promise.resolve(data),
  }) as Response;

describe("NotificationSettingsTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue(response({ data: overview }));
  });

  it("shows a motion-safe loading skeleton while fetching settings", async () => {
    let resolveOverview!: (value: Response) => void;
    vi.mocked(global.fetch).mockImplementationOnce(
      () => new Promise<Response>((resolve) => (resolveOverview = resolve)),
    );

    render(<NotificationSettingsTab />);

    const skeleton = screen.getByRole("status", {
      name: "Loading notification settings",
    });
    expect(skeleton).toBeVisible();
    expect(skeleton).toHaveClass("motion-safe:animate-pulse");
    expect(skeleton).not.toHaveClass("animate-pulse");

    resolveOverview(response({ data: overview }));
    expect(
      await screen.findByText(/NOTIFICATION_ENCRYPTION_KEY/i),
    ).toBeVisible();
    expect(
      screen.queryByRole("status", { name: "Loading notification settings" }),
    ).not.toBeInTheDocument();
  });

  it("saves minute precision, the catch-up limit and overnight quiet hours together", async () => {
    render(<NotificationSettingsTab />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Edit schedule/ }),
    );
    fireEvent.change(screen.getByLabelText("Daily time"), {
      target: { value: "17:25" },
    });
    fireEvent.change(screen.getByLabelText(/Catch-up/), {
      target: { value: "4" },
    });
    fireEvent.click(screen.getByLabelText("Quiet hours"));
    fireEvent.click(screen.getByRole("button", { name: "Save schedule" }));
    await screen.findByText("Schedule saved.");
    const put = vi
      .mocked(global.fetch)
      .mock.calls.find(([url]) => url === "/api/notifications/settings");
    expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({
      deliveryHour: 17,
      deliveryMinute: 25,
      catchUpHours: 4,
      quietHours: { start: "22:00", end: "07:00" },
    });
  });

  it("shows encryption guidance and recurring activation preview", async () => {
    render(<NotificationSettingsTab />);

    expect(
      await screen.findByText(/NOTIFICATION_ENCRYPTION_KEY/i),
    ).toBeVisible();
    expect(screen.getByText(/9 inherited/i)).toBeVisible();
  });

  it("explains that global delivery overrides enabled channels", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      response({
        data: {
          ...overview,
          encryption_ready: true,
          channels: [
            { id: "foo", name: "Personal", enabled: true, config: {} },
          ],
        },
      }),
    );
    render(<NotificationSettingsTab />);
    expect(await screen.findByText(/Global delivery is off/)).toHaveTextContent(
      /No reminders will be sent/,
    );
  });

  it("sets up persisted encryption from the warning state", async () => {
    vi.mocked(global.fetch)
      .mockResolvedValueOnce(response({ data: overview }))
      .mockResolvedValueOnce(
        response({
          data: {
            encryption_ready: true,
            generated: true,
            source: "database",
          },
        }),
      )
      .mockResolvedValueOnce(
        response({ data: { ...overview, encryption_ready: true } }),
      );

    render(<NotificationSettingsTab />);

    fireEvent.click(
      await screen.findByRole("button", { name: /set up encryption/i }),
    );

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/notifications/encryption-key",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(await screen.findByLabelText(/connection name/i)).toBeEnabled();
  });

  it("connects Telegram and clears the token field after success", async () => {
    vi.mocked(global.fetch)
      .mockResolvedValueOnce(
        response({ data: { ...overview, encryption_ready: true } }),
      )
      .mockResolvedValueOnce(
        response({
          data: {
            id: "channel-id",
            adapter_type: "telegram",
            name: "Personal",
            enabled: true,
            config: {
              bot_username: "lifeos_bot",
              destination_label: "Chat ****7890",
              chat_id_hint: "****7890",
            },
            has_credentials: true,
            last_tested_at: "2026-07-31T00:00:00.000Z",
            last_test_status: "success",
            created_at: "2026-07-31T00:00:00.000Z",
            updated_at: "2026-07-31T00:00:00.000Z",
          },
        }),
      )
      .mockResolvedValueOnce(
        response({
          data: {
            ...overview,
            encryption_ready: true,
            channels: [
              {
                id: "channel-id",
                adapter_type: "telegram",
                name: "Personal",
                enabled: true,
                config: {
                  bot_username: "lifeos_bot",
                  destination_label: "Chat ****7890",
                  chat_id_hint: "****7890",
                },
                has_credentials: true,
                last_tested_at: "2026-07-31T00:00:00.000Z",
                last_test_status: "success",
                created_at: "2026-07-31T00:00:00.000Z",
                updated_at: "2026-07-31T00:00:00.000Z",
              },
            ],
          },
        }),
      );

    render(<NotificationSettingsTab />);

    fireEvent.change(await screen.findByLabelText(/connection name/i), {
      target: { value: "Personal" },
    });
    const token = screen.getByLabelText(/bot token/i);
    fireEvent.change(token, { target: { value: "123456:secret" } });
    fireEvent.change(screen.getByLabelText(/chat id/i), {
      target: { value: "-1001234567890" },
    });
    fireEvent.click(screen.getByRole("button", { name: /connect telegram/i }));

    await waitFor(() => expect(token).toHaveValue(""));
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/notifications/channels",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("previews while paused without offering to dispatch", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ data: overview }))
      .mockResolvedValueOnce(
        response({
          data: {
            total: 1,
            skipped: 0,
            failed_sources: [],
            items: [
              {
                module_type: "recurring_expense",
                title: "Rent renews today",
                channel: "Personal",
                scheduled_date: "2026-07-31",
                status: "ready",
              },
            ],
          },
        }),
      );
    render(<NotificationSettingsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Preview due" }));
    expect(await screen.findByText("Rent renews today")).toBeVisible();
    expect(screen.queryByRole("button", { name: /Send due now/ })).toBeNull();
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/notifications/preview",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("saves a module pause without changing global delivery or schedule", async () => {
    render(<NotificationSettingsTab />);
    fireEvent.click(
      await screen.findByRole("switch", { name: /Allow Recurring expenses/ }),
    );
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/notifications/settings",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({
            routes: { recurring_expense: { enabled: false } },
          }),
        }),
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "routing saved",
    );
  });

  it("keeps channel removal reversible until confirmation and reports failures", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        response({
          data: {
            ...overview,
            encryption_ready: true,
            channels: [
              {
                id: "channel",
                adapter_type: "discord",
                name: "Home",
                config: {},
                enabled: false,
              },
            ],
          },
        }),
      )
      .mockResolvedValueOnce(
        response({ error: "Cannot remove channel" }, false, 500),
      );
    render(<NotificationSettingsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Remove Home" }));
    expect(fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Remove channel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Cannot remove channel",
    );
    expect(screen.getByText("Home")).toBeVisible();
  });
});
