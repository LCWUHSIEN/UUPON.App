import { Fragment, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { demoMembers } from "../../shared/members";
import type { MemberNotifications } from "../../shared/notification";
import { api } from "../api";
import { currentMemberId, setCurrentMemberId } from "../memberIdentity";
import { InlineField, MemberFrame, Select, TextLink, TopBar } from "../ui";
import { useLoad } from "../useLoad";
import { taskKinds, type MemberOutletContext, type TaskKind } from "./taskKind";

/** season 是頁首風景：賺點數的兩個分頁同為夏天，商城是收成的秋天，個人是存放票券的冬天（ADR 0029） */
const tabs = [
  { to: "/", text: "首頁", icon: "home", season: "spring" },
  { to: taskKinds.activity.path, text: taskKinds.activity.name, icon: "activity", season: "summer" },
  { to: taskKinds.survey.path, text: taskKinds.survey.name, icon: "survey", season: "summer" },
  { to: "/rewards", text: "商城", icon: "rewards", season: "autumn" },
  { to: "/me", text: "個人", icon: "me", season: "winter" },
] as const;

/** 子頁屬於哪個分頁。依序比對，較明確的網址放前面；折抵搜尋不屬於任何分頁（ADR 0010）。 */
const sections: [prefix: string, tab: string][] = [
  ["/tasks/completed", "/me"],
  ["/tickets", "/me"],
  ["/gifts", "/me"],
  ["/points", "/me"],
  ["/store-redeem", "/me"],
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

/** 不屬於任何分頁的頁面（例如通知）和首頁一樣是春天；任務頁載入前還不知道種類，但兩種都是夏天。 */
function seasonOf(pathname: string, tab: string | undefined) {
  if (!tab && pathname.startsWith("/tasks/")) return "summer";
  return tabs.find((t) => t.to === tab)?.season ?? "spring";
}

export function MemberLayout() {
  const { data } = useLoad(() => api<{ displayTime: string }>("/settings"), []);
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
      <TopBar>
        <span>會員端（展示）· 展示時間 {data?.displayTime.replace("T", " ") ?? "…"}</span>
        <InlineField label="示範會員">
          <Select value={memberId} onChange={(e) => switchMember(e.target.value)}
            options={demoMembers.map((m) => ({ value: m.id, label: m.name }))} />
        </InlineField>
        <TextLink to="/admin">前往點鑽管理端</TextLink>
      </TopBar>
      <MemberFrame tabs={tabs.map((t) => ({ ...t, current: t.to === current }))} season={seasonOf(pathname, current)}
        notifications={{ to: "/notifications", unread: notices?.unread ?? 0, current: pathname === "/notifications" }}>
        {/* 切換會員後重新載入頁面內容 */}
        <Fragment key={memberId}><Outlet context={{ setTaskKind, notices, noticesError: loaded.error, reloadNotices: reload } satisfies MemberOutletContext} /></Fragment>
      </MemberFrame>
    </>
  );
}
