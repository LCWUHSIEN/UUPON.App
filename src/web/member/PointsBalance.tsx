import { Link } from "react-router-dom";
import { Card, Row } from "../ui";

/** 點數餘額與點數紀錄入口。首頁與我的票券共用。 */
export function PointsBalance({ balance }: { balance: number }) {
  return (
    <Card>
      <Row>
        <strong>點數餘額 {balance} 點</strong>
        <Link to="/points">點數紀錄</Link>
      </Row>
    </Card>
  );
}
