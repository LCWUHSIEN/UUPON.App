import { createContext, useContext, useState, type ReactNode } from "react";
import { isRole, type Role } from "../../shared/lifecycle";

interface Operator {
  name: string;
  role: Role;
  setName: (v: string) => void;
  setRole: (v: Role) => void;
}

const OperatorContext = createContext<Operator | null>(null);

/** 首版不做登入：操作者名稱與角色只存在瀏覽器，用於活動紀錄與切換畫面。 */
export function OperatorProvider({ children }: { children: ReactNode }) {
  const [name, setNameState] = useState(() => localStorage.getItem("uupon.operator") ?? "小美");
  const [role, setRoleState] = useState<Role>(() => {
    const stored = localStorage.getItem("uupon.role");
    return isRole(stored) ? stored : "staff";
  });
  const setName = (v: string) => (localStorage.setItem("uupon.operator", v), setNameState(v));
  const setRole = (v: Role) => (localStorage.setItem("uupon.role", v), setRoleState(v));
  return <OperatorContext.Provider value={{ name, role, setName, setRole }}>{children}</OperatorContext.Provider>;
}

export function useOperator(): Operator {
  const ctx = useContext(OperatorContext);
  if (!ctx) throw new Error("OperatorProvider missing");
  return ctx;
}
