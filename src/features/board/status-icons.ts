import {
  CircleCheckBigIcon,
  ClipboardCheckIcon,
  LightbulbIcon,
  MessageCircleQuestionMarkIcon,
  type LucideIcon,
} from "lucide-react";
import type { IdeaStatus } from "@/shared/statuses";

export const IDEA_STATUS_ICONS: Record<IdeaStatus, LucideIcon> = {
  idea: LightbulbIcon,
  questions: MessageCircleQuestionMarkIcon,
  ready: ClipboardCheckIcon,
  done: CircleCheckBigIcon,
};
