import { Outlet } from "react-router-dom";
import { api } from "../api";
import { PhoneLayout, TextLink, TopBar } from "../ui";
import { useLoad } from "../useLoad";

export function MemberLayout() {
  const { data } = useLoad(() => api<{ displayTime: string }>("/settings"), []);
  return (
    <>
      <TopBar>
        <span>會員端（展示）· 展示時間 {data?.displayTime.replace("T", " ") ?? "…"}</span>
        <TextLink to="/admin">前往點鑽管理端</TextLink>
      </TopBar>
      <PhoneLayout
        tabs={[
          { to: "/", text: "首頁", end: true },
          { to: "/tasks", text: "任務中心" },
          { to: "/search", text: "折抵搜尋" },
          { to: "/rewards", text: "兌點商城" },
          { to: "/tickets", text: "我的票券" },
        ]}
      >
        <Outlet />
      </PhoneLayout>
    </>
  );
}
