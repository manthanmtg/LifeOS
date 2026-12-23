import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { uploadPartBytes, uploadPartChars } from "@/lib/insurance/documents";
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

it("uploads large files in order and only publishes the completed policy", async () => {
  const change = setup(),
    total = uploadPartBytes + 1;
  const requests: unknown[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    const { input } = JSON.parse(String(init.body));
    requests.push({
      chunk: input.chunk,
      chars: input.data.length,
      filename: input.filename,
      version: new Headers(init.headers).get("If-Match"),
    });
    if (requests.length === 1)
      return Response.json(
        {
          success: true,
          data: { uploadId: "transfer", nextOffset: uploadPartBytes },
        },
        { status: 202 },
      );
    return Response.json({
      success: true,
      data: { ...item, version: "final" },
    });
  });
  fireEvent.change(
    screen.getByLabelText("Upload documents", { selector: "input" }),
    { target: { files: [new File([new Uint8Array(total)], "scan.pdf")] } },
  );
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
  expect(change).toHaveBeenCalledWith({ ...item, version: "final" });
  expect(requests).toEqual([
    {
      filename: "scan.pdf",
      version: "initial",
      chars: uploadPartChars,
      chunk: { offset: 0, total },
    },
    {
      filename: "scan.pdf",
      version: "initial",
      chars: 4,
      chunk: { offset: uploadPartBytes, total, uploadId: "transfer" },
    },
  ]);
});

it("accepts 10 MiB, reads one slice at a time and rejects larger files locally", async () => {
  const change = setup(),
    size = 10 * 1024 * 1024;
  const input = screen.getByLabelText("Upload documents", {
    selector: "input",
  });
  const send = vi.fn(async (_: string, init: RequestInit) => {
    const { input: part } = JSON.parse(String(init.body));
    const nextOffset = part.chunk.offset + uploadPartBytes;
    if (nextOffset < size)
      return Response.json(
        { success: true, data: { uploadId: "transfer", nextOffset } },
        { status: 202 },
      );
    return Response.json({
      success: true,
      data: { ...item, version: "final" },
    });
  });
  vi.stubGlobal("fetch", send);
  const file = new File([new Uint8Array(size)], "scan.pdf");
  const slice = vi.spyOn(file, "slice");
  fireEvent.change(input, {
    target: { files: [new File([file, "x"], "large.pdf")] },
  });
  expect(screen.getByRole("alert")).toHaveTextContent("10 MiB");
  expect(send).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() => expect(change).toHaveBeenCalledTimes(1), {
    timeout: 5000,
  });
  expect(slice).toHaveBeenCalledTimes(27);
  expect(slice).toHaveBeenLastCalledWith(26 * uploadPartBytes, size);
  expect(send).toHaveBeenCalledTimes(27);
});
