import { BalanceCard } from "../ui";

/** 點數餘額與點數紀錄入口；0 點時改為引導到 U 問卷賺點數。首頁、商城、個人與我的票券共用；首頁多一隻吉祥物。 */
export function PointsBalance({ balance, mascot }: { balance: number | undefined; mascot?: boolean }) {
  return <BalanceCard balance={balance} recordsTo="/points" earnTo="/surveys" mascot={mascot} />;
}
