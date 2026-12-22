import { Card, Row, TextLink } from "../ui";

/** 點數餘額與點數紀錄入口。首頁與我的票券共用。 */
export function PointsBalance({ balance }: { balance: number }) {
  return (
    <Card>
      <Row>
        <strong>點數餘額 {balance} 點</strong>
        <TextLink to="/points">點數紀錄</TextLink>
      </Row>
    </Card>
  );
}
