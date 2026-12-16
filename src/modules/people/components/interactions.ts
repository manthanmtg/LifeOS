import {
  Phone,
  Mail,
  Clock,
  MessageSquare,
  Video,
  Gift,
  MapPin,
} from "lucide-react";
import type { InteractionType } from "../types";
export const interactionIcons: Record<
  InteractionType,
  React.ComponentType<{ className?: string }>
> = {
  call: Phone,
  meeting: Video,
  in_person: MapPin,
  message: MessageSquare,
  email: Mail,
  gift: Gift,
  other: Clock,
};

export const interactionLabels: Record<InteractionType, string> = {
  call: "Call",
  meeting: "Meeting",
  in_person: "In Person",
  message: "Message",
  email: "Email",
  gift: "Gift",
  other: "Other",
};
