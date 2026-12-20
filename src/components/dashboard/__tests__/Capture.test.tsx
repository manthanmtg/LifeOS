import { it, expect } from "vitest";
import { parseCapture } from "../Capture";

it("suggests editable fields for captures without writing them", () => {
  const parse = (value: string) => parseCapture(value, "2026-12-20", "INR");
  expect(parse("Spent ₹1,500.50 on lunch")).toMatchObject({
    kind: "expenses",
    amount: "1500.50",
    title: "lunch",
    code: "INR",
  });
  expect(parse("Idea: Marp")).toMatchObject({ kind: "ideas", title: "Marp" });
  expect(parse("Remind me to service the car next Saturday")).toMatchObject({
    kind: "todo",
    title: "service the car",
    due: "2026-12-26",
  });
  expect(parse("Lent ₹5000 to Rahul")).toMatchObject({
    kind: "lending",
    amount: "5000",
    title: "Rahul",
  });
});
