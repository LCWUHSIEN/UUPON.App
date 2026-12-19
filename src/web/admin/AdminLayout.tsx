import { useEffect, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { api } from "../api";
import { Button } from "../ui";
import { OperatorProvider, roleLabels, useOperator, type Role } from "./operator";

function TopBar({ onDisplayTimeChange }: { onDisplayTimeChange: () => void }) {
  const op = useOperator();
  const [displayTime, setDisplayTime] = useState("");
  useEffect(() => {
    api<{ displayTime: string }>("/settings").then((s) => setDisplayTime(s.displayTime));
  }, []);
  const apply = async () => {
    await api("/settings/display-time", { method: "PUT", body: { displayTime } });
    onDisplayTimeChange();
  };
  return (
    <div className="topbar">
      <nav className="ui-row" aria-label="點鑽管理端導覽">
        <strong>點鑽管理端</strong>
        <NavLink to="/admin" end>活動</NavLink>
        <NavLink to="/admin/catalog">品牌與門市</NavLink>
        <Link to="/">前往會員端</Link>
      </nav>
      <div className="ui-row">
        <label>操作者 <input className="ui-input" aria-label="操作者" value={op.name} onChange={(e) => op.setName(e.target.value)} size={8} /></label>
        <label>
          角色{" "}
          <select className="ui-input" aria-label="角色" value={op.role} onChange={(e) => op.setRole(e.target.value as Role)}>
            {Object.entries(roleLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>
          展示時間{" "}
          <input className="ui-input" aria-label="展示時間" type="datetime-local" value={displayTime} onChange={(e) => setDisplayTime(e.target.value)} />
        </label>
        <Button onClick={apply}>套用</Button>
      </div>
    </div>
  );
}

export function AdminLayout() {
  const [version, setVersion] = useState(0);
  return (
    <OperatorProvider>
      <TopBar onDisplayTimeChange={() => setVersion((v) => v + 1)} />
      <main className="layout-admin" key={version}>
        <Outlet />
      </main>
    </OperatorProvider>
  );
}
