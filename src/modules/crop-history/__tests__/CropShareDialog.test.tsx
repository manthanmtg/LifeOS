import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CropShareButton } from "../components/CropShareDialog";
afterEach(() => vi.unstubAllGlobals());
it("creates links after notes confirmation, offers manual copy, and restores focus", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: { share: null } }))
    .mockResolvedValueOnce(
      Response.json({
        data: {
          share: {
            revision: "a",
            includeNotes: true,
            status: "active",
            easyReadPath: "/example/easy",
            spreadsheetPath: "/example",
          },
        },
      }),
    );
  vi.stubGlobal("fetch", fetch);
  render(
    <CropShareButton
      crops={[
        {
          id: "c",
          name: "Coffee",
          scheduleType: "yearly",
          sourceFields: [],
          summaryFields: [],
          calculatedFields: [],
        },
      ]}
      hasRecords
      blocked={false}
    />,
  );
  const trigger = screen.getByRole("button", { name: "Share read-only links" });
  fireEvent.click(trigger);
  const notes = await screen.findByLabelText("Include notes");
  expect(notes).not.toBeChecked();
  expect(screen.getByText("all current and future crops")).toBeVisible();
  fireEvent.click(notes);
  fireEvent.click(screen.getByText("Create links"));
  expect(fetch).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Share notes"));
  fireEvent.click(await screen.findByText("Copy Easy Read link"));
  expect(
    screen.getByRole("button", { name: "Save sharing settings" }),
  ).toBeDisabled();
  expect(await screen.findByLabelText("Select and copy this link")).toHaveValue(
    window.location.origin + "/example/easy",
  );
  expect(
    screen.getAllByText("Open preview").map((a) => a.getAttribute("href")),
  ).toEqual(["/example/easy", "/example"]);
  fireEvent.click(screen.getByText("Remove both links"));
  expect(screen.getByText(/Previously sent/)).toBeVisible();
  fireEvent.click(screen.getByText("Cancel"));
  fireEvent.click(screen.getByLabelText("Close sharing"));
  await waitFor(() => expect(trigger).toHaveFocus());
});
