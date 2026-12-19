import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DEFAULT_LOCATION_ID, DEFAULT_RADIUS_KM, searchStatusLabels, type SearchResult, type SearchStatus } from "../../shared/search";
import { api } from "../api";
import { Alert, Badge, Button, ButtonLink, Card, Field, Input, Muted, Row, Select, Stack } from "../ui";
import { useLoad } from "../useLoad";

interface SearchResponse {
  location: { id: string; name: string };
  radiusKm: number;
  displayTime: string;
  balance: number;
  results: SearchResult[];
}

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
          <Link to={`/brands/${encodeURIComponent(result.brand.id)}`}>{result.brand.name}</Link>
          <Link to={`/stores/${encodeURIComponent(store.id)}`}>{store.name}</Link>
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

/** 折抵搜尋（關鍵字）。搜尋條件存在網址參數，方便重現同一題搜尋。 */
export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const location = params.get("location") ?? DEFAULT_LOCATION_ID;
  const radius = params.get("radius") ?? String(DEFAULT_RADIUS_KM);
  const [keyword, setKeyword] = useState(q);
  const [loc, setLoc] = useState(location);
  const [rad, setRad] = useState(radius);
  useEffect(() => { setKeyword(q); setLoc(location); setRad(radius); }, [q, location, radius]);

  const options = useLoad(
    () => api<{ locations: { id: string; name: string }[]; radiusOptions: number[] }>("/member/search/options"), [],
  );
  const query = new URLSearchParams({ q, location, radius }).toString();
  const search = useLoad(() => api<SearchResponse>(`/member/search?${query}`), [query]);

  const submit = () => setParams({ q: keyword.trim(), location: loc, radius: rad });

  return (
    <Stack gap={16}>
      <h1>折抵搜尋</h1>
      <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <Stack>
          <Field label="關鍵字">
            <Input value={keyword} placeholder="例如：拿鐵、咖啡、大安" onChange={(e) => setKeyword(e.target.value)} />
          </Field>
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

      {search.error && <Alert tone="danger">{search.error}</Alert>}
      {!search.data && !search.error && <Muted>搜尋中…</Muted>}
      {search.data && (
        <Stack>
          <Muted>
            {search.data.location.name} · {search.data.radiusKm} 公里內 · 展示時間 {search.data.displayTime.replace("T", " ")} · 點數餘額 {search.data.balance} 點
          </Muted>
          {search.data.results.length === 0 ? (
            <Alert tone="warn">找不到符合條件的折抵優惠。可以換個關鍵字、擴大搜尋範圍，或換一個測試位置。</Alert>
          ) : (
            search.data.results.map((r) => <ResultCard key={`${r.itemId}-${r.store.id}`} result={r} />)
          )}
        </Stack>
      )}
    </Stack>
  );
}
