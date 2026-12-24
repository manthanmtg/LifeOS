import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { drawBody } from "./bodyModel";
import { type BcaSummary, regions, regionKeys } from "./model";
import { impedanceRows, scanSections } from "./scanReport";

const ink = "#152842",
  teal = "#116e70",
  pale = "#e3f5f3",
  muted = "#475e79";
const margin = 28,
  gutter = 16,
  bottom = 48;
const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(date));

function banner(doc: jsPDF, scan: BcaSummary, width: number) {
  doc.setFillColor(ink).roundedRect(margin, 24, width, 140, 12, 12, "F");
  const right = margin + width - 75;
  doc.setDrawColor("#2b4865");
  for (let i = 0; i < 4; i++) doc.ellipse(right, 94, 28 + i * 12, 54 + i * 4);
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 720;
    drawBody(canvas, 0, false);
    doc.addImage(canvas, "PNG", right - 32, 30, 64, 128, undefined, "FAST");
  }
  const x = margin + 18;
  doc.setFont("helvetica", "bold").setFontSize(9).setTextColor("#7ee3cf");
  doc.text("LIFE OS    /    FITNESS", x, 48);
  doc.setTextColor("#ffffff").setFontSize(24).text("Body composition", x, 76);
  doc
    .setFont("helvetica", "normal")
    .setFontSize(11)
    .text(dateLabel(scan.date), x, 94);
  const stats = [
    ["Weight", scan.weight_kg, "kg"],
    ["Body fat", scan.body_fat_percent, "%"],
    ["Skeletal muscle", scan.skeletal_muscle_mass_kg, "kg"],
    ["Total score", scan.total_score, ""],
  ] as const;
  let cursor = x;
  for (const [label, value, unit] of stats) {
    if (value === undefined) continue;
    doc
      .setFont("helvetica", "normal")
      .setFontSize(9)
      .setTextColor("#bfcde0")
      .text(label, cursor, 122);
    doc
      .setFont("helvetica", "bold")
      .setFontSize(15)
      .setTextColor("#ffffff")
      .text(`${value} ${unit}`.trim(), cursor, 143, { maxWidth: 90 });
    cursor += 97;
  }
}

// The built-in PDF fonts use WinAnsi. Preserve other scripts in user-entered
// text with browser glyphs, while keeping the measurement tables selectable.
function unicodeCell(text: string, width: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * 3);
  const ctx = canvas.getContext("2d")!;
  const font = "27px sans-serif";
  ctx.font = font;
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const char of paragraph) {
      if (ctx.measureText(line + char).width > canvas.width) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
    lines.push(line);
  }
  canvas.height = lines.length * 36;
  ctx.font = font;
  ctx.fillStyle = ink;
  lines.forEach((line, i) => ctx.fillText(line, 0, i * 36 + 27));
  return canvas;
}

