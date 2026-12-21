import { placements } from "../shared/campaign";
import { actionLabels, statusLabels, type CampaignAction, type DisplayStatus } from "../shared/lifecycle";
import { taskTemplates } from "../shared/templates";
import type { Tone } from "./ui";

export const taskTemplateName = (id: string | null) => (id ? (taskTemplates[id]?.name ?? id) : "未選擇");
export const placementName = (id: string | null) => (id ? placements[id as keyof typeof placements] : "未選擇");

export const statusTone: Record<DisplayStatus, Tone> = {
  draft: "neutral",
  pending: "warn",
  published: "ok",
  "published-not-started": "primary",
  ended: "neutral",
  cancelled: "danger",
  "taken-down": "danger",
};
export const statusLabel = (s: DisplayStatus) => statusLabels[s];

const logActionLabels: Record<string, string> = { create: "建立", edit: "修改", "ai-draft": "AI 草稿", ...actionLabels };
export const logActionLabel = (a: string) => logActionLabels[a as CampaignAction] ?? a;
