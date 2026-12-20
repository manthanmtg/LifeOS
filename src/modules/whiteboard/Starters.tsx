"use client";
import { ArrowUpRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { panel } from "./ui";
import type { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import WhiteboardPreview from "./WhiteboardPreview";
export const templates = {
  blank: "Blank canvas",
  map: "Mind map",
  flow: "Flowchart",
  plan: "Task board",
};
export type Template = keyof typeof templates;
export const choices = Object.keys(templates) as Template[];
// These are canvas document colors, shared between the samples and the editable shapes.
const mint = "#96f2d7",
  blue = "#a5d8ff",
  gold = "#ffec99",
  pink = "#ffc9c9";
function box(
  x: number,
  y: number,
  width: number,
  height: number,
  backgroundColor: string,
  text: string,
  type: "rectangle" | "ellipse" | "diamond" = "rectangle",
) {
  return {
    type,
    x,
    y,
    width,
    height,
    backgroundColor,
    fillStyle: "solid" as const,
    strokeWidth: 2,
    roughness: 1,
    label: { text, fontSize: 21 },
  };
}
function line(
  x: number,
  y: number,
  dx: number,
  dy: number,
  type: "line" | "arrow" = "arrow",
) {
  return {
    type,
    x,
    y,
    points: [
      [0, 0],
      [dx, dy],
    ] as [number, number][],
  };
}
type Shapes = NonNullable<Parameters<typeof convertToExcalidrawElements>[0]>;
export const shapes: Record<Template, Shapes> = {
  blank: [],
  map: [
    line(156, 40, 110, 65, "line"),
    line(156, 214, 110, -72, "line"),
    line(390, 108, 105, -63, "line"),
    line(390, 145, 105, 68, "line"),
    box(224, 72, 205, 115, mint, "Main idea", "ellipse"),
    box(0, 0, 155, 80, blue, "People"),
    box(0, 175, 155, 80, gold, "Goals"),
    box(495, 0, 155, 80, pink, "Questions"),
    box(495, 175, 155, 80, blue, "Actions"),
  ],
  flow: [
    box(0, 80, 150, 90, blue, "Start", "ellipse"),
    line(158, 125, 65, 0),
    box(232, 36, 185, 178, gold, "Ready?", "diamond"),
    line(425, 125, 99, -82),
    line(425, 125, 99, 82),
    box(535, 5, 145, 76, mint, "Launch"),
    box(535, 170, 145, 76, pink, "Revise"),
  ],
  plan: [
    ...["To do", "Doing", "Done"].flatMap((name, i) => [
      box(i * 228, 0, 208, 66, [blue, gold, mint][i], name),
      box(i * 228, 82, 208, 158, "transparent", ""),
    ]),
    box(16, 99, 176, 52, blue, "New task"),
    box(244, 99, 176, 52, gold, "In progress"),
    box(472, 99, 176, 52, mint, "Complete"),
  ],
};
export default function Starters({
  start,
  disabled,
}: {
  start: (key: Template) => void;
  disabled: boolean;
}) {
  return (
    <section
      aria-label="Start a board"
      className="grid grid-cols-2 gap-3 @3xl:grid-cols-4"
    >
      {choices.map((k) => (
        <button
          disabled={disabled}
          key={k}
          onClick={() => start(k)}
          className={cn(
            panel,
            "group flex min-w-0 flex-col rounded-2xl p-3 text-left transition-colors hover:border-accent focus-visible:outline-accent @md:p-4",
            k === "blank" && "bg-(--ink-panel) text-(--ink-text)",
          )}
        >
          <span className="flex h-20 w-full items-center justify-center @md:h-24">
            {k === "blank" ? (
              <svg
                aria-hidden="true"
                viewBox="0 0 210 90"
                className="size-full text-(--ink-chart)"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3"
              >
                <path d="M9 63Q80 3 50 40T68 56Q100 17 82 50T109 55L125 57" />
                <g transform="rotate(10 149 40)">
                  <path
                    fill="var(--ink-text)"
                    d="M124 65L130 44 171 3Q177 -2 187 12L143 57Z"
                  />
                  <path
                    fill="currentColor"
                    d="M130 44L165 9L179 21 143 57ZM124 65L127 55 133 61Z"
                  />
                  <path stroke="var(--ink-panel)" d="M138 48L168 18" />
                </g>
                <path d="M111 16V32M103 24H119M175 52V64M169 58H181" />
              </svg>
            ) : (
              <WhiteboardPreview
                elements={shapes[k] as unknown as Record<string, unknown>[]}
                background="transparent"
              />
            )}
          </span>
          <span className="mt-3 flex w-full items-center justify-between gap-1 text-sm font-semibold @md:text-base">
            {templates[k]}
            {k === "blank" ? (
              <Plus className="size-4" />
            ) : (
              <ArrowUpRight className="size-4 text-zinc-400 group-hover:text-accent" />
            )}
          </span>
        </button>
      ))}
    </section>
  );
}
