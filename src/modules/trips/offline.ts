import { range, stats, pretty, type Trip } from "./model";

// Keep booking links and references available without a network connection.
// Omit cancelled reservations, personal journal notes and spending.
export function itineraryText(trip: Trip) {
  const { dated, items } = stats(trip);
  const lines = [
    ...new Set([trip.title, trip.destination]),
    range(trip),
    "",
    "ITINERARY · LOCAL TIMES",
  ];
  let date = "";
  for (const e of dated) {
    if (
      e.kind === "Expense" ||
      (e.kind === "Booking" && e.status === "Cancelled")
    )
      continue;
    if (e.date !== date) {
      date = e.date;
      lines.push("", pretty(date, true));
    }
    lines.push([e.time, e.title].filter(Boolean).join("  "));
    if (e.kind === "Booking") {
      lines.push(
        [e.category, e.status, e.end && "Until " + pretty(e.end, true)]
          .filter(Boolean)
          .join(" · "),
      );
      if (e.reference) lines.push("Ref " + e.reference);
      if (e.link) lines.push(e.link);
    }
    if (e.place) lines.push(e.place);
    if (e.notes) lines.push(e.notes);
  }
  if (items.length)
    lines.push(
      "",
      "PACKING",
      ...items.map(
        (i) => `[${i.packed ? "x" : " "}] ${i.title} × ${i.quantity}`,
      ),
    );
  return lines.join("\n");
}
export function downloadItinerary(trip: Trip) {
  const url = URL.createObjectURL(
    new Blob([itineraryText(trip)], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "itinerary-" + trip.start + ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
