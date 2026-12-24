import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  DEFAULT_LOCATION_ID,
  DEFAULT_RADIUS_KM,
  searchStatusLabels,
  type SearchIntent,
  type SearchResult,
  type SearchStatus,
} from "../../shared/search";
import { api } from "../api";
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  Chips,
  Field,
  Heading,
  Input,
  Muted,
  Row,
  Select,
  Stack,
  TextLink,
} from "../ui";
import { AiFailureDialog } from "../AiFailureDialog";
import { useLoad } from "../useLoad";
import { intentText } from "./searchIntent";

interface SearchResponse {
  location: { id: string; name: string };
  radiusKm: number;
  displayTime: string;
  balance: number;
  results: SearchResult[];
  ai?: {
    provider: string;
    simulated: boolean;
    understood: boolean;
    intent: SearchIntent;
  };
}

interface SearchOptions {
  locations: { id: string; name: string }[];
  radiusOptions: number[];
  ai: { provider: string; simulated: boolean };
}

type Mode = "ai" | "keyword";

const statusTones: Record<SearchStatus, "ok" | "warn" | "neutral"> = {
  "now-available": "ok",
  "needs-ticket": "warn",
  "store-closed": "neutral",
};

function ResultCard({ result }: { result: SearchResult }) {
  const { store } = result;
  return (
    <Card testId={`result-${result.itemId}-${store.id}`}>
      <Stack gap={6}>
        <Row>
          <Badge tone={statusTones[result.status]}>{searchStatusLabels[result.status]}</Badge>
          <strong>{result.title}</strong>
        </Row>
        <Row>
          <TextLink to={`/brands/${encodeURIComponent(result.brand.id)}`}>{result.brand.name}</TextLink>
          <TextLink to={`/stores/${encodeURIComponent(store.id)}`}>{store.name}</TextLink>
          <Muted>{store.distanceKm} 公里 · {store.openNow ? "營業中" : "已打烊"}</Muted>
        </Row>
        <Muted>{store.address}</Muted>
        {result.status === "needs-ticket" && (
          <Row>
            {result.pointsShort > 0 ? <Muted>點數不足，還差 {result.pointsShort} 點</Muted> : <Muted>點數足夠，可以先兌券</Muted>}
            <ButtonLink to={`/rewards/${encodeURIComponent(result.itemId)}`}>前往兌券</ButtonLink>
          </Row>
        )}
        {result.ticketId && (
          <Row>
            {result.status === "store-closed" && <Muted>已持有票券，但門市目前打烊</Muted>}
            <ButtonLink to={`/tickets/${encodeURIComponent(result.ticketId)}`}>查看票券</ButtonLink>
          </Row>
        )}
      </Stack>
    </Card>
  );
}

