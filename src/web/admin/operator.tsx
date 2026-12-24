import { createContext, useContext, useState, type ReactNode } from "react";
import { can, roleIds, roles, type Permission, type Role } from "../../shared/roles";
import { Card, Empty } from "../ui";

interface Operator {
  name: string;
  setName: (v: string) => void;
  role: Role;
  setRole: (v: Role) => void;
}

const OperatorContext = createContext<Operator | null>(null);

/** 首版不做登入：操作者名稱與展示用角色只存在瀏覽器，可以隨時切換（ADR 0017）。 */
export function OperatorProvider({ children }: { children: ReactNode }) {
  const [name, setNameState] = useState(() => localStorage.getItem("uupon.operator") ?? "小美");
  const setName = (v: string) => (localStorage.setItem("uupon.operator", v), setNameState(v));
  const [role, setRoleState] = useState<Role>(() => roleIds.find((r) => r === localStorage.getItem("uupon.role")) ?? "admin");
  const setRole = (v: Role) => (localStorage.setItem("uupon.role", v), setRoleState(v));
  return <OperatorContext.Provider value={{ name, setName, role, setRole }}>{children}</OperatorContext.Provider>;
}

export function useOperator(): Operator {
  const ctx = useContext(OperatorContext);
  if (!ctx) throw new Error("OperatorProvider missing");
  return ctx;
}

/** 沒有權限時說明目前角色能做什麼，不顯示頁面內容 */
export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { role } = useOperator();
  if (can(role, permission)) return children;
  return (
    <Card>
      <Empty title={`${roles[role].label}不能使用這個頁面。`} description={`${roles[role].description}要示範其他角色，請在展示控制切換。`} />
    </Card>
  );
}
