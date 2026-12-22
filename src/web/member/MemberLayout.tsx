import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { api } from "../api";
import { MemberFrame, TextLink, TopBar } from "../ui";
import { useLoad } from "../useLoad";
import { taskKinds, type MemberOutletContext, type TaskKind } from "./taskKind";

const tabs = [
  { to: "/", text: "首頁", icon: "home" },
  { to: taskKinds.activity.path, text: taskKinds.activity.name, icon: "activity" },
  { to: taskKinds.survey.path, text: taskKinds.survey.name, icon: "survey" },
  { to: "/rewards", text: "商城", icon: "rewards" },
  { to: "/me", text: "個人", icon: "me" },
] as const;

/** 子頁屬於哪個分頁。依序比對，較明確的網址放前面；折抵搜尋不屬於任何分頁（ADR 0010）。 */
const sections: [prefix: string, tab: string][] = [
  ["/tasks/completed", "/me"],
  ["/tickets", "/me"],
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

export function MemberLayout() {
  const { data } = useLoad(() => api<{ displayTime: string }>("/settings"), []);
  const { pathname } = useLocation();
  const [taskKind, setTaskKind] = useState<TaskKind | null>(null);
  const current = currentTab(pathname, taskKind);
  return (
    <>
      <TopBar>
        <span>會員端（展示）· 展示時間 {data?.displayTime.replace("T", " ") ?? "…"}</span>
        <TextLink to="/admin">前往點鑽管理端</TextLink>
      </TopBar>
      <MemberFrame tabs={tabs.map((t) => ({ ...t, current: t.to === current }))}>
        <Outlet context={{ setTaskKind } satisfies MemberOutletContext} />
      </MemberFrame>
    </>
  );
}
