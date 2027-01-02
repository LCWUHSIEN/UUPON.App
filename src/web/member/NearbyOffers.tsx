import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { NearbyResponse } from "../../shared/nearby";
import { DEFAULT_LOCATION_ID } from "../../shared/search";
import { api } from "../api";
import { Alert, Button, Disclosure, Loading, Muted, Row, Stack, TileGrid } from "../ui";
import { useLoad } from "../useLoad";
import { RedemptionAssistant } from "./RedemptionAssistant";
import { RedemptionCard } from "./RedemptionCard";

interface Coordinates { lat: number; lng: number }

/** 取得手機的位置，取到小數第 3 位（約 100 公尺），足夠計算距離又不會太精確 */
function currentPosition(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("unsupported"));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: Number(coords.latitude.toFixed(3)), lng: Number(coords.longitude.toFixed(3)) }),
      reject,
      { timeout: 10_000, maximumAge: 60_000 },
    );
  });
}

/** 附近可兌換：打開就依會員的位置與點數餘額列出商品，不必輸入。無法定位時先列出信義區附近的；也可以問兌換助理，對話時先收起清單。 */
export function NearbyOffers({ onRedeemed }: { onRedeemed: () => void }) {
  /** null 代表正在取得位置 */
  const [location, setLocation] = useState<Coordinates | typeof DEFAULT_LOCATION_ID | null>(null);
  const [failed, setFailed] = useState(false);
  // 從智慧搜尋帶來的原句：打開兌換助理並填好，由會員自己送出
  const [params] = useSearchParams();
  const brought = params.get("ask") ?? "";
  const [asking, setAsking] = useState(brought !== "");
  const [talking, setTalking] = useState(false);
  const [keyword, setKeyword] = useState("");
  const attempt = useRef(0);

  const nearby = useLoad(
    async () => (location ? api<NearbyResponse>("/member/nearby", { method: "POST", body: { location, text: keyword } }) : null),
    [JSON.stringify(location), keyword],
  );

  const locate = async () => {
    const current = ++attempt.current;
    setLocation(null);
    setFailed(false);
    try {
      const position = await currentPosition();
      if (current === attempt.current) setLocation(position);
    } catch {
      if (current !== attempt.current) return; // 等待時已改看信義區
      setFailed(true);
      setLocation(DEFAULT_LOCATION_ID);
    }
  };
  const showDefault = () => {
    attempt.current++;
    setFailed(false);
    setLocation(DEFAULT_LOCATION_ID);
  };
  // 切換到「附近可兌換」就取得位置，不必再點一次
  useEffect(() => { void locate(); return () => { attempt.current++; }; }, []);

  const { data, error } = nearby;
  const enough = data?.offers.filter((o) => !o.ticketId && o.pointsShort === 0).length ?? 0;
  const held = data?.offers.filter((o) => o.ticketId).length ?? 0;

  if (!location) {
    return (
      <Stack>
        <Muted>正在取得你的位置，請允許瀏覽器使用位置…</Muted>
        <Row><Button onClick={showDefault}>先看信義區附近</Button></Row>
      </Stack>
    );
  }

  return (
    <Stack gap={16}>
      {location === DEFAULT_LOCATION_ID && (
        <Stack gap={8}>
          {failed ? <Alert tone="warn">無法取得你的位置，先列出信義區附近的商品。請允許瀏覽器使用位置後再試一次。</Alert> : <Muted>目前列出信義區附近的商品。</Muted>}
          <Row><Button onClick={() => void locate()}>改用我的位置</Button></Row>
        </Stack>
      )}
      <Disclosure summary="問兌換助理（AI）" isOpen={asking} onOpenChange={setAsking}>
        <RedemptionAssistant initialText={brought} location={location} onTalking={setTalking} onRedeemed={() => { nearby.reload(); onRedeemed(); }} onKeyword={setKeyword} />
      </Disclosure>

      {!talking && keyword && (
        <Row>
          <Muted>關鍵字搜尋：{keyword}</Muted>
          <Button onClick={() => setKeyword("")}>看全部附近商品</Button>
        </Row>
      )}
      {!talking && error && <Alert tone="danger">{error}</Alert>}
      {!talking && !data && !error && <Loading />}
      {!talking && data && (data.offers.length === 0 ? (
        keyword ? <Alert tone="info">{data.location.name} {data.radiusKm} 公里內找不到符合的商品，關鍵字要出現在品項、品牌或門市的名稱與說明裡，可以縮短再試，例如「便當」。</Alert> : (
          <Stack>
            <Alert tone="info">{data.location.name} {data.radiusKm} 公里內沒有可兌換的商品。示範門市都在台北市。</Alert>
            {location !== DEFAULT_LOCATION_ID && <Row><Button variant="primary" onClick={showDefault}>改看信義區附近</Button></Row>}
          </Stack>
        )
      ) : (
        <>
          <Muted>
            {data.radiusKm} 公里內有 {data.offers.length} 項商品，其中 {enough} 項點數足夠{held > 0 && `、${held} 項已有票券`}
          </Muted>
          <TileGrid>
            {data.offers.map(({ item, store, ticketId }) => (
              <RedemptionCard key={item.id} item={item} balance={data.balance} nearby={{ store, ticketId }}
                quote={{ data, error, reload: () => { nearby.reload(); onRedeemed(); } }} />
            ))}
          </TileGrid>
        </>
      ))}
    </Stack>
  );
}
