import { useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import { getTaskTemplate } from "../../shared/templates";

/** 問卷列在 U 問卷，其他任務列在活動。依任務模板有沒有問卷判斷，不比對模板編號（AGENTS.md R4）。 */
export type TaskKind = "survey" | "activity";

export const taskKinds: Record<TaskKind, { path: string; name: string }> = {
  survey: { path: "/surveys", name: "U 問卷" },
  activity: { path: "/tasks", name: "活動" },
};

/** 接在中文動詞後面的名稱：「返回活動」「返回 U 問卷」（英文前留空格） */
export const withVerb = (verb: string, kind: TaskKind) => `${verb}${kind === "survey" ? " " : ""}${taskKinds[kind].name}`;

export const kindOf = (isSurvey: boolean): TaskKind => (isSurvey ? "survey" : "activity");
export const taskKindOf = (templateId: string | null): TaskKind => kindOf(Boolean(getTaskTemplate(templateId)?.survey));

/** 任務頁的網址不分種類（/tasks/:id），載入後才知道該標示哪個分頁，由任務頁告訴外框。 */
export interface MemberOutletContext {
  setTaskKind: (kind: TaskKind | null) => void;
}

export function useTaskTab(kind: TaskKind | null) {
  const { setTaskKind } = useOutletContext<MemberOutletContext>();
  useEffect(() => {
    setTaskKind(kind);
    return () => setTaskKind(null);
  }, [kind, setTaskKind]);
}
