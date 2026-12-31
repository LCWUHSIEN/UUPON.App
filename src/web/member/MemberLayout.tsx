import { Fragment, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { demoMembers } from "../../shared/members";
import type { MemberNotifications } from "../../shared/notification";
import { api } from "../api";
import { currentMemberId, setCurrentMemberId } from "../memberIdentity";
import { InlineField, MemberFrame, Select, TextLink, TopBar } from "../ui";
import { useLoad } from "../useLoad";
import { taskKinds, type MemberOutletContext, type TaskKind } from "./taskKind";

/** scene 是頁首風景的場景：同一座山谷，每個分頁走到不同的地方（ADR 0029） */
const tabs = [
  { to: "/", text: "首頁", icon: "home", scene: "meadow" },
  { to: taskKinds.activity.path, text: taskKinds.activity.name, icon: "activity", scene: "camp" },
  { to: taskKinds.survey.path, text: taskKinds.survey.name, icon: "survey", scene: "lake" },
  { to: "/rewards", text: "商城", icon: "rewards", scene: "market" },
  { to: "/me", text: "個人", icon: "me", scene: "treehouse" },
] as const;

/** 子頁屬於哪個分頁。依序比對，較明確的網址放前面；折抵搜尋不屬於任何分頁（ADR 0010）。 */
const sections: [prefix: string, tab: string][] = [
  ["/tasks/completed", "/me"],
  ["/tickets", "/me"],
  ["/gifts", "/me"],
  ["/points", "/me"],
  ["/me", "/me"],
  ["/rewards", "/rewards"],
  ["/surveys", "/surveys"],
  ["/brands", "/"],
  ["/stores", "/"],
];

function currentTab(pathname: string, taskKind: TaskKind | null): string | undefined {
  const section = sections.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  if (section) return section[1];
  if (pathname.startsWith("/tasks/")) return taskKind ? taskKinds[taskKind].path : undefined;
  return tabs.find((t) => t.to === pathname)?.to;
}

/**
 * 不屬於任何分頁的頁面（例如通知）和首頁一樣是草原。
 * 任務、商品、票券的詳情頁也是：標題是名稱，長短不一，會蓋到其他場景右側的主角。
 */
const sceneOf = (pathname: string, tab: string | undefined) =>
  /^\/(tasks|rewards|tickets|gifts)\/(?!completed$)./.test(pathname) ? "meadow" : tabs.find((t) => t.to === tab)?.scene ?? "meadow";

export function MemberLayout() {
  const { data } = useLoad(() => api<{ displayTime: string }>("/settings"), []);
  const displayTime = data?.displayTime.replace("T", " ") ?? "…";
  const { pathname } = useLocation();
  const [taskKind, setTaskKind] = useState<TaskKind | null>(null);
  const [memberId, setMemberId] = useState(currentMemberId);
  // 換頁或回到這個分頁時重新讀取，未讀數字才會跟著更新
  const loaded = useLoad(async () => ({ memberId, notices: await api<MemberNotifications>("/member/notifications") }), [memberId, pathname]);
  const { reload } = loaded;
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") reload(); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 剛切換會員時，不要顯示或標示上一位會員的通知
  const notices = loaded.data?.memberId === memberId ? loaded.data.notices : null;
  const switchMember = (id: string) => {
    setCurrentMemberId(id);
    setMemberId(id);
  };
  const current = currentTab(pathname, taskKind);
  return (
    <>
      <TopBar summary={`展示模式・${demoMembers.find((m) => m.id === memberId)?.name ?? ""}・${displayTime}`}>
        <span>會員端（展示）· 展示時間 {displayTime}</span>
        <InlineField label="示範會員">
          <Select value={memberId} onChange={(e) => switchMember(e.target.value)}
            options={demoMembers.map((m) => ({ value: m.id, label: m.name }))} />
        </InlineField>
        <TextLink to="/admin">前往點鑽管理端</TextLink>
      </TopBar>
      <MemberFrame tabs={tabs.map((t) => ({ ...t, current: t.to === current }))} scene={sceneOf(pathname, current)} 
        motion={pathname === "/" ? "full" : tabs.some((t) => t.to === pathname) ? "petals" : undefined}
        search={{ to: "/smart-search", current: pathname === "/smart-search" }}
        notifications={{ to: "/notifications", unread: notices?.unread ?? 0, current: pathname === "/notifications" }}>
        {/* 切換會員後重新載入頁面內容 */}
        <Fragment key={memberId}><Outlet context={{ setTaskKind, notices, noticesError: loaded.error, reloadNotices: reload } satisfies MemberOutletContext} /></Fragment>
      </MemberFrame>
    </>
  );
}
