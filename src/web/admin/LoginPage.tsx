import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { SESSION_HOURS } from "../../shared/roles";
import { AdminLoginFrame, Alert, Button, Card, Field, Heading, Input, Stack, TextLink } from "../ui";
import { useSession } from "./operator";

/** 管理端登入。登入後回到原本要去的頁面；示範帳號寫在交付說明，不顯示在這裡（ADR 0035） */
export function LoginPage() {
  const { account, expired, logIn } = useSession();
  const { state } = useLocation() as { state: { from?: string } | null };
  const [form, setForm] = useState({ account: "", password: "" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (account) return <Navigate to={state?.from ?? "/admin"} replace />;

  const submit = async () => {
    setPending(true);
    setError(null);
    try {
      await logIn(form.account, form.password);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPending(false);
    }
  };
  return (
    <AdminLoginFrame>
      <Card>
        <form onSubmit={(event) => { event.preventDefault(); if (!pending) void submit(); }}>
          <Stack gap={16}>
            <Heading level={1}>登入點鑽管理端</Heading>
            {expired && error === null && <Alert tone="warn">登入已失效，請重新登入。{`登入滿 ${SESSION_HOURS} 小時會自動失效。`}</Alert>}
            <Field label="帳號">
              <Input value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })} autoComplete="username" autoFocus />
            </Field>
            <Field label="密碼">
              <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" />
            </Field>
            {error !== null && <Alert tone="danger">{error}</Alert>}
            <Button type="submit" variant="primary" disabled={pending}>{pending ? "登入中…" : "登入"}</Button>
            <TextLink to="/">前往會員端</TextLink>
          </Stack>
        </form>
      </Card>
    </AdminLoginFrame>
  );
}
