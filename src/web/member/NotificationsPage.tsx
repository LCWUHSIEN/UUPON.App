import { useOutletContext } from "react-router-dom";
import { notificationKinds, type Notification } from "../../shared/notification";
import { api } from "../api";
import { Alert, Badge, Button, ButtonLink, Card, CardList, Empty, Heading, Loading, Muted, Row, SceneNote, Stack } from "../ui";
import type { MemberOutletContext } from "./taskKind";

const pathOf = ({ target }: Notification) =>
  "id" in target ? `/${target.type === "task" ? "tasks" : "tickets"}/${encodeURIComponent(target.id)}` : `/${target.type}`;

/** 通知：點開單則才算已讀（ADR 0031），也可以一次全部標示 */
export function NotificationsPage() {
  const { notices, noticesError, reloadNotices } = useOutletContext<MemberOutletContext>();
  const unread = notices?.notifications.filter((n) => !n.read).map((n) => n.key) ?? [];
  // 標示失敗時維持未讀，下次點開再試
  const markRead = (keys: string[]) => {
    if (keys.length > 0) api("/member/notifications/read", { method: "POST", body: { keys } }).then(reloadNotices, () => {});
  };

  return (
    <Stack gap={16}>
      <Heading level={1}>通知</Heading>
      {unread.length > 0 && (
        <SceneNote action={<Button onClick={() => markRead(unread)}>全部標為已讀</Button>}>{unread.length} 則未讀，點開後才算已讀</SceneNote>
      )}
      {noticesError && <Alert tone="danger">{noticesError}</Alert>}
      {!notices && !noticesError && <Loading />}
      {notices?.notifications.length === 0 && (
        <Empty title="目前沒有通知。" description="有新活動、票券快到期，或好友領取票券時，會在這裡提醒你。"
          action={<ButtonLink to="/tasks">看看活動</ButtonLink>} />
      )}
      {notices && notices.notifications.length > 0 && <CardList>{notices.notifications.map((n) => (
        <Card key={n.key} to={pathOf(n)} label={n.title} testId={`notice-${n.key}`} onOpen={() => { if (!n.read) markRead([n.key]); }}>
          <Stack gap={4}>
            <Row align="between">
              {n.kind === "ticket-expiring" || n.kind === "campaign-ending" ? <Badge tone="warn">{notificationKinds[n.kind]}</Badge> : <Muted>{notificationKinds[n.kind]}</Muted>}
              {!n.read && <Badge tone="info">新</Badge>}
            </Row>
            <Heading level={2}>{n.title}</Heading>
            <Muted>{n.body}</Muted>
          </Stack>
        </Card>
      ))}</CardList>}
    </Stack>
  );
}
