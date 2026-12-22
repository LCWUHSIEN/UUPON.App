import { createContext, useContext, useState, type ReactNode } from "react";

interface Operator {
  name: string;
  setName: (v: string) => void;
}

const OperatorContext = createContext<Operator | null>(null);

/** 首版不做登入：操作者名稱只存在瀏覽器，用於活動紀錄。 */
export function OperatorProvider({ children }: { children: ReactNode }) {
  const [name, setNameState] = useState(() => localStorage.getItem("uupon.operator") ?? "小美");
  const setName = (v: string) => (localStorage.setItem("uupon.operator", v), setNameState(v));
  return <OperatorContext.Provider value={{ name, setName }}>{children}</OperatorContext.Provider>;
}

export function useOperator(): Operator {
  const ctx = useContext(OperatorContext);
  if (!ctx) throw new Error("OperatorProvider missing");
  return ctx;
}