/** 折抵搜尋：AI 搜尋與關鍵字搜尋兩種模式。搜尋條件存在網址參數，方便重現同一題搜尋。 */
export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("mode");
  const mode: Mode = requested === "ai" || requested === "keyword" ? requested : params.has("q") ? "keyword" : "ai";
  const q = params.get("q") ?? "";
  const ask = params.get("ask") ?? "";
  const location = params.get("location") ?? DEFAULT_LOCATION_ID;
  const radius = params.get("radius") ?? String(DEFAULT_RADIUS_KM);
  const [text, setText] = useState(mode === "ai" ? ask : q);
  const [loc, setLoc] = useState(location);
  const [rad, setRad] = useState(radius);
  useEffect(() => { setText(mode === "ai" ? ask : q); setLoc(location); setRad(radius); }, [mode, q, ask, location, radius]);

  const options = useLoad(() => api<SearchOptions>("/member/search/options"), []);
  const query = mode === "ai"
    ? (ask ? `/member/search/ai?${new URLSearchParams({ question: ask, location, radius })}` : null)
    : `/member/search?${new URLSearchParams({ q, location, radius })}`;
  const search = useLoad(() => (query ? api<SearchResponse>(query) : Promise.resolve(null)), [query]);

  const switchMode = (next: Mode) => setParams({ mode: next, location: loc, radius: rad });
  const submit = () =>
    setParams(mode === "ai"
      ? { mode, ask: text.trim(), location: loc, radius: rad }
      : { mode, q: text.trim(), location: loc, radius: rad });

  const ai = search.data?.ai;
  const notUnderstood = mode === "ai" && ai && !ai.understood;

  return (
    <Stack gap={16}>
      <Heading level={1}>折抵搜尋</Heading>
      <Chips
        label="搜尋方式"
        value={mode}
        onChange={switchMode}
        items={[{ value: "ai", label: "AI 搜尋" }, { value: "keyword", label: "關鍵字" }]}
      />
      {mode === "ai" && options.data && (
        <Alert tone="warn">
          {options.data.ai.simulated
            ? "目前為模擬 AI（規則對照），只驗證操作流程，不代表真實模型的成效。"
            : "由 AI 產生，請確認內容。AI 只負責理解問句，能不能折抵由平台規則判定。"}
        </Alert>
      )}
      <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <Stack>
          {mode === "ai" ? (
            <Field label="想找什麼？">
              <Input value={text} placeholder="例如：我現在附近哪裡可以用點數折抵咖啡？" onChange={(e) => setText(e.target.value)} />
            </Field>
          ) : (
            <Field label="關鍵字">
              <Input value={text} placeholder="例如：拿鐵、咖啡、大安" onChange={(e) => setText(e.target.value)} />
            </Field>
          )}
          <Row gap={12}>
            <Field label="測試位置">
              <Select
                value={loc}
                onChange={(e) => setLoc(e.target.value)}
                options={(options.data?.locations ?? []).map((l) => ({ value: l.id, label: l.name }))}
              />
            </Field>
            <Field label="搜尋範圍">
              <Select
                value={rad}
                onChange={(e) => setRad(e.target.value)}
                options={(options.data?.radiusOptions ?? []).map((r) => ({ value: String(r), label: `${r} 公里內` }))}
              />
            </Field>
          </Row>
          <Row>
            <Button type="submit" variant="primary">搜尋</Button>
          </Row>
        </Stack>
      </form>

      <AiFailureDialog error={search.failure}><Button variant="primary" onClick={() => switchMode("keyword")}>改用關鍵字搜尋</Button></AiFailureDialog>
      {search.error && (
        <Stack>
          <Alert tone="danger">{search.error}</Alert>
          {mode === "ai" && <Button onClick={() => switchMode("keyword")}>改用關鍵字搜尋</Button>}
        </Stack>
      )}
      {mode === "ai" && !ask && <Muted>用一句話描述你想找的折抵優惠。</Muted>}
      {query && !search.data && !search.error && <Muted>搜尋中…</Muted>}
      {search.data && (
        <Stack>
          <Muted>
            {search.data.location.name} · {search.data.radiusKm} 公里內 · 展示時間 {search.data.displayTime.replace("T", " ")} · 點數餘額 {search.data.balance} 點
          </Muted>
          {ai?.understood && <Muted>AI 理解為：{intentText(ai.intent)}</Muted>}
          {notUnderstood ? (
            <Stack>
              <Alert tone="warn">AI 無法從這個問句找到可以搜尋的條件，請換個說法，或改用關鍵字搜尋。</Alert>
              <Button onClick={() => switchMode("keyword")}>改用關鍵字搜尋</Button>
            </Stack>
          ) : search.data.results.length === 0 ? (
            <Alert tone="warn">找不到符合條件的折抵優惠。可以換個說法或關鍵字、擴大搜尋範圍，或換一個測試位置。</Alert>
          ) : (
            search.data.results.map((r) => <ResultCard key={`${r.itemId}-${r.store.id}`} result={r} />)
          )}
        </Stack>
      )}
    </Stack>
  );
}