export function createScanPdf(scan: BcaSummary) {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const width = doc.internal.pageSize.width - margin * 2;
  const height = doc.internal.pageSize.height;
  const column = (width - gutter) / 2;
  const date = dateLabel(scan.date);
  doc.setProperties({
    title: `Body composition · ${date}`,
    subject: "Fitness scan",
    author: "Life OS",
  });
  banner(doc, scan, width);

  // Flow the two columns independently, then use the full width for matrices
  // and free text. Additional pages have room for a running title and footer.
  let y = 180;
  function table(
    title: string,
    body: string[][],
    x = margin,
    w = column,
    head?: string[],
  ) {
    if (!body.length) return;
    if (y + (head ? 60 : 43) > height - bottom) {
      doc.addPage();
      y = 54;
    }
    function heading(top: number) {
      doc.setFillColor(pale).roundedRect(x, top, w, 22, 5, 5, "F");
      doc
        .setTextColor(teal)
        .setFont("helvetica", "bold")
        .setFontSize(10)
        .text(title, x + 7, top + 15);
    }
    heading(y);
    const images = new Map<number, HTMLCanvasElement>();
    const single = body[0].length === 1;
    const labelWidth = w * 0.61;
    const segmentMax =
      head?.length === 3
        ? [0, 1, 2].map((i) =>
            Math.max(0, ...body.map((row) => Number(row[i]) || 0)),
          )
        : undefined;
    autoTable(doc, {
      startY: y + 24,
      margin: { top: 78, bottom, left: x, right: margin },
      willDrawPage: ({ pageNumber }) => {
        if (pageNumber > 1) heading(54);
      },
      tableWidth: w,
      theme: "plain",
      rowPageBreak: "avoid",
      body,
      head: head ? [head] : undefined,
      styles: {
        fontSize: 9,
        cellPadding: { top: 1.9, bottom: 1.9, left: 6, right: 6 },
        textColor: ink,
        halign: "right",
        overflow: "linebreak",
      },
      alternateRowStyles: { fillColor: "#f3f7fa" },
      headStyles: { textColor: muted, fontSize: 8 },
      bodyStyles: { fontStyle: single ? "normal" : "bold" },
      columnStyles: {
        0: {
          halign: "left",
          fontStyle: "normal",
          textColor: muted,
          cellWidth: head ? "auto" : single ? w : labelWidth,
        },
      },
      didParseCell: ({ cell, column: col, section, row }) => {
        if (section === "head" && col.index === 0) cell.styles.halign = "left";
        if (section !== "body" || head || typeof document === "undefined")
          return;
        const text = String(cell.raw);
        if (!/[^\u0000-\u00ff\u2013\u2014\u2018-\u201d]/.test(text)) return;
        const size = single ? w : col.index === 0 ? labelWidth : w - labelWidth;
        const image = unicodeCell(text, size - 12);
        images.set(row.index * 2 + col.index, image);
        cell.text = [];
        cell.styles.minCellHeight = image.height / 3 + 6;
      },
      didDrawCell: ({ cell, column: col, section, row }) => {
        if (section !== "body") return;
        const max = segmentMax?.[col.index];
        const value = Number(cell.raw);
        if (
          max &&
          Number.isFinite(value) &&
          cell.width > 66 &&
          cell.text[0]?.length <= 5
        ) {
          const x = cell.x + 5,
            y = cell.y + cell.height / 2 - 1.5;
          doc.setFillColor("#dce5eb").rect(x, y, cell.width - 42, 3, "F");
          if (value > 0)
            doc
              .setFillColor(col.index === 1 ? "#299e94" : "#eda348")
              .rect(x, y, ((cell.width - 42) * value) / max, 3, "F");
        }
        const image = images.get(row.index * 2 + col.index);
        if (image)
          doc.addImage(
            image,
            "PNG",
            cell.x + 6,
            cell.y + 3,
            cell.width - 12,
            image.height / 3,
            undefined,
            "FAST",
          );
      },
    });
    y =
      (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 7;
  }
  const sections = new Map(scanSections(scan));
  function measures(group: string, x = margin, w = column) {
    table(
      group,
      (sections.get(group) ?? []).map((r) => [r.label, r.value]),
      x,
      w,
    );
  }
  measures("Scan details");
  measures("Body composition");
  const parts = regionKeys.filter((key) => scan.segments?.[key]);
  table(
    "Segmental mass",
    parts.map((key) => [
      regions[key],
      String(scan.segments?.[key]?.lean_kg ?? "—"),
      String(scan.segments?.[key]?.fat_kg ?? "—"),
    ]),
    margin,
    column,
    ["Region", "Lean (kg)", "Fat (kg)"],
  );
  const left = y;
  const leftPages = doc.getNumberOfPages();
  doc.setPage(1);
  const right = margin + column + gutter;
  y = 180;
  measures("Indices and measurements", right);
  measures("Device assessment", right);
  const rightPages = doc.getCurrentPageInfo().pageNumber;
  if (leftPages > rightPages) {
    doc.setPage(leftPages);
    y = left;
  } else if (leftPages === rightPages) y = Math.max(left, y);
  table("Impedance (ohms)", impedanceRows(scan), margin, width, [
    "kHz",
    ...regionKeys.map((k) => regions[k]),
  ]);
  measures("Custom metrics", margin, width);
  if (scan.notes)
    table(
      "Notes",
      scan.notes.split("\n").map((line) => [line]),
      margin,
      width,
    );

  const total = doc.getNumberOfPages();
  for (let page = 1; page <= total; page++) {
    doc.setPage(page);
    if (page > 1) {
      doc
        .setFontSize(12)
        .setFont("helvetica", "bold")
        .setTextColor(ink)
        .text("Life OS   /   Body composition", margin, 34);
      doc.text(date, width + margin, 34, { align: "right" });
    }
    doc
      .setDrawColor("#dae3eb")
      .line(margin, height - 36, width + margin, height - 36);
    doc.setTextColor(muted).setFont("helvetica", "normal").setFontSize(8);
    doc.text(
      `Private   /   Fitness    ·    ${date}    ·    Illustrative body model`,
      margin,
      height - 21,
    );
    doc.text(`${page} / ${total}`, width + margin, height - 21, {
      align: "right",
    });
  }
  return doc;
}
