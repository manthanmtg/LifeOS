import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PolicySchema } from "@/lib/insurance/model";
import { Editor } from "../Editor";
import { LifeTimeline } from "../LifeTerms";

it("previews the chosen LIC schedule and saves its terms without stale manual dates", () => {
  const save = vi.fn();
  render(
    <Editor
      panel={{ view: "new", category: "Life" }}
      today="2026-01-01"
      items={[]}
      busy={false}
      save={save}
      cancel={vi.fn()}
      dirty={vi.fn()}
    />,
  );
  function set(label: RegExp, value: string) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  set(/Policy name/, "Test");
  set(/Insurer/, "LIC");
  set(/Premium per payment/, "25000");
  set(/Start date/, "2020-04-12");
  set(/Maturity date/, "2022-02-02");
  set(/Plan structure/, "Maturity");
  set(/Use LIC example/, "money-back-20");
  expect(screen.getByText("12 Apr 2040")).toBeInTheDocument();
  expect(screen.getByText("12 Apr 2034")).toBeInTheDocument();
  set(/Plan structure/, "Income");
  set(/Use LIC example/, "utsav-5");
  set(/Expected annual income/, "50000");
  expect(screen.getByText("12 Apr 2031")).toBeInTheDocument();
  expect(screen.queryByLabelText(/Maturity date/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save policy" }));
  expect(PolicySchema.parse(save.mock.calls[0][1])).toMatchObject({
    payingYears: 5,
    waitingYears: 6,
    termType: "Income",
    payoutAmount: 50000,
    payoutEvery: 0,
    maturity: "",
    firstDue: "2020-04-12",
  });
});

it("shows an unpaid premium warning even after the paying term", () => {
  const policy = PolicySchema.parse({
    name: "Labh",
    insurer: "LIC",
    category: "Life",
    start: "2010-02-28",
    premium: 500,
    termType: "Maturity",
    payingYears: 10,
    waitingYears: 6,
    priorPayments: 9,
  });
  render(<LifeTimeline policy={policy} today="2025-03-20" />);
  expect(screen.getByText("Waiting")).toBeInTheDocument();
  expect(screen.getByText("9 of 10")).toBeInTheDocument();
  expect(
    screen.getByText(/Unrecorded premium due 28 Feb 2019/),
  ).toBeInTheDocument();
});

it("keeps nominee totals current while editing and removing fractional shares", () => {
  render(
    <Editor
      panel={{ view: "new", category: "Life" }}
      today="2026-01-01"
      items={[]}
      busy={false}
      save={vi.fn()}
      cancel={vi.fn()}
      dirty={vi.fn()}
    />,
  );
  const add = screen.getByRole("button", { name: "Add nominee" });
  fireEvent.click(add);
  fireEvent.change(screen.getByLabelText(/Share %/), {
    target: { value: "62.75" },
  });
  expect(screen.getByRole("status")).toHaveTextContent("37.25% remaining");
  fireEvent.click(add);
  fireEvent.change(screen.getAllByLabelText(/Share %/)[1], {
    target: { value: "37.25" },
  });
  expect(screen.getByRole("status")).toHaveTextContent("100% allocated");
  fireEvent.click(screen.getByRole("button", { name: "Remove nominee 1" }));
  expect(screen.getByRole("status")).toHaveTextContent("37.25% allocated");
});

it("shows a recorded zero amount when editing a claim", () => {
  const item = {
    _id: "1",
    version: "v",
    payload: PolicySchema.parse({
      name: "Plan",
      insurer: "Provider",
      category: "Health",
      claims: [
        {
          title: "Claim",
          status: "Submitted",
          amount: 100,
          received: 0,
          date: "2026-01-01",
        },
      ],
    }),
  };
  render(
    <Editor
      panel={{ view: "claim", item, index: 0 }}
      today="2026-01-01"
      items={[item]}
      busy={false}
      save={vi.fn()}
      cancel={vi.fn()}
      dirty={vi.fn()}
    />,
  );
  expect(screen.getByLabelText("Received (INR)")).toHaveValue(0);
});
