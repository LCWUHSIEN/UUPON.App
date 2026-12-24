import { useEffect, useState, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { api } from "../api";
import { AdminFrame, Alert, Button, Checkbox, InlineField, Input, Stack } from "../ui";
import { OperatorProvider, useOperator } from "./operator";

function AdminShell({ onDisplayTimeChange, children }: { onDisplayTimeChange: () => void; children: ReactNode }) {
  const op = useOperator();
  const { pathname } = useLocation();
  const [displayTime, setDisplayTime] = useState("");
  const [aiFailure, setAiFailure] = useState(false);
  useEffect(() => {
    api<{ displayTime: string; aiFailure: boolean }>("/settings").then((s) => {
      setDisplayTime(s.displayTime);
      setAiFailure(s.aiFailure);
    });
  }, []);
  const toggleAiFailure = (enabled: boolean) => {
    setAiFailure(enabled);
    api("/settings/ai-failure", { method: "PUT", body: { enabled }, operator: op.name }).catch(() => setAiFailure(!enabled));
  };
  const apply = async () => {
    await api("/settings/display-time", { method: "PUT", body: { displayTime }, operator: op.name });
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
        { to: "/admin/operations", text: "操作紀錄", current: pathname === "/admin/operations" },
        { to: "/admin/issues", text: "系統問題", current: pathname === "/admin/issues" },
      ]}
      exit={{ to: "/", text: "前往會員端" }}
      controlsLabel="展示控制"
      controlsSummary={op.name}
      controls={
        <>
          <InlineField label="操作者">
            <Input size="sm" value={op.name} onChange={(e) => op.setName(e.target.value)} />
          </InlineField>
          <InlineField label="展示時間">
            <Input type="datetime-local" value={displayTime} onChange={(e) => setDisplayTime(e.target.value)} />
          </InlineField>
          <Button onClick={apply}>套用</Button>
          <Checkbox label="模擬 AI 失敗" checked={aiFailure} onChange={toggleAiFailure} />
        </>
      }
    >
      <Stack gap={16}>
        {aiFailure && (
          <Alert tone="warn">
            展示用的「模擬 AI 失敗」已開啟：AI 功能會故意失敗，用來示範退路，不是真的故障。要恢復請在上方的展示控制關閉。
          </Alert>
        )}
        {children}
      </Stack>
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
