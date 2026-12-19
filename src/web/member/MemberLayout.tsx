import { Link, NavLink, Outlet } from "react-router-dom";
import { api } from "../api";
import { useLoad } from "../useLoad";

export function MemberLayout() {
  const { data } = useLoad(() => api<{ displayTime: string }>("/settings"), []);
  return (
    <>
      <div className="topbar">
        <span>會員端（展示）· 展示時間 {data?.displayTime.replace("T", " ") ?? "…"}</span>
        <Link to="/admin">前往點鑽管理端</Link>
      </div>
      <main className="layout-phone">
        <Outlet />
      </main>
      <nav className="tabbar" aria-label="會員端導覽">
        <NavLink to="/" end>首頁</NavLink>
        <NavLink to="/tasks">任務中心</NavLink>
        <NavLink to="/brands">品牌</NavLink>
      </nav>
    </>
  );
}
