import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { PolicySchema } from "@/lib/insurance/model";
import InsuranceAdminView from "../AdminView";

const policies = [
  ["Life cover", "Mrs Rao", "Wife"],
  ["Endowment", "Rao A B", "Mother"],
].map(([name, person, relation], i) => ({
  _id: String(i + 1),
  version: "version-" + i,
  payload: PolicySchema.parse({
    name,
    insurer: "Sample",
    category: "Life",
    nominees: [{ name: person, relation, share: 100 }],
  }),
}));
const proto = HTMLDialogElement.prototype;
beforeEach(() => {
  Object.defineProperties(proto, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
        this.dispatchEvent(new Event("close"));
      },
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(proto, "showModal");
  Reflect.deleteProperty(proto, "close");
});

async function setup(items = policies) {
  const request = vi.fn().mockResolvedValueOnce(Response.json({ data: items }));
  vi.stubGlobal("fetch", request);
  render(<InsuranceAdminView />);
  fireEvent.click(await screen.findByRole("button", { name: "Nominees" }));
  return request;
}
function match() {
  fireEvent.click(screen.getByRole("button", { name: "Match names" }));
  const boxes = screen.getAllByRole("checkbox");
  fireEvent.click(boxes[0]);
  fireEvent.click(boxes[1]);
  fireEvent.change(screen.getByLabelText("Name on selected policies"), {
    target: { value: " A  B Rao " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Match names (2)" }));
}
it("groups confirmed spellings under one name with separate links, shares and relations", async () => {
  const request = await setup();
  expect(screen.getAllByRole("article")).toHaveLength(2);
  request.mockImplementation(async () =>
    Response.json({ data: { version: "updated" } }),
  );
  match();
  await screen.findByText(/2 policies matched/);
  expect(screen.getAllByRole("article")).toHaveLength(1);
  const card = within(screen.getByRole("article", { name: "A B Rao" }));
  expect(card.getAllByText("100%")).toHaveLength(2);
  expect(request).toHaveBeenCalledTimes(3);
  for (const [i, item] of policies.entries()) {
    const [url, opts] = request.mock.calls[i + 1];
    expect(url).toBe("/api/content/" + item._id);
    expect(opts.method).toBe("PUT");
    expect(opts.headers["If-Match"]).toBe(item.version);
    const { relation } = item.payload.nominees[0];
    expect(JSON.parse(opts.body).payload).toEqual({
      ...item.payload,
      nominees: [{ name: "A B Rao", share: 100, relation }],
    });
    fireEvent.click(card.getByText(relation));
    const details = within(screen.getByRole("dialog"));
    expect(
      details.getByRole("heading", { name: item.payload.name }),
    ).toBeInTheDocument();
    fireEvent.click(details.getByRole("button", { name: "Close" }));
  }
});
it("reports a partial save and leaves a stale policy unchanged", async () => {
  const request = await setup();
  request
    .mockResolvedValueOnce(Response.json({ data: { version: "updated" } }))
    .mockResolvedValueOnce(new Response(null, { status: 409 }));
  match();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "1 of 2 changes saved. This policy changed elsewhere",
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("article", { name: "A B Rao" })).toBeInTheDocument();
  expect(screen.getByRole("article", { name: "Rao A B" })).toBeInTheDocument();
});
it("prevents combining two allocations on one policy", async () => {
  const [first, second] = policies;
  const request = await setup([
    {
      ...first,
      payload: {
        ...first.payload,
        nominees: [
          { ...first.payload.nominees[0], share: 60 },
          { name: "A B Rao", relation: "Sister", share: 40 },
        ],
      },
    },
    second,
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Match names" }));
  const [a, b, c] = screen.getAllByRole("checkbox");
  fireEvent.click(a);
  expect(b).toBeDisabled();
  fireEvent.click(c);
  fireEvent.change(screen.getByLabelText("Name on selected policies"), {
    target: { value: "a b rao" },
  });
  expect(screen.getByRole("alert")).toHaveTextContent("already belongs");
  expect(
    screen.getByRole("button", { name: "Match names (2)" }),
  ).toBeDisabled();
  expect(request).toHaveBeenCalledTimes(1);
});
