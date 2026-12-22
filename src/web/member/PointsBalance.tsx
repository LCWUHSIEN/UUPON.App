import { Card, Points, Row, Text, TextLink } from "../ui";

/** 點數餘額與點數紀錄入口。首頁、商城、個人與我的票券共用。還沒載入時先顯示「…」，版面不跳動。 */
export function PointsBalance({ balance }: { balance: number | undefined }) {
  return (
    <Card balance>
      <Row align="between">
        <Text>點數餘額 <Points size="lg">{balance ?? "…"} 點</Points></Text>
        <TextLink to="/points">點數紀錄</TextLink>
      </Row>
    </Card>
  );
}
