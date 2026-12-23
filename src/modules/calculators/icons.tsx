import {
  AirVent,
  ArrowLeftRight,
  Banknote,
  Box,
  BriefcaseBusiness,
  Calculator,
  CalendarClock,
  ChartNoAxesCombined,
  ChartSpline,
  Coins,
  Gauge,
  HandCoins,
  HardDrive,
  House,
  Landmark,
  MoveHorizontal,
  Percent,
  PiggyBank,
  ReceiptText,
  Ruler,
  Scale,
  SquareDashed,
  Sun,
  Target,
  Thermometer,
  Timer,
  TrendingUp,
  Tv,
  Wallet,
  Weight,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { CalculatorCategory, CalculatorDefinition } from "./types";
import { cn } from "@/lib/utils";

export const categoryIcons = {
  core: PiggyBank,
  debt: Landmark,
  tax: ReceiptText,
  returns: ChartSpline,
  conversion: Ruler,
  utilities: Wrench,
} satisfies Record<CalculatorCategory["id"], LucideIcon>;

const toolIcons: Record<string, LucideIcon> = {
  sip: PiggyBank,
  "step-up-sip": ChartNoAxesCombined,
  lumpsum: Coins,
  "goal-planner": Target,
  swp: Wallet,
  emi: Landmark,
  prepayment: HandCoins,
  dti: Gauge,
  "balance-transfer": ArrowLeftRight,
  "income-tax": ReceiptText,
  hra: House,
  gratuity: BriefcaseBusiness,
  nps: Banknote,
  cagr: TrendingUp,
  xirr: CalendarClock,
  "inflation-adjusted": Scale,
  "rule-of-72": Percent,
  "length-converter": MoveHorizontal,
  "weight-converter": Weight,
  "temperature-converter": Thermometer,
  "data-converter": HardDrive,
  "area-converter": SquareDashed,
  "volume-converter": Box,
  "speed-converter": Gauge,
  "time-converter": Timer,
  "solar-roi": Sun,
  "home-theater": Tv,
  "ac-tonnage": AirVent,
};
const tones = {
  core: "[--tool:var(--series-secondary)]",
  debt: "[--tool:var(--series-primary)]",
  tax: "[--tool:var(--series-third)]",
  returns: "[--tool:var(--series-fourth)]",
  conversion: "[--tool:var(--accent)]",
  utilities: "[--tool:var(--series-secondary)]",
};

export function ToolIcon({ tool }: { tool: CalculatorDefinition }) {
  const Icon = toolIcons[tool.id] ?? Calculator;
  return (
    <span
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-[14px] bg-[color-mix(in_srgb,var(--tool)_14%,transparent)] text-[color-mix(in_srgb,var(--tool)_68%,var(--zinc-50))]",
        tones[tool.categoryId],
      )}
    >
      <Icon aria-hidden="true" className="size-[23px]" />
    </span>
  );
}
