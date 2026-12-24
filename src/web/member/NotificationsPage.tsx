import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { notificationKinds, type Notification } from "../../shared/notification";
import { api } from "../api";
import { Alert, Badge, ButtonLink, Card, Empty, Heading, Loading, Muted, Row, Stack } from "../ui";
import type { MemberOutletContext } from "./taskKind";

const pathOf = ({ target }: Notification) =>
  target.type === "tickets" ? "/tickets" : `/${target.type === "task" ? "tasks" : "tickets"}/${encodeURIComponent(target.id)}`;

/** 通知：打開就全部算已讀，未讀數字歸零；這次才看到的仍標示「新」 */
export function NotificationsPage() {
  const { notices, noticesError, reloadNotices } = useOutletContext<MemberOutletContext>();
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const unread = notices?.notifications.filter((n) => !n.read).map((n) => n.key) ?? [];
  const pending = unread.join("\n");
  useEffect(() => {
    if (!pending) return;
    const keys = pending.split("\n");
    setFresh((seen) => new Set([...seen, ...keys]));
    // 標示失敗時維持未讀，下次打開再試
    api("/member/notifications/read", { method: "POST", body: { keys } }).then(reloadNotices, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  return (
    <Stack gap={16}>
      <Heading level={1}>通知</Heading>
      {noticesError && <Alert tone="danger">{noticesError}</Alert>}
      {!notices && !noticesError && <Loading />}
      {notices?.notifications.length === 0 && (
        <Empty title="目前沒有通知。" description="有新活動、票券快到期，或好友領取票券時，會在這裡提醒你。"
          action={<ButtonLink to="/tasks">看看活動</ButtonLink>} />
      )}
      {notices?.notifications.map((n) => (
        <Card key={n.key} to={pathOf(n)} label={n.title} testId={`notice-${n.key}`}>
          <Stack gap={4}>
            <Row>
              <Badge tone={n.kind === "ticket-expiring" || n.kind === "campaign-ending" ? "warn" : "neutral"}>{notificationKinds[n.kind]}</Badge>
              {(!n.read || fresh.has(n.key)) && <Badge tone="info">新</Badge>}
            </Row>
            <Heading level={2}>{n.title}</Heading>
            <Muted>{n.body}</Muted>
          </Stack>
        </Card>
      ))}
    </Stack>
  );
}
