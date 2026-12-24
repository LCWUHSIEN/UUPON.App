import { useEffect, useState, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { can, roleIds, roles, type Role } from "../../shared/roles";
import { api } from "../api";
import { AdminFrame, Button, InlineField, Input, Select } from "../ui";
import { OperatorProvider, useOperator } from "./operator";

function AdminShell({ onDisplayTimeChange, children }: { onDisplayTimeChange: () => void; children: ReactNode }) {
  const op = useOperator();
  const mayDemo = can(op.role, "demo-settings");
  const { pathname } = useLocation();
  const [displayTime, setDisplayTime] = useState("");
  useEffect(() => {
    api<{ displayTime: string }>("/settings").then((s) => {
      setDisplayTime(s.displayTime);
    });
  }, []);
  const apply = async () => {
    await api("/settings/display-time", { method: "PUT", body: { displayTime }, operator: op });
    onDisplayTimeChange();
  };
  return (
    <AdminFrame
      brand="點鑽管理端"
      navLabel="點鑽管理端導覽"
      links={[
        { to: "/admin", text: "活動", current: pathname === "/admin" || pathname.startsWith("/admin/campaigns") },
        { to: "/admin/catalog", text: "品牌與門市", current: pathname === "/admin/catalog" },
        { to: "/admin/redemptions", text: "兌換紀錄", current: pathname === "/admin/redemptions" },
        ...(can(op.role, "operations-view") ? [{ to: "/admin/operations", text: "操作紀錄", current: pathname === "/admin/operations" }] : []),
        ...(can(op.role, "issues-view") ? [{ to: "/admin/issues", text: "系統問題", current: pathname === "/admin/issues" }] : []),
      ]}
      exit={{ to: "/", text: "前往會員端" }}
      controlsLabel="展示控制"
      controlsSummary={`${op.name}｜${roles[op.role].label}`}
      controls={
        <>
          <InlineField label="操作者">
            <Input size="sm" value={op.name} onChange={(e) => op.setName(e.target.value)} />
          </InlineField>
          <InlineField label="角色">
            <Select value={op.role} onChange={(e) => op.setRole(e.target.value as Role)}
              options={roleIds.map((id) => ({ value: id, label: roles[id].label }))} />
          </InlineField>
          {mayDemo && (
            <>
              <InlineField label="展示時間">
                <Input type="datetime-local" value={displayTime} onChange={(e) => setDisplayTime(e.target.value)} />
              </InlineField>
              <Button onClick={apply}>套用</Button>
            </>
          )}
        </>
      }
    >
      {children}
    </AdminFrame>
  );
}

export function AdminLayout() {
  const [version, setVersion] = useState(0);
  return (
    <OperatorProvider>
      <AdminShell onDisplayTimeChange={() => setVersion((v) => v + 1)}>
        <Outlet key={version} />
      </AdminShell>
    </OperatorProvider>
  );
}
