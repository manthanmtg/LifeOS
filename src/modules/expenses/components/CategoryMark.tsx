import {
  ArrowDownLeft,
  Car,
  Gift,
  House,
  ShoppingBag,
  Utensils,
  ReceiptText,
  HeartPulse,
  Plane,
  Clapperboard,
  GraduationCap,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { getCategoryColor } from "../lib/format";
import { cn } from "@/lib/utils";
const icons: Record<string, LucideIcon> = {
  Food: Utensils,
  Shopping: ShoppingBag,
  Transportation: Car,
  Housing: House,
  "Gifts & Donations": Gift,
  "Gifts/Donations": Gift,
  "Health & Care": HeartPulse,
  Travel: Plane,
  Entertainment: Clapperboard,
  Education: GraduationCap,
  Utilities: Zap,
};
export default function CategoryMark({
  name,
  income,
}: {
  name: string;
  income?: boolean;
}) {
  const Icon = income ? ArrowDownLeft : (icons[name] ?? ReceiptText);
  return (
    <span
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full",
        getCategoryColor(income ? "Income" : name, []),
      )}
    >
      <Icon size={17} aria-hidden />
    </span>
  );
}
