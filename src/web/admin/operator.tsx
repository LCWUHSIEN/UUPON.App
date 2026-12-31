import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { can, roles, type AdminAccount, type Permission } from "../../shared/roles";
import { api, onLoginRequired } from "../api";
import { AdminLoginFrame, Alert, Button, Card, Empty, Loading, Stack } from "../ui";

/** expired：登入過但已失效，登入頁會說明原因 */
interface Session { account: AdminAccount | null; expired: boolean }

interface SessionValue extends Session {
  logIn: (account: string, password: string) => Promise<void>;
  logOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

/** 登入的帳號由伺服器決定，這裡只保留一份給畫面用（ADR 0035） */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const load = () => {
    setError(null);
    api<Session>("/admin/session").then(setSession, (e: Error) => setError(e.message));
  };
  useEffect(load, []);
  // 途中被伺服器要求登入，或回到這個分頁時，重新確認帳號：可能已失效，也可能在另一個分頁換了帳號。
  // 確認失敗時維持原狀，下一次操作仍由伺服器判斷
  useEffect(() => {
    const refresh = () => { api<Session>("/admin/session").then(setSession, () => {}); };
    const stop = onLoginRequired(refresh);
    window.addEventListener("focus", refresh);
    return () => { stop(); window.removeEventListener("focus", refresh); };
  }, []);

  if (error !== null) {
    return <AdminLoginFrame><Stack><Alert tone="danger">{error}</Alert><Button onClick={load}>再試一次</Button></Stack></AdminLoginFrame>;
  }
  if (!session) return <Loading />;
  const logIn = async (account: string, password: string) => {
    const result = await api<{ account: AdminAccount }>("/admin/login", { method: "POST", body: { account, password } });
    setSession({ account: result.account, expired: false });
  };
  const logOut = async () => {
    try {
      await api("/admin/logout", { method: "POST" });
      // 換帳號登入時從活動清單開始，不回到前一個帳號的頁面，所以先換頁再清掉帳號
      navigate("/admin/login", { replace: true });
      setSession({ account: null, expired: false });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return <SessionContext value={{ ...session, logIn, logOut }}>{children}</SessionContext>;
}

export function useSession(): SessionValue {
  const session = useContext(SessionContext);
  if (!session) throw new Error("SessionProvider missing");
  return session;
}

/** 目前登入的帳號；只能在 RequireLogin 裡面使用 */
export function useOperator(): AdminAccount {
  const { account } = useSession();
  if (!account) throw new Error("RequireLogin missing");
  return account;
}

/** 沒有登入時先到登入頁，並記住原本要去的頁面 */
export function RequireLogin({ children }: { children: ReactNode }) {
  const { account } = useSession();
  const { pathname, search, hash } = useLocation();
  if (account) return children;
  return <Navigate to="/admin/login" replace state={{ from: `${pathname}${search}${hash}` }} />;
}

/** 沒有權限時說明目前角色能做什麼，不顯示頁面內容 */
export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { role } = useOperator();
  if (can(role, permission)) return children;
  return (
    <Card>
      <Empty title={`${roles[role].label}不能使用這個頁面。`} description={`${roles[role].description}要使用這個頁面，請改用有權限的帳號登入。`} />
    </Card>
  );
}
