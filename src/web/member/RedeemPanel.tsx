import { useState } from "react";
import { qrModules } from "../../shared/qr";
import { Button, Muted, QrCode } from "../ui";

/** 模擬門市核銷：按「核銷」展開 QR code，再按「確認核銷」代替門市掃描。票券與消費任務共用。 */
export function RedeemPanel({ code, codeName, storeName, startOpen = false, working, disabled = false, onConfirm }: {
  /** QR code 的內容；沒有可以核銷的對象時是 undefined，按鈕停用 */
  code: string | undefined;
  codeName: string;
  storeName: string | undefined;
  startOpen?: boolean;
  working: boolean;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(startOpen);
  if (!code || disabled || !open) {
    return <Button variant="primary" expanded={false} disabled={!code || disabled} onClick={() => setOpen(true)}>核銷</Button>;
  }
  return (
    <>
      <QrCode modules={qrModules(code)} label={`${codeName} ${code} 的 QR code`} />
      <Button variant="primary" disabled={working} onClick={onConfirm}>{working ? "核銷處理中…" : "確認核銷"}</Button>
      <Button expanded onClick={() => setOpen(false)}>收起 QR code</Button>
      <Muted>請向門市人員出示 QR code。模擬門市：{storeName}，只驗證流程，不連接真實 POS。</Muted>
    </>
  );
}
