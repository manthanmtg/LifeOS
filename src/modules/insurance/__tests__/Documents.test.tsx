import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PolicySchema } from "@/lib/insurance/model";
import { Documents } from "../Documents";

const item = {
  _id: "1",
  version: "initial",
  payload: PolicySchema.parse({
    name: "Family",
    insurer: "Example",
    category: "Life",
    document: "https://example.org/",
    documentCategories: ["Certificates"],
  }),
};
function setup() {
  const onChange = vi.fn();
  render(
    <Documents
      item={item}
      busy={false}
      dirty={{ current: false }}
      setBusy={vi.fn()}
      onBack={vi.fn()}
      onChange={onChange}
    />,
  );
  return onChange;
}
afterEach(() => vi.unstubAllGlobals());
it("keeps legacy links searchable across categories and protects permanent categories", () => {
  setup();
  expect(screen.queryByRole("button", { name: "Delete category" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Certificates/ }));
  expect(screen.getByRole("button", { name: "Delete category" })).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "policy" },
  });
  expect(screen.getByRole("link").getAttribute("href")).toBe(
    "https://example.org/",
  );
});
it("chains versions when uploading multiple files to a custom category", async () => {
  const change = setup();
  let revision = 0;
  const requests: {
    action: string;
    input: { category: string; filename: string };
    version: string;
  }[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    requests.push({
      ...JSON.parse(String(init.body)),
      version: new Headers(init.headers).get("If-Match"),
    });
    return Response.json({
      success: true,
      data: { ...item, version: "v" + ++revision },
    });
  });
  fireEvent.click(screen.getByRole("button", { name: /Certificates/ }));
  fireEvent.change(
    screen.getByLabelText("Upload documents", { selector: "input" }),
    { target: { files: [new File(["a"], "a.pdf"), new File(["b"], "b.pdf")] } },
  );
  await waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  expect(requests).toMatchObject([
    {
      action: "upload-document",
      version: "initial",
      input: { category: "Certificates", filename: "a.pdf" },
    },
    { version: "v1", input: { category: "Certificates", filename: "b.pdf" } },
  ]);
});
