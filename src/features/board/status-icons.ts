import {
  BanIcon,
  CircleCheckBigIcon,
  ClipboardCheckIcon,
  HammerIcon,
  LightbulbIcon,
  MessageCircleQuestionMarkIcon,
  MicroscopeIcon,
  type LucideIcon,
} from "lucide-react";
import type { IdeaStatus } from "@/shared/statuses";

export const IDEA_STATUS_ICONS: Record<IdeaStatus, LucideIcon> = {
  idea: LightbulbIcon,
  questions: MessageCircleQuestionMarkIcon,
  ready: ClipboardCheckIcon,
  analyzing: MicroscopeIcon,
  implementing: HammerIcon,
  done: CircleCheckBigIcon,
  cancelled: BanIcon,
};
