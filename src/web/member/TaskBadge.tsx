import { taskTemplateName } from "../labels";
import { Badge } from "../ui";
import { taskKindOf } from "./taskKind";

/** 任務性質的標籤，例如「品牌問卷」「指定消費」 */
export function TaskBadge({ templateId }: { templateId: string | null }) {
  return <Badge tone={taskKindOf(templateId) === "survey" ? "info" : "primary"}>{taskTemplateName(templateId)}</Badge>;
}
