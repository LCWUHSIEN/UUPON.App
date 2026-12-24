import { useRef, useState } from "react";
import type { NearbyResponse } from "../../shared/nearby";
import { DEFAULT_LOCATION_ID } from "../../shared/search";
import { api } from "../api";
import { Alert, Button, Chips, Disclosure, Field, Input, Loading, Muted, Row, Stack, TileGrid } from "../ui";
import { AiFailureDialog } from "../AiFailureDialog";
import { useLoad } from "../useLoad";
import { RedemptionCard } from "./RedemptionCard";
import { intentText } from "./searchIntent";

const MY_LOCATION = "me";
const places = [
  { value: MY_LOCATION, label: "我的位置" },
  { value: "xinyi", label: "信義區" },
  { value: "daan", label: "大安區" },
  { value: "zhongshan", label: "中山區" },
];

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

type Query = { mode: "ai" | "keyword"; text: string };
const everything: Query = { mode: "keyword", text: "" };

/** 附近可兌換：依位置與點數餘額列出商品，不必輸入；也可以用一句話找。 */
export function NearbyOffers({ onRedeemed }: { onRedeemed: () => void }) {
  const [place, setPlace] = useState<string>(DEFAULT_LOCATION_ID);
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationFailed, setLocationFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState("");
  const [query, setQuery] = useState(everything);
  const attempt = useRef(0);

  const location = place === MY_LOCATION && coordinates ? coordinates : place;
  const options = useLoad(() => api<{ ai: { simulated: boolean } }>("/member/search/options"), []);
  const nearby = useLoad(
    () => api<NearbyResponse>("/member/nearby", { method: "POST", body: { location, ...query } }),
    [JSON.stringify(location), query],
  );

  const choosePlace = async (next: string) => {
    const current = ++attempt.current;
    setLocationFailed(false);
    setLocating(next === MY_LOCATION);
    if (next !== MY_LOCATION) return setPlace(next);
    try {
      const position = await currentPosition();
      if (current !== attempt.current) return; // 等待時已改選其他地區
      setCoordinates(position);
      setPlace(MY_LOCATION);
    } catch {
      if (current === attempt.current) setLocationFailed(true);
    }
    if (current === attempt.current) setLocating(false);
  };
  const showAll = () => {
    setText("");
    setQuery(everything);
  };
  const searchByKeyword = () => setQuery({ mode: "keyword", text: query.text });

  const { data, error } = nearby;
  const enough = data?.offers.filter((o) => !o.ticketId && o.pointsShort === 0).length ?? 0;
  const held = data?.offers.filter((o) => o.ticketId).length ?? 0;
  const notUnderstood = data?.ai && !data.ai.understood;

  return (
    <Stack gap={16}>
      <Stack gap={6}>
        <Muted>從哪裡開始算距離</Muted>
        <Chips label="從哪裡開始算距離" value={locating ? MY_LOCATION : place} onChange={(next) => void choosePlace(next)} items={places} />
      </Stack>
      {locating && <Muted>正在取得你的位置…</Muted>}
      {locationFailed && (
        <Alert tone="warn">無法取得你的位置。請允許瀏覽器使用位置後再試一次，或直接選擇地區。</Alert>
      )}
      <Disclosure summary="用一句話找（AI 搜尋）" isOpen={asking} onOpenChange={setAsking}>
        <Stack>
          {options.data && (
            <Alert tone="warn">
              {options.data.ai.simulated
                ? "目前為模擬 AI（規則對照），只驗證操作流程，不代表真實模型的成效。"
                : "由 AI 產生，請確認內容。AI 只負責理解問句，能不能折抵由平台規則判定。"}
            </Alert>
          )}
          <form onSubmit={(event) => { event.preventDefault(); if (text.trim()) setQuery({ mode: "ai", text: text.trim() }); }}>
            <Stack>
              <Field label="想找什麼？">
                <Input value={text} maxLength={200} placeholder="例如：附近哪裡可以用點數換咖啡？" onChange={(e) => setText(e.target.value)} />
              </Field>
              <Row><Button type="submit" variant="primary">搜尋</Button></Row>
            </Stack>
          </form>
        </Stack>
      </Disclosure>

      {query.text && (
        <Row>
          <Muted>{query.mode === "ai" ? "AI 搜尋" : "關鍵字搜尋"}：{query.text}</Muted>
          <Button onClick={showAll}>看全部附近商品</Button>
        </Row>
      )}
      <AiFailureDialog error={nearby.failure}><Button variant="primary" onClick={searchByKeyword}>改用關鍵字搜尋</Button></AiFailureDialog>
      {error && (
        <Stack>
          <Alert tone="danger">{error}</Alert>
          {query.mode === "ai" && <Row><Button onClick={searchByKeyword}>改用關鍵字搜尋</Button></Row>}
        </Stack>
      )}
      {!data && !error && <Loading />}
      {data?.ai?.understood && <Muted>AI 理解為：{intentText(data.ai.intent)}</Muted>}
      {data && (notUnderstood ? (
        <Stack>
          <Alert tone="warn">AI 無法從這個問句找到可以搜尋的條件，請換個說法，或改用關鍵字搜尋。</Alert>
          <Row><Button onClick={searchByKeyword}>改用關鍵字搜尋</Button></Row>
        </Stack>
      ) : data.offers.length === 0 ? (
        query.text ? <Alert tone="info">{data.location.name} {data.radiusKm} 公里內找不到符合的商品，可以換個說法。</Alert> : (
          <Stack>
            <Alert tone="info">{data.location.name} {data.radiusKm} 公里內沒有可兌換的商品。示範門市都在台北市。</Alert>
            {place === MY_LOCATION && <Row><Button variant="primary" onClick={() => void choosePlace(DEFAULT_LOCATION_ID)}>改看信義區附近</Button></Row>}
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
